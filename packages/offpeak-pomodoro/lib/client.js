/**
 * dsh-offpeak-pomodoro — browser half.
 *
 * Компактная строка в доке под composer (слот conversation.composer.dock).
 * Док — flex-строка внутри карточки composer, рядом с ним DSH рисует
 * ContextMeter, поэтому плагин занимает flex:1 и обрезает длинный текст,
 * а не растягивается на 100vw. Высота ограничена 6vh.
 *
 * Показывает: тариф DeepSeek сейчас, понятный отсчёт до смены тарифа
 * (с днями и датой), Pomodoro и страж пиковых цен.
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
    const BLUE = "#2563eb";
    const VIOLET = "#7c3aed";

    /** Строка дока: не 100vw, а flex-элемент; длинное обрезается, метка справа остаётся. */
    const bar = {
      flex: "1 1 auto",
      minWidth: 0,
      boxSizing: "border-box",
      maxHeight: "6vh",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      overflow: "hidden",
      whiteSpace: "nowrap",
      fontSize: "11.5px",
      lineHeight: 1.3,
      fontFamily: "inherit",
      color: "inherit",
    };
    const shrinkable = { display: "flex", alignItems: "baseline", gap: "6px", minWidth: 0, overflow: "hidden" };
    const fixed = { flex: "0 0 auto" };
    const statusText = { ...fixed, fontWeight: 700, fontSize: "11.5px", letterSpacing: "0.02em" };
    const clockText = { ...fixed, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontWeight: 700, fontSize: "12px", fontVariantNumeric: "tabular-nums" };
    const muted = { fontSize: "11px", opacity: 0.62 };
    const mutedEllipsis = { ...muted, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
    const divider = { ...fixed, width: "1px", alignSelf: "stretch", margin: "3px 0", background: "color-mix(in srgb, currentColor 18%, transparent)" };
    const button = {
      ...fixed,
      fontSize: "11px",
      fontWeight: 600,
      lineHeight: 1.2,
      padding: "1px 7px",
      borderRadius: "6px",
      border: "1px solid color-mix(in srgb, currentColor 28%, transparent)",
      background: "transparent",
      color: "inherit",
      cursor: "pointer",
    };
    const guardButton = (color) => ({ ...button, color, borderColor: color, fontWeight: 700 });
    const pill = (color) => ({ ...fixed, fontSize: "11px", color, fontWeight: 700 });

    function two(value) {
      return String(value).padStart(2, "0");
    }
    /** Человеческий отсчёт: с днями, чтобы 58 часов не читались как 58 минут. */
    function countdown(seconds) {
      const total = Math.max(0, Math.round(seconds));
      const days = Math.floor(total / 86400);
      const hours = Math.floor((total % 86400) / 3600);
      const minutes = Math.floor((total % 3600) / 60);
      const rest = total % 60;
      if (days > 0) return `${days} д ${two(hours)}:${two(minutes)}:${two(rest)}`;
      return `${two(hours)}:${two(minutes)}:${two(rest)}`;
    }
    function shortClock(seconds) {
      const total = Math.max(0, Math.round(seconds));
      return `${two(Math.floor(total / 60))}:${two(total % 60)}`;
    }
    /** Дата и время перехода в местном поясе: «пн, 30 ноя, 04:00». */
    function whenLabel(timestamp) {
      try {
        return new Date(timestamp).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      } catch {
        return new Date(timestamp).toLocaleString();
      }
    }
    const PHASE_LABEL = { work: "Фокус", short: "Перерыв", long: "Длинный перерыв" };
    const PHASE_COLOR = { work: GREEN, short: BLUE, long: VIOLET };

    async function callRpc(rpc, method, payload) {
      try {
        const result = await rpc.call(RPC_CHANNEL, method, payload ?? {});
        if (result && result.ok === true) return result.value;
        return undefined;
      } catch {
        return undefined;
      }
    }

    function OffpeakBar(props) {
      const rpc = props.rpc;
      const [status, setStatus] = react.useState(null);
      const [failure, setFailure] = react.useState("");
      const [busy, setBusy] = react.useState(false);
      const [fetchedAt, setFetchedAt] = react.useState(0);

      const refresh = react.useCallback(async () => {
        const value = await callRpc(rpc, "status");
        if (value === undefined) {
          setFailure("нет связи с хостом");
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

      if (status === null) {
        return react.createElement("div", { style: bar },
          react.createElement("span", { style: statusText }, "DeepSeek"),
          react.createElement("span", { style: muted }, failure.length > 0 ? failure : "загружаю…")
        );
      }

      const price = status.price;
      const pomodoro = status.pomodoro;
      const guard = status.guard;
      const peak = price.peak === true;
      const priceColor = peak ? RED : GREEN;
      const phaseColor = PHASE_COLOR[pomodoro.phase] ?? GREEN;
      const paused = guard.paused === true;
      const overrideLeft = guard.overrideUntil > 0 ? Math.max(0, Math.round((guard.overrideUntil - fetchedAt) / 1000)) : 0;

      const children = [
        react.createElement("span", { style: { ...statusText, color: priceColor }, title: peak ? "Сейчас пиковый тариф DeepSeek" : "Сейчас низкий тариф DeepSeek, −50%" },
          peak ? "ПИКОВЫЕ ЦЕНЫ" : "НИЗКИЕ ЦЕНЫ −50%"
        ),
        react.createElement("span", { style: shrinkable, title: peak ? "До перехода на низкие цены" : "До начала пиковых цен" },
          react.createElement("span", { style: clockText }, countdown(price.secondsToChange)),
          react.createElement("span", { style: mutedEllipsis }, "до " + whenLabel(price.nextChangeAt))
        ),
        react.createElement("span", { style: divider }),
        react.createElement("span", { style: { ...fixed, color: phaseColor, fontWeight: 700 }, title: "Pomodoro: " + (PHASE_LABEL[pomodoro.phase] ?? pomodoro.phase) + ", цикл " + pomodoro.cycle + "/" + pomodoro.cycles },
          (PHASE_LABEL[pomodoro.phase] ?? pomodoro.phase) + " " + shortClock(pomodoro.remainingSec)
        ),
        react.createElement("button", { style: button, disabled: busy, title: pomodoro.running ? "Пауза Pomodoro" : "Старт Pomodoro", onClick: () => act("pomodoro", { action: pomodoro.running ? "pause" : "start" }) },
          pomodoro.running ? "⏸" : "▶"
        ),
        react.createElement("button", { style: button, disabled: busy, title: "Сбросить Pomodoro", onClick: () => act("pomodoro", { action: "reset" }) }, "↺"),
        react.createElement("span", { style: divider }),
        react.createElement("button", {
          style: guard.enabled ? guardButton(paused ? AMBER : RED) : button,
          disabled: busy,
          title: "Не работать в пиковые часы; продолжить автоматически в низкие",
          onClick: () => act("setGuard", { enabled: !guard.enabled })
        }, guard.enabled ? "СТРАЖ ВКЛ" : "СТРАЖ ВЫКЛ")
      ];

      if (paused) {
        children.push(react.createElement("span", { style: pill(AMBER), title: "Агент придержан стражем" }, "⏸ ПАУЗА"));
        children.push(react.createElement("button", { style: button, disabled: busy, onClick: () => act("override", { minutes: 15 }) }, "15 мин"));
      } else if (overrideLeft > 0) {
        children.push(react.createElement("span", { style: pill(AMBER) }, `разрешено ${shortClock(overrideLeft)}`));
      }
      if (failure.length > 0) children.push(react.createElement("span", { style: pill(RED) }, failure));

      return react.createElement("div", { style: bar }, children);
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
        }, OffpeakBar));
      } catch (error) {
        console.error("[offpeak-pomodoro] не удалось смонтировать полосу:", error);
      }
    }

    exports.OffpeakBar = OffpeakBar;
    exports.apply = apply;
    exports.inject = inject;
    exports.name = name;
    return module.exports;
  }
});
