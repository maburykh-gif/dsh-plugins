/**
 * dsh-offpeak-pomodoro — browser half.
 *
 * Крупная карточка в слоте conversation.composer.dock прямо у поля ввода:
 * текущий тариф DeepSeek (низкие/пиковые цены), отсчёт до смены тарифа,
 * таймер Pomodoro с фазами и перерывами и переключатель «стража», который
 * не даёт агенту работать в пиковые часы.
 */
window.__ModuleLoader__.load({
  id: "dsh-offpeak-pomodoro",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
    let react = require("react");

    const RPC_CHANNEL = "/offpeak-pomodoro";
    const GREEN = "#16a34a";
    const RED = "#dc2626";
    const AMBER = "#d97706";

    const base = { fontFamily: "inherit", color: "inherit" };
    const card = { ...base, border: "1px solid color-mix(in srgb, currentColor 22%, transparent)", borderRadius: "14px", padding: "14px 16px", display: "flex", flexDirection: "column", gap: "12px", maxWidth: "980px", margin: "0 auto", background: "color-mix(in srgb, currentColor 3%, transparent)" };
    const headRow = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" };
    const title = { ...base, margin: 0, fontSize: "14px", fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", opacity: 0.85 };
    const grid = { display: "flex", gap: "14px", flexWrap: "wrap" };
    const box = { ...base, flex: "1 1 320px", minWidth: "260px", border: "1px solid color-mix(in srgb, currentColor 14%, transparent)", borderRadius: "12px", padding: "12px 14px", display: "flex", flexDirection: "column", gap: "6px" };
    const label = { ...base, margin: 0, fontSize: "11px", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.6 };
    const big = { ...base, margin: 0, fontSize: "24px", lineHeight: 1.15, fontWeight: 700 };
    const timer = { ...base, margin: 0, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: "34px", lineHeight: 1.1, fontWeight: 700, fontVariantNumeric: "tabular-nums" };
    const small = { ...base, margin: 0, fontSize: "12px", opacity: 0.7 };
    const tiny = { ...base, margin: 0, fontSize: "11px", opacity: 0.55 };
    const row = { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" };
    const button = { ...base, fontSize: "12px", fontWeight: 600, padding: "6px 12px", borderRadius: "8px", border: "1px solid color-mix(in srgb, currentColor 30%, transparent)", background: "transparent", color: "inherit", cursor: "pointer" };
    const guardText = { ...base, margin: 0, fontSize: "14px", fontWeight: 600 };
    const banner = { ...base, margin: 0, fontSize: "14px", fontWeight: 700, color: AMBER };
    const progressTrack = { height: "6px", borderRadius: "999px", background: "color-mix(in srgb, currentColor 14%, transparent)", overflow: "hidden" };
    const progressFill = (ratio, color) => ({ height: "100%", width: `${Math.max(0, Math.min(100, ratio * 100))}%`, background: color, transition: "width 900ms linear" });

    function two(value) {
      return String(value).padStart(2, "0");
    }
    function clock(seconds) {
      const total = Math.max(0, Math.round(seconds));
      const hours = Math.floor(total / 3600);
      const minutes = Math.floor((total % 3600) / 60);
      const rest = total % 60;
      return `${two(hours)}:${two(minutes)}:${two(rest)}`;
    }
    function shortClock(seconds) {
      const total = Math.max(0, Math.round(seconds));
      const minutes = Math.floor(total / 60);
      const rest = total % 60;
      return `${two(minutes)}:${two(rest)}`;
    }
    function localTime(timestamp) {
      try {
        return new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      } catch {
        return "—";
      }
    }
    const PHASE_LABEL = { work: "Фокус", short: "Короткий перерыв", long: "Длинный перерыв" };
    const PHASE_COLOR = { work: GREEN, short: "#2563eb", long: "#7c3aed" };

    async function callRpc(rpc, method, payload) {
      try {
        const result = await rpc.call(RPC_CHANNEL, method, payload ?? {});
        if (result && result.ok === true) return result.value;
        return undefined;
      } catch {
        return undefined;
      }
    }

    function OffpeakPanel(props) {
      const rpc = props.rpc;
      const [status, setStatus] = react.useState(null);
      const [failure, setFailure] = react.useState("");
      const [busy, setBusy] = react.useState(false);
      const [collapsed, setCollapsed] = react.useState(false);
      const [fetchedAt, setFetchedAt] = react.useState(0);

      const refresh = react.useCallback(async () => {
        const value = await callRpc(rpc, "status");
        if (value === undefined) {
          setFailure("Хост не отвечает");
          return;
        }
        setFailure("");
        setStatus(value);
        setFetchedAt(Date.now());
      }, [rpc]);

      react.useEffect(() => {
        let disposed = false;
        let timer;
        const tick = async () => {
          if (disposed) return;
          await refresh();
          if (!disposed) timer = window.setTimeout(tick, 1000);
        };
        tick();
        return () => {
          disposed = true;
          if (timer !== undefined) window.clearTimeout(timer);
        };
      }, [refresh]);

      const act = async (method, payload) => {
        setBusy(true);
        try {
          const value = await callRpc(rpc, method, payload);
          if (value !== undefined) {
            setStatus(value);
            setFetchedAt(Date.now());
          }
        } finally {
          setBusy(false);
        }
      };

      if (collapsed) {
        return react.createElement("div", { style: { ...card, flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: "8px 14px" } },
          react.createElement("span", { style: title }, "DeepSeek · тариф и Pomodoro"),
          react.createElement("span", { style: row },
            status !== null && react.createElement("span", { style: { ...small, color: status.price.peak ? RED : GREEN, fontWeight: 700 } }, status.price.peak ? "ПИК" : "НИЗКИЕ ЦЕНЫ"),
            react.createElement("button", { style: button, onClick: () => setCollapsed(false) }, "Развернуть")
          )
        );
      }

      if (status === null) {
        return react.createElement("div", { style: card },
          react.createElement("p", { style: title }, "DeepSeek · тариф и Pomodoro"),
          react.createElement("p", { style: small }, failure.length > 0 ? failure : "Загружаю…")
        );
      }

      const price = status.price;
      const pomodoro = status.pomodoro;
      const guard = status.guard;
      const peak = price.peak === true;
      const priceColor = peak ? RED : GREEN;
      const phaseColor = PHASE_COLOR[pomodoro.phase] ?? GREEN;
      const phaseRatio = pomodoro.phaseDurationSec > 0 ? 1 - pomodoro.remainingSec / pomodoro.phaseDurationSec : 0;
      const paused = guard.paused === true;
      const overrideLeft = guard.overrideUntil > 0 ? Math.max(0, Math.round((guard.overrideUntil - fetchedAt) / 1000)) : 0;

      return react.createElement("div", { style: card },
        react.createElement("div", { style: headRow },
          react.createElement("p", { style: title }, "DeepSeek · тариф и Pomodoro"),
          react.createElement("span", { style: row },
            react.createElement("span", { style: tiny }, "обновлено " + localTime(fetchedAt)),
            react.createElement("button", { style: button, onClick: () => setCollapsed(true) }, "Свернуть")
          )
        ),
        react.createElement("div", { style: grid },
          react.createElement("div", { style: box },
            react.createElement("p", { style: label }, "Тариф DeepSeek сейчас"),
            react.createElement("p", { style: { ...big, color: priceColor } }, peak ? "ПИКОВЫЕ ЦЕНЫ" : "НИЗКИЕ ЦЕНЫ · −50%"),
            react.createElement("p", { style: timer }, clock(price.secondsToChange)),
            react.createElement("p", { style: small }, peak ? "до перехода на низкие цены" : "до начала пиковых цен"),
            react.createElement("div", { style: progressTrack },
              react.createElement("div", { style: progressFill(peak ? 1 : 0.5, priceColor) })
            ),
            react.createElement("p", { style: small }, peak
              ? `Пик: ${price.currentWindow ?? "01:00–04:00 / 06:00–10:00 UTC"} · смена в ${localTime(price.nextChangeAt)}`
              : `Низкие цены до ${localTime(price.nextChangeAt)} (местное время)`),
            react.createElement("p", { style: tiny }, "Правило: пик — 01:00–04:00 и 06:00–10:00 UTC, пн–пт, кроме праздников КНР.")
          ),
          react.createElement("div", { style: box },
            react.createElement("p", { style: label }, "Pomodoro"),
            react.createElement("p", { style: { ...big, color: phaseColor } }, PHASE_LABEL[pomodoro.phase] ?? pomodoro.phase),
            react.createElement("p", { style: timer }, shortClock(pomodoro.remainingSec)),
            react.createElement("p", { style: small }, pomodoro.running ? "идёт" : "на паузе"),
            react.createElement("div", { style: progressTrack },
              react.createElement("div", { style: progressFill(phaseRatio, phaseColor) })
            ),
            react.createElement("p", { style: small }, `цикл ${pomodoro.cycle} / ${pomodoro.cycles}`),
            react.createElement("div", { style: row },
              react.createElement("button", { style: button, disabled: busy, onClick: () => act("pomodoro", { action: pomodoro.running ? "pause" : "start" }) }, pomodoro.running ? "Пауза" : "Старт"),
              react.createElement("button", { style: button, disabled: busy, onClick: () => act("pomodoro", { action: "skip" }) }, "Пропустить"),
              react.createElement("button", { style: button, disabled: busy, onClick: () => act("pomodoro", { action: "reset" }) }, "Сброс")
            )
          )
        ),
        react.createElement("div", { style: row },
          react.createElement("button", {
            style: { ...button, borderColor: guard.enabled ? (paused ? AMBER : RED) : undefined, color: guard.enabled ? (paused ? AMBER : RED) : undefined, fontWeight: 700 },
            disabled: busy,
            onClick: () => act("setGuard", { enabled: !guard.enabled })
          }, guard.enabled ? "СТРАЖ ВКЛЮЧЁН" : "СТРАЖ ВЫКЛЮЧЕН"),
          react.createElement("span", { style: small }, "не работать в пиковые часы и автоматически продолжить в низкие"),
          overrideLeft > 0 && react.createElement("span", { style: { ...small, color: AMBER } }, `разрешено работать ещё ${shortClock(overrideLeft)}`)
        ),
        paused && react.createElement("p", { style: banner }, "⏸ АГЕНТ НА ПАУЗЕ — ждём низких цен"),
        paused && react.createElement("div", { style: row },
          react.createElement("button", { style: button, disabled: busy, onClick: () => act("override", { minutes: 15 }) }, "Работать сейчас 15 минут"),
          react.createElement("span", { style: small }, "разовое разрешение, потом страж снова придержит шаги")
        ),
        failure.length > 0 && react.createElement("p", { style: { ...small, color: RED } }, failure)
      );
    }

    const name = "offpeak-pomodoro";
    const inject = ["slots", "connection"];

    function apply(ctx) {
      try {
        const connection = ctx.connection;
        ctx.slots.inject("conversation.composer.dock", () => ctx.slots.register({
          name: "conversation.composer.dock",
          id: "dsh-offpeak-pomodoro",
          order: 35,
          inject: () => ({ rpc: connection.rpc })
        }, OffpeakPanel));
      } catch (error) {
        console.error("[offpeak-pomodoro] не удалось смонтировать карточку:", error);
      }
    }

    exports.OffpeakPanel = OffpeakPanel;
    exports.apply = apply;
    exports.inject = inject;
    exports.name = name;
    return module.exports;
  }
});
