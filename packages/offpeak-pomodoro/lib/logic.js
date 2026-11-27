/**
 * Чистая логика dsh-offpeak-pomodoro: окна пиковых цен DeepSeek и таймер Pomodoro.
 * Без внешних зависимостей — импортируется хостом и тестируется напрямую.
 *
 * Правила цен DeepSeek (api-docs.deepseek.com/quick_start/pricing, проверено 2026-11-27):
 * off-peak = половина пиковой цены; пиковые часы — 01:00–04:00 и 06:00–10:00 UTC,
 * понедельник–пятница, кроме китайских государственных праздников. Всё остальное —
 * низкие цены, включая выходные и праздники целиком.
 */

/** Окна пиковых цен в UTC по умолчанию: [начало, конец) в минутах от полуночи. */
export const DEFAULT_PEAK_WINDOWS = [
  { start: "01:00", end: "04:00" },
  { start: "06:00", end: "10:00" },
];

export const DEFAULT_POMODORO = {
  work: 25,
  shortBreak: 5,
  longBreak: 15,
  cycles: 4,
};

export function parseWindow(value) {
  const match = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(String(value ?? "").trim());
  if (match === null) return null;
  const start = Number(match[1]) * 60 + Number(match[2]);
  const end = Number(match[3]) * 60 + Number(match[4]);
  if (start < 0 || start > 1440 || end < 0 || end > 1440 || start === end) return null;
  return { start, end };
}

export function parseWindows(list) {
  const fallback = [parseWindow("01:00-04:00"), parseWindow("06:00-10:00")];
  const parsed = [];
  if (!Array.isArray(list)) return fallback;
  for (const item of list) {
    const text = typeof item === "string" ? item : item && typeof item === "object" ? `${item.start}-${item.end}` : "";
    const window = parseWindow(text);
    if (window !== null) parsed.push(window);
  }
  return parsed.length > 0 ? parsed : fallback;
}

/** Дата в UTC как YYYY-MM-DD. */
export function utcDateKey(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function minutesOfDay(date) {
  return date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
}

/** Пиковая ли минута с учётом выходных и праздников. */
export function isPeakAt(date, options = {}) {
  const windows = options.windows ?? parseWindows(DEFAULT_PEAK_WINDOWS.map((w) => `${w.start}-${w.end}`));
  const weekdaysOnly = options.weekdaysOnly !== false;
  const holidays = Array.isArray(options.holidays) ? options.holidays : [];
  const day = date.getUTCDay(); // 0 = Sunday, 6 = Saturday
  if (weekdaysOnly && (day === 0 || day === 6)) return false;
  if (holidays.includes(utcDateKey(date))) return false;
  const minutes = minutesOfDay(date);
  return windows.some((window) => minutes >= window.start && minutes < window.end);
}

/**
 * Состояние цен на момент now.
 * @returns {{peak:boolean, discount:number, nextChangeAt:number, secondsToChange:number, currentWindow:string|null}}
 */
export function priceState(now, options = {}) {
  const date = new Date(now);
  const peak = isPeakAt(date, options);
  const stepMs = 60 * 1000;
  let changedAt = null;
  // Ищем ближайшую минуту, где статус меняется; максимум 8 суток.
  for (let offset = 1; offset <= 8 * 24 * 60; offset += 1) {
    const candidate = new Date(Math.floor(now / stepMs) * stepMs + offset * stepMs);
    if (isPeakAt(candidate, options) !== peak) {
      changedAt = candidate.getTime();
      break;
    }
  }
  if (changedAt === null) changedAt = now + 24 * 60 * 60 * 1000;
  return {
    peak,
    discount: peak ? 1 : 0.5,
    nextChangeAt: changedAt,
    secondsToChange: Math.max(0, Math.round((changedAt - now) / 1000)),
    currentWindow: peak ? describeWindow(date, options) : null,
  };
}

function describeWindow(date, options) {
  const windows = options.windows ?? parseWindows(DEFAULT_PEAK_WINDOWS.map((w) => `${w.start}-${w.end}`));
  const minutes = minutesOfDay(date);
  const window = windows.find((item) => minutes >= item.start && minutes < item.end);
  if (window === undefined) return null;
  return `${formatMinutes(window.start)}–${formatMinutes(window.end)} UTC`;
}

export function formatMinutes(value) {
  const hours = Math.floor(value / 60);
  const minutes = Math.round(value % 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function createPomodoroState(config = DEFAULT_POMODORO, now = Date.now()) {
  const workMs = minutesToMs(config.work);
  return {
    phase: "work",
    remainingMs: workMs,
    running: false,
    cycle: 0,
    lastTickAt: now,
  };
}

export function minutesToMs(value) {
  const minutes = Number(value);
  return Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes * 60 * 1000) : 25 * 60 * 1000;
}

export function phaseDurationMs(phase, config = DEFAULT_POMODORO) {
  if (phase === "work") return minutesToMs(config.work);
  if (phase === "long") return minutesToMs(config.longBreak);
  return minutesToMs(config.shortBreak);
}

export function nextPhaseOf(phase, cycle, config = DEFAULT_POMODORO) {
  if (phase !== "work") return "work";
  const cycles = Math.max(1, Math.round(Number(config.cycles) || 4));
  return cycle % cycles === 0 ? "long" : "short";
}

/** Продвинуть таймер к now с учётом переходов фаз. Возвращает новый state. */
export function advancePomodoro(state, config, now) {
  const next = { ...state, lastTickAt: now };
  if (!next.running) return next;
  let elapsed = Math.max(0, now - state.lastTickAt);
  let guard = 0;
  while (elapsed >= next.remainingMs && guard < 1000) {
    guard += 1;
    elapsed -= next.remainingMs;
    if (next.phase === "work") {
      next.cycle += 1;
      next.phase = nextPhaseOf("work", next.cycle, config);
    } else {
      next.phase = "work";
    }
    next.remainingMs = phaseDurationMs(next.phase, config);
  }
  next.remainingMs = Math.max(0, next.remainingMs - elapsed);
  return next;
}

/** Применить действие пользователя к таймеру. */
export function pomodoroAction(state, config, now, action) {
  const current = advancePomodoro(state, config, now);
  switch (action) {
    case "start":
    case "resume":
      return { ...current, running: true, lastTickAt: now };
    case "pause":
      return { ...current, running: false, lastTickAt: now };
    case "reset":
      return createPomodoroState(config, now);
    case "skip": {
      if (current.phase === "work") {
        const cycle = current.cycle + 1;
        const phase = nextPhaseOf("work", cycle, config);
        return { ...current, phase, cycle, remainingMs: phaseDurationMs(phase, config), lastTickAt: now };
      }
      return { ...current, phase: "work", remainingMs: phaseDurationMs("work", config), lastTickAt: now };
    }
    default:
      return current;
  }
}

export function pomodoroSnapshot(state, config, now) {
  const advanced = advancePomodoro(state, config, now);
  return {
    state: advanced,
    phase: advanced.phase,
    running: advanced.running,
    remainingMs: Math.max(0, advanced.remainingMs),
    cycle: advanced.cycle,
    phaseDurationMs: phaseDurationMs(advanced.phase, config),
  };
}

/** Сколько секунд до конца текущей фазы (для клиента). */
export function secondsOf(ms) {
  return Math.max(0, Math.round(ms / 1000));
}
