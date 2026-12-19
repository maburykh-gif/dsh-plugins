/**
 * dsh-offpeak-pomodoro — host half.
 *
 * Считает окна низких/пиковых цен DeepSeek, ведёт таймер Pomodoro и по
 * включённому «стражу» придерживает шаги агента на agent/pre-step, пока идут
 * пиковые цены (или перерыв Pomodoro). Клиентская половина рисует крупную
 * карточку рядом с чатом и общается с хостом по RPC.
 *
 * Правила цен: off-peak = −50% от пика; пик — 01:00–04:00 и 06:00–10:00 UTC,
 * пн–пт, кроме китайских госпраздников (список настраивается).
 */
import z from "@deepseek-ai/schemastery";
import {
  DEFAULT_POMODORO,
  advancePomodoro,
  createPomodoroState,
  parseWindows,
  phaseDurationMs,
  pomodoroAction,
  pomodoroSnapshot,
  priceState,
  secondsOf,
} from "./logic.js";

export const name = "offpeak-pomodoro";

/** Сервисы хоста не обязательны: RPC-канал монтируется через ctx.inject. */
export const inject = [];

const RPC_CHANNEL = "/offpeak-pomodoro";
const MAX_BODY_BYTES = 1024 * 1024;
const JSON_MIME = "application/json";
const SEGMENT = /^[A-Za-z0-9_$.-]+$/;

export const Config = z.object({
  /** Включить страж при старте профиля. */
  guardOnStart: z.boolean().default(false),
  /** Останавливать агента и на перерывах Pomodoro. */
  pauseOnBreak: z.boolean().default(false),
  /** Сколько минут разрешено работать в пик после «Работать сейчас». */
  overrideMinutes: z.number().default(15),
  /** Пиковые окна UTC в формате "01:00-04:00". */
  peakWindows: z.array(z.string()).default(["01:00-04:00", "06:00-10:00"]),
  /** Учитывать только будни. */
  weekdaysOnly: z.boolean().default(true),
  /** Китайские госпраздники (YYYY-MM-DD, UTC) — в эти дни всегда низкие цены. */
  holidays: z.array(z.string()).default([]),
  /** Pomodoro: длительность работы в минутах. */
  workMinutes: z.number().default(25),
  /** Pomodoro: короткий перерыв. */
  shortBreakMinutes: z.number().default(5),
  /** Pomodoro: длинный перерыв. */
  longBreakMinutes: z.number().default(15),
  /** Pomodoro: рабочих фаз до длинного перерыва. */
  cycles: z.number().default(4),
});

function pomodoroConfig(config) {
  return {
    work: config.workMinutes ?? DEFAULT_POMODORO.work,
    shortBreak: config.shortBreakMinutes ?? DEFAULT_POMODORO.shortBreak,
    longBreak: config.longBreakMinutes ?? DEFAULT_POMODORO.longBreak,
    cycles: config.cycles ?? DEFAULT_POMODORO.cycles,
  };
}

function priceOptions(config) {
  return {
    windows: parseWindows(config.peakWindows),
    weekdaysOnly: config.weekdaysOnly !== false,
    holidays: Array.isArray(config.holidays) ? config.holidays : [],
  };
}

//#region RPC-канал (та же схема, что у dsh-pause: auth через connection)
class PayloadTooLargeError extends Error {}

function mountRpcChannel(ctx, channel, handler) {
  ctx.inject(["connection", "webServer"], (scope) => {
    // DSH 0.3+: Connection owns authenticated RPC channels. `connection.rpc.handle`
    // replaces the 0.2.x recipe of registering a raw webServer prefix route and
    // calling connection.requestRejection (removed in 0.3.0).
    const rpc = scope.connection && scope.connection.rpc;
    if (rpc && typeof rpc.handle === "function") {
      rpc.handle(channel, async (method, payload, signal, peer) => {
        if (peer && peer.principal && peer.principal.kind !== "owner") {
          return rpcError("owner access required");
        }
        return await handler(method, payload, signal);
      });
      return;
    }
    // DSH 0.2.x compatibility.
    scope.effect(() => scope.webServer.register({
      kind: "prefix",
      path: channel,
      handler: (req, res) => serve(scope.connection, channel, handler, req, res),
    }), `${channel}: rpc channel`);
  });
}

async function serve(connection, channel, handler, req, res) {
  const rejection = connection.requestRejection(req);
  if (rejection !== undefined) {
    res.writeHead(rejection);
    res.end(rejection === 401 ? "unauthorized" : "forbidden");
    return;
  }
  if (req.method !== "POST") return missing(res);
  const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  const prefix = `${channel}/`;
  if (!pathname.startsWith(prefix)) return missing(res);
  const endpoint = pathname.slice(prefix.length);
  if (!endpoint.split("/").every((part) => part !== "" && part !== "." && part !== ".." && SEGMENT.test(part))) return missing(res);
  if (!isJsonContentType(req)) {
    res.writeHead(415);
    res.end("unsupported media type");
    return;
  }
  let raw;
  try {
    raw = await readBody(req);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return tooLarge(req, res);
    res.writeHead(400);
    res.end("body read failed");
    return;
  }
  let message;
  try {
    message = JSON.parse(raw);
  } catch {
    res.writeHead(400);
    res.end("body is not JSON");
    return;
  }
  const rpcId = typeof message.rpcId === "string" ? message.rpcId : "invalid-request";
  if (message.type !== "client-request" || typeof message.method !== "string") return reply(res, rpcId, rpcError("invalid client-request message"));
  if (message.method !== endpoint) return reply(res, rpcId, rpcError(`method ${JSON.stringify(message.method)} does not match endpoint ${JSON.stringify(endpoint)}`));
  const controller = new AbortController();
  const onClose = () => controller.abort(new Error("client disconnected"));
  res.on("close", onClose);
  let result;
  try {
    result = await handler(endpoint, message.payload, controller.signal);
  } catch (error) {
    result = rpcError(error instanceof Error ? error.message : String(error));
  } finally {
    res.off("close", onClose);
  }
  reply(res, rpcId, result);
}

function missing(res) {
  res.writeHead(404);
  res.end("not found");
}
function reply(res, rpcId, result) {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ type: "server-response", rpcId, result }));
}
function tooLarge(req, res) {
  res.writeHead(413, { connection: "close" });
  res.end("payload too large");
  req.destroy();
}
function isJsonContentType(req) {
  const header = req.headers["content-type"];
  if (typeof header !== "string") return false;
  const mime = header.split(";", 1)[0];
  return mime !== undefined && mime.trim().toLowerCase() === JSON_MIME;
}
async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    size += buffer.length;
    if (size > MAX_BODY_BYTES) throw new PayloadTooLargeError("rpc channel: request body exceeds limit");
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}
const ok = (value) => ({ ok: true, value });
const rpcError = (message) => ({ ok: false, error: { code: "gateway/bad-request", message, details: {} } });
//#endregion

/**
 * Гейт на pre-step: держит шаг, пока включён страж и идут пиковые цены
 * (или перерыв Pomodoro, если pauseOnBreak).
 */
function shouldBlock(now, runtime) {
  if (!runtime.guardEnabled || now < runtime.overrideUntil) return false;
  const price = runtime.priceAt(now);
  if (price.peak) return true;
  if (runtime.pauseOnBreak) {
    const snapshot = pomodoroSnapshot(runtime.pomodoro, runtime.pomodoroConfig, now);
    runtime.pomodoro = snapshot.state;
    if (snapshot.phase !== "work") return true;
  }
  return false;
}

export function apply(ctx, config = {}) {
  const options = priceOptions(config);
  const pomodoroConfig = pomodoroConfigOf(config);
  const runtime = {
    guardEnabled: config.guardOnStart === true,
    overrideUntil: 0,
    pauseOnBreak: config.pauseOnBreak === true,
    pomodoro: createPomodoroState(pomodoroConfig, Date.now()),
    pomodoroConfig,
    pausedGates: 0,
    waiters: new Set(),
    cachedPrice: { at: 0, value: null },
    priceAt(now) {
      if (now - this.cachedPrice.at < 500 && this.cachedPrice.value !== null) return this.cachedPrice.value;
      const value = priceState(now, options);
      this.cachedPrice = { at: now, value };
      return value;
    },
  };

  const notify = () => {
    for (const resolve of runtime.waiters) resolve();
    runtime.waiters.clear();
  };

  const status = (now) => {
    const price = runtime.priceAt(now);
    const pomodoro = pomodoroSnapshot(runtime.pomodoro, runtime.pomodoroConfig, now);
    runtime.pomodoro = pomodoro.state;
    return {
      serverNow: now,
      price: {
        peak: price.peak,
        discount: price.discount,
        nextChangeAt: price.nextChangeAt,
        secondsToChange: price.secondsToChange,
        currentWindow: price.currentWindow,
      },
      pomodoro: {
        phase: pomodoro.phase,
        running: pomodoro.running,
        remainingSec: secondsOf(pomodoro.remainingMs),
        phaseDurationSec: secondsOf(pomodoro.phaseDurationMs),
        cycle: pomodoro.cycle,
        cycles: Math.max(1, Math.round(Number(runtime.pomodoroConfig.cycles) || 4)),
      },
      guard: {
        enabled: runtime.guardEnabled,
        paused: runtime.pausedGates > 0,
        overrideUntil: runtime.overrideUntil > now ? runtime.overrideUntil : 0,
        pauseOnBreak: runtime.pauseOnBreak,
      },
      config: {
        peakWindows: Array.isArray(config.peakWindows) ? config.peakWindows : [],
        weekdaysOnly: config.weekdaysOnly !== false,
        holidays: Array.isArray(config.holidays) ? config.holidays : [],
      },
    };
  };

  const handler = async (endpoint, payload) => {
    try {
      switch (endpoint) {
        case "status":
          return ok(status(Date.now()));
        case "setGuard": {
          const enabled = payload && payload.enabled;
          if (typeof enabled !== "boolean") return rpcError("setGuard requires enabled:boolean");
          runtime.guardEnabled = enabled;
          if (!enabled) runtime.overrideUntil = 0;
          notify();
          return ok(status(Date.now()));
        }
        case "override": {
          const minutes = Number(payload && payload.minutes);
          const span = Number.isFinite(minutes) && minutes > 0 ? Math.min(240, minutes) : 15;
          runtime.overrideUntil = Date.now() + span * 60 * 1000;
          notify();
          return ok(status(Date.now()));
        }
        case "pomodoro": {
          const action = payload && payload.action;
          if (!["start", "pause", "resume", "reset", "skip"].includes(action)) return rpcError("pomodoro requires action start|pause|resume|reset|skip");
          const now = Date.now();
          const advanced = advancePomodoro(runtime.pomodoro, runtime.pomodoroConfig, now);
          runtime.pomodoro = pomodoroAction(advanced, runtime.pomodoroConfig, now, action);
          notify();
          return ok(status(Date.now()));
        }
        case "setPauseOnBreak": {
          const value = payload && payload.enabled;
          if (typeof value !== "boolean") return rpcError("setPauseOnBreak requires enabled:boolean");
          runtime.pauseOnBreak = value;
          notify();
          return ok(status(Date.now()));
        }
        default:
          return rpcError(`unknown endpoint ${endpoint}`);
      }
    } catch (error) {
      return rpcError(error instanceof Error ? error.message : String(error));
    }
  };

  mountRpcChannel(ctx, RPC_CHANNEL, handler);

  ctx.on("agent/pre-step", async (payload, next) => {
    if (!runtime.guardEnabled) return next();
    const now = Date.now();
    if (!shouldBlock(now, runtime)) return next();
    runtime.pausedGates += 1;
    try {
      while (shouldBlock(Date.now(), runtime)) {
        if (payload.signal !== undefined && payload.signal.aborted) break;
        await new Promise((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            runtime.waiters.delete(finish);
            resolve();
          };
          runtime.waiters.add(finish);
          setTimeout(finish, 1000);
        });
      }
    } finally {
      runtime.pausedGates = Math.max(0, runtime.pausedGates - 1);
    }
    return next();
  });
}

function pomodoroConfigOf(config) {
  return {
    work: Number(config.workMinutes) || DEFAULT_POMODORO.work,
    shortBreak: Number(config.shortBreakMinutes) || DEFAULT_POMODORO.shortBreak,
    longBreak: Number(config.longBreakMinutes) || DEFAULT_POMODORO.longBreak,
    cycles: Number(config.cycles) || DEFAULT_POMODORO.cycles,
  };
}

export { phaseDurationMs, priceState };
