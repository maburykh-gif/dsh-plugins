/**
 * Агрегатор детекторов: собирает спаны, разрешает пересечения по приоритету.
 * Владелец: Lead. Детекторы подключаются из ./ru.mjs и ./secrets.mjs.
 */
import { PRIORITY, SECRET_TOGGLES, PII_TOGGLES, SECRET_CATEGORIES } from '../core/types.mjs';
import { detectors as ruDetectors } from './ru.mjs';
import { detectors as secretDetectors } from './secrets.mjs';

export const builtinDetectors = [...ruDetectors, ...secretDetectors];

/** Обрезает пробелы по краям спана; пустые отбрасывает. */
function normalizeSpan(text, span) {
  if (!span || typeof span !== 'object') return null;
  let { start, end } = span;
  if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
  if (start < 0) start = 0;
  if (end > text.length) end = text.length;
  if (end <= start) return null;
  while (start < end && /\s/.test(text[start])) start += 1;
  while (end > start && /\s/.test(text[end - 1])) end -= 1;
  if (end <= start) return null;
  return { start, end, rule: span.rule ? String(span.rule) : 'rule' };
}

/**
 * @returns {Array<{start:number,end:number,category:string,rule:string,priority:number,value:string}>}
 */
export function collectSpans(text, { detectors = builtinDetectors, disabled = new Set() } = {}) {
  if (typeof text !== 'string' || text.length === 0) return [];
  const candidates = [];
  for (const detector of detectors) {
    if (!detector || typeof detector.detect !== 'function') continue;
    if (disabled.has(detector.category)) continue;
    let spans;
    try {
      spans = detector.detect(text);
    } catch {
      continue; // детектор не должен ронять весь запрос
    }
    if (!Array.isArray(spans)) continue;
    const priority = detector.priority ?? PRIORITY[detector.category] ?? 10;
    for (const raw of spans) {
      const span = normalizeSpan(text, raw);
      if (!span) continue;
      candidates.push({
        ...span,
        category: detector.category,
        priority,
        value: text.slice(span.start, span.end),
      });
    }
  }
  return resolveOverlaps(candidates);
}

/**
 * Жадно выбирает непересекающиеся спаны: сначала по приоритету, затем по длине,
 * затем по позиции (детерминированно).
 *
 * Биточная карта вместо `accepted.some(...)`: при тысячах вхождений (большая история
 * сессии) O(n²) давала секунды на запрос. Карта по длине текста — O(длина текста).
 */
export function resolveOverlaps(candidates) {
  if (candidates.length === 0) return [];
  const sorted = [...candidates].sort((a, b) =>
    b.priority - a.priority ||
    (b.end - b.start) - (a.end - a.start) ||
    a.start - b.start);
  let maxEnd = 0;
  for (const span of sorted) if (span.end > maxEnd) maxEnd = span.end;
  const taken = new Uint8Array(maxEnd);
  const accepted = [];
  for (const span of sorted) {
    let free = true;
    for (let index = span.start; index < span.end; index += 1) {
      if (taken[index] !== 0) {
        free = false;
        break;
      }
    }
    if (!free) continue;
    for (let index = span.start; index < span.end; index += 1) taken[index] = 1;
    accepted.push(span);
  }
  accepted.sort((a, b) => a.start - b.start);
  return accepted;
}

/** Включена ли категория с учётом config.pii / config.secrets. */
export function isCategoryEnabled(category, config) {
  const pii = config?.pii ?? {};
  const secrets = config?.secrets ?? {};
  if (SECRET_CATEGORIES.includes(category)) {
    const toggle = SECRET_TOGGLES[category];
    return toggle ? secrets[toggle] !== false : true;
  }
  const toggle = PII_TOGGLES[category];
  if (!toggle) return true;
  return pii[toggle] !== false;
}

/** Список категорий, выключенных конфигом (для disabled Set агрегатора). */
export function disabledCategories(config) {
  const all = [...Object.values(SECRET_TOGGLES), ...Object.values(PII_TOGGLES)];
  const disabled = new Set();
  for (const [category, toggle] of Object.entries({ ...PII_TOGGLES })) {
    const pii = config?.pii ?? {};
    if (pii[toggle] === false) disabled.add(category);
  }
  for (const category of SECRET_CATEGORIES) {
    const toggle = SECRET_TOGGLES[category];
    const secrets = config?.secrets ?? {};
    if (toggle && secrets[toggle] === false) disabled.add(category);
  }
  return { disabled, all, unknown: [] };
}
