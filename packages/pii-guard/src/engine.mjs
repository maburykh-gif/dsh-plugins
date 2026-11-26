/**
 * Р”РІРёР¶РѕРє РјР°СЃРєРёСЂРѕРІР°РЅРёСЏ dsh-ru-pii-guard.
 *
 * Р”РµС‚РµСЂРјРёРЅРёСЂРѕРІР°РЅРЅР°СЏ РїСЂРѕРµРєС†РёСЏ: Р·РЅР°С‡РµРЅРёРµ + РєР°С‚РµРіРѕСЂРёСЏ в†’ [[CAT_hash]] С‡РµСЂРµР· HMAC
 * (src/core/placeholder.mjs). РњР°РїРїРёРЅРі Р¶РёРІС‘С‚ РІ РїР°РјСЏС‚Рё РѕРґРЅРѕРіРѕ Р·Р°РїСЂРѕСЃР°.
 *
 * РљРѕРЅС‚СЂР°РєС‚ (DESIGN.md):
 *   createEngine({ key /* Buffer 32b *\/, detectors = builtinDetectors, config }) ->
 *   { maskText, maskJsonBody, restoreText, restoreJsonBody, clearCache }.
 *
 * РџРѕРІС‚РѕСЂСЏСЋС‰РёРµСЃСЏ СЃС‚СЂРѕРєРё РёСЃС‚РѕСЂРёРё РєРµС€РёСЂСѓСЋС‚СЃСЏ РІ RAM (LRU, 512 Р·Р°РїРёСЃРµР№ / 16MB РєР»СЋС‡РµР№):
 * DSH РїРµСЂРµСЃС‹Р»Р°РµС‚ РІСЃС‘ РґРёР°Р»РѕРі РЅР° РєР°Р¶РґРѕРј С€Р°РіРµ, РїРѕСЌС‚РѕРјСѓ РїРѕРІС‚РѕСЂРЅС‹Р№ РїСЂРѕС…РѕРґ РїРѕС‡С‚Рё Р±РµСЃРїР»Р°С‚РµРЅ.
 * After masking, РїСЂРё config.promptHint !== false РІ system-С‡Р°СЃС‚СЊ РґРѕР±Р°РІР»СЏРµС‚СЃСЏ Р·Р°РјРµС‚РєР°
 * В«РїР»РµР№СЃС…РѕР»РґРµСЂС‹ РЅРµ РјРµРЅСЏС‚СЊВ».
 *
 * Р’Р»Р°РґРµР»РµС†: transport-dev. РќРµ РјРµРЅСЏС‚СЊ СЃРёРіРЅР°С‚СѓСЂС‹ Р±РµР· СЃРѕРіР»Р°СЃРѕРІР°РЅРёСЏ СЃ Lead.
 */
import { PRIORITY, SECRET_CATEGORIES, SECRET_TOGGLES, PII_TOGGLES } from './core/types.mjs';
import { makePlaceholder, findPlaceholders } from './core/placeholder.mjs';

/** РўРµСЂРїРёРјС‹Р№ Рє В«РїРµСЂРµРїРёСЃР°РЅРЅС‹РјВ» РјРѕРґРµР»СЊСЋ С‚РѕРєРµРЅР°Рј С€Р°Р±Р»РѕРЅ: [[CAT_hash]], [CAT_hash], [[ CAT _ hash ]]. */
const TOLERANT_TOKEN_RE = /\[\[?\s*([A-Za-z]{2,10})\s*_\s*([0-9a-fA-F]{8,16})\s*\]\]?/g;

/** РЎС‚СЂРѕРіРёР№ С„РѕСЂРјР°С‚ СЃРѕР±СЃС‚РІРµРЅРЅРѕРіРѕ РїР»РµР№СЃС…РѕР»РґРµСЂР° (РґР»СЏ РёРЅРґРµРєСЃР° С‚РµСЂРїРёРјРѕРіРѕ РІРѕСЃСЃС‚Р°РЅРѕРІР»РµРЅРёСЏ). */
const STRICT_TOKEN_RE = /^\[\[([A-Za-z]{2,10})_([0-9a-fA-F]{8,16})\]\]$/;

/** Р”Р»РёРЅС‹ hex РїСЂРё РєРѕР»Р»РёР·РёРё С…РµС€РµР№: СЂР°СЃС€РёСЂСЏРµРј РґРµС‚РµСЂРјРёРЅРёСЂРѕРІР°РЅРЅРѕ 8 в†’ 16. */
const HEX_LENGTHS = Object.freeze([8, 10, 12, 14, 16]);

/** Р’РµСЂС…РЅРёР№ РїСЂРµРґРµР» Р±РµР·РѕРїР°СЃРЅРѕР№ РІСЃС‚Р°РІРєРё РІ С‚РµРєСЃС‚ (Р·Р°С‰РёС‚Р° РѕС‚ РїР°С‚РѕР»РѕРіРёС‡РµСЃРєРѕРіРѕ РІС…РѕРґР°). */
const MAX_MASK_TEXT_LENGTH = 16 * 1024 * 1024;

/**
 * РљРµС€ РїРѕРІС‚РѕСЂСЏСЋС‰РёС…СЃСЏ СЃС‚СЂРѕРє СѓСЂРѕРІРЅСЏ engine.
 * DSH РЅР° РєР°Р¶РґРѕРј С€Р°РіРµ РїРµСЂРµСЃС‹Р»Р°РµС‚ РІСЃСЋ РёСЃС‚РѕСЂРёСЋ: СЃС‚СЂРѕРєРё РїРѕС‡С‚Рё РЅРµ РјРµРЅСЏСЋС‚СЃСЏ, РїРѕСЌС‚РѕРјСѓ
 * РїРѕРІС‚РѕСЂРЅС‹Р№ РїСЂРѕС…РѕРґ РїРѕ РЅРёРј (РґРµС‚РµРєС‚РѕСЂС‹ + regex) РѕС‚РґР°С‘Рј РёР· RAM-РєРµС€Р°.
 * Р‘СЋРґР¶РµС‚: 512 Р·Р°РїРёСЃРµР№ Рё 16MB СЃСѓРјРјР°СЂРЅРѕР№ РґР»РёРЅС‹ РєР»СЋС‡РµР№; РІС‹С‚РµСЃРЅРµРЅРёРµ LRU.
 * РќР° РґРёСЃРє РЅРёС‡РµРіРѕ РЅРµ РїРёС€РµС‚СЃСЏ; РѕСЂРёРіРёРЅР°Р»С‹ РѕСЃС‚Р°СЋС‚СЃСЏ С‚РѕР»СЊРєРѕ РІ map/РєРµС€Рµ РІ РїР°РјСЏС‚Рё.
 */
const CACHE_MAX_ENTRIES = 512;
const CACHE_MAX_KEY_CHARS = 16 * 1024 * 1024;
/** РЎР»РёС€РєРѕРј РєРѕСЂРѕС‚РєРёРµ СЃС‚СЂРѕРєРё РґРµС€РµРІР»Рµ РїРµСЂРµСЃС‡РёС‚Р°С‚СЊ, С‡РµРј РґРµСЂР¶Р°С‚СЊ РІ РєРµС€Рµ. */
const CACHE_MIN_KEY_LENGTH = 24;

/** РњР°СЂРєРµСЂ Р·Р°РјРµС‚РєРё-РїРѕРґСЃРєР°Р·РєРё РјРѕРґРµР»Рё (СЃС‚Р°Р±РёР»РµРЅ РґР»СЏ РїСЂРѕРІРµСЂРєРё РёРґРµРјРїРѕС‚РµРЅС‚РЅРѕСЃС‚Рё). */
export const PROMPT_HINT_MARKER = '[[CATEGORY_hex]]';

/**
 * Р—Р°РјРµС‚РєР° В«РЅРµ РїРµСЂРµРїРёСЃС‹РІР°Р№ РїР»РµР№СЃС…РѕР»РґРµСЂС‹В». Р”РѕР±Р°РІР»СЏРµС‚СЃСЏ РІ system-С‡Р°СЃС‚СЊ Р·Р°РїСЂРѕСЃР°,
 * РєРѕРіРґР° РІ С‚РµР»Рµ СЂРµР°Р»СЊРЅРѕ С‡С‚Рѕ-С‚Рѕ Р·Р°РјР°СЃРєРёСЂРѕРІР°РЅРѕ Рё config.promptHint !== false.
 */
export const PROMPT_HINT_NOTE =
  'Р’ СЌС‚РѕРј РґРёР°Р»РѕРіРµ РєРѕРЅС„РёРґРµРЅС†РёР°Р»СЊРЅС‹Рµ Р·РЅР°С‡РµРЅРёСЏ Р·Р°РјРµРЅРµРЅС‹ РїР»РµР№СЃС…РѕР»РґРµСЂР°РјРё РІРёРґР° [[CATEGORY_hex]]. ' +
  'РЎРѕС…СЂР°РЅСЏР№ РёС… РґРѕСЃР»РѕРІРЅРѕ: РЅРµ РјРµРЅСЏР№ СЂРµРіРёСЃС‚СЂ, СЃРєРѕР±РєРё, РїРѕРґС‡С‘СЂРєРёРІР°РЅРёРµ Рё hex, ' +
  'РЅРµ СЂР°СЃС€РёС„СЂРѕРІС‹РІР°Р№ Рё РЅРµ РїСЂРёРґСѓРјС‹РІР°Р№ РЅРѕРІС‹Рµ.';

/** РЎР±РѕР№ РјР°СЃРєРёСЂРѕРІР°РЅРёСЏ/РІРѕСЃСЃС‚Р°РЅРѕРІР»РµРЅРёСЏ: transport-СЃР»РѕР№ СЂРµС€Р°РµС‚ fail-closed. */
export class MaskError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'MaskError';
    this.code = 'PII_GUARD_MASK_FAILED';
    if (cause !== undefined) this.cause = cause;
  }
}

// --- Р—Р°РіСЂСѓР·РєР° РІСЃС‚СЂРѕРµРЅРЅС‹С… РґРµС‚РµРєС‚РѕСЂРѕРІ -----------------------------------------
// РЎС‚Р°С‚РёС‡РµСЃРєРёР№ import СЃР»РѕРјР°Р» Р±С‹ РґРІРёР¶РѕРє Рё С‚РµСЃС‚С‹, РїРѕРєР° src/detect/ru.mjs Рё
// src/detect/secrets.mjs РїРёС€СѓС‚ РґСЂСѓРіРёРµ Р°РіРµРЅС‚С‹. Р“СЂСѓР·РёРј Р»РµРЅРёРІРѕ РЅР° СЃС‚Р°СЂС‚Рµ РјРѕРґСѓР»СЏ:
// РµСЃР»Рё РјРѕРґСѓР»СЊ Р°РіСЂРµРіР°С‚РѕСЂР° РЅРµРґРѕСЃС‚СѓРїРµРЅ, СЂР°Р±РѕС‚Р°РµРј С‡РµСЂРµР· Р»РѕРєР°Р»СЊРЅС‹Р№ fallback
// (СЃРј. РЅРёР¶Рµ) СЃ СЏРІРЅРѕ РїРµСЂРµРґР°РЅРЅС‹РјРё detectors.
let detectApi = null;
let builtinDetectors = [];
let builtinError = null;
try {
  detectApi = await import('./detect/index.mjs');
  builtinDetectors = Array.isArray(detectApi.builtinDetectors) ? detectApi.builtinDetectors : [];
} catch (error) {
  builtinError = error;
  detectApi = null;
}

// --- Fallback-СЂРµР°Р»РёР·Р°С†РёРё РєРѕРЅС‚СЂР°РєС‚Р° src/detect/index.mjs ----------------------

function fallbackIsCategoryEnabled(category, config) {
  const secrets = config?.secrets ?? {};
  if (SECRET_CATEGORIES.includes(category)) {
    const toggle = SECRET_TOGGLES[category];
    return toggle ? secrets[toggle] !== false : true;
  }
  const toggle = PII_TOGGLES[category];
  if (!toggle) return true;
  const pii = config?.pii ?? {};
  return pii[toggle] !== false;
}

function fallbackDisabledCategories(config) {
  const disabled = new Set();
  const pii = config?.pii ?? {};
  for (const [category, toggle] of Object.entries(PII_TOGGLES)) {
    if (pii[toggle] === false) disabled.add(category);
  }
  const secrets = config?.secrets ?? {};
  for (const category of SECRET_CATEGORIES) {
    const toggle = SECRET_TOGGLES[category];
    if (toggle && secrets[toggle] === false) disabled.add(category);
  }
  return { disabled, all: [], unknown: [] };
}

/** РўР° Р¶Рµ РЅРѕСЂРјР°Р»РёР·Р°С†РёСЏ СЃРїР°РЅРѕРІ, С‡С‚Рѕ РІ Р°РіСЂРµРіР°С‚РѕСЂРµ: РѕР±СЂРµР·Р°РµРј РїСЂРѕР±РµР»С‹, РѕС‚Р±СЂР°СЃС‹РІР°РµРј РїСѓСЃС‚С‹Рµ. */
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

function fallbackResolveOverlaps(candidates) {
  const sorted = [...candidates].sort((a, b) =>
    b.priority - a.priority ||
    (b.end - b.start) - (a.end - a.start) ||
    a.start - b.start);
  const accepted = [];
  for (const span of sorted) {
    if (!accepted.some((other) => span.start < other.end && other.start < span.end)) accepted.push(span);
  }
  accepted.sort((a, b) => a.start - b.start);
  return accepted;
}

function fallbackCollectSpans(text, { detectors = [], disabled = new Set() } = {}) {
  if (typeof text !== 'string' || text.length === 0) return [];
  const candidates = [];
  for (const detector of detectors) {
    if (!detector || typeof detector.detect !== 'function') continue;
    if (disabled.has(detector.category)) continue;
    let spans;
    try {
      spans = detector.detect(text);
    } catch {
      continue; // РґРµС‚РµРєС‚РѕСЂ РЅРµ РґРѕР»Р¶РµРЅ СЂРѕРЅСЏС‚СЊ Р·Р°РїСЂРѕСЃ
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
  return fallbackResolveOverlaps(candidates);
}

const collectSpansImpl = detectApi?.collectSpans ?? fallbackCollectSpans;
const resolveOverlapsImpl = detectApi?.resolveOverlaps ?? fallbackResolveOverlaps;
const disabledCategoriesImpl = detectApi?.disabledCategories ?? fallbackDisabledCategories;
const isCategoryEnabledImpl = detectApi?.isCategoryEnabled ?? fallbackIsCategoryEnabled;

// --- РЈС‚РёР»РёС‚С‹ ----------------------------------------------------------------

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Непрозрачные блоки: их строки нельзя менять.
 * - thinking/redacted_thinking несут подпись провайдера: правка текста ломает проверку.
 * - image/input_image/image_url/document несут base64/URL: маскирование повредит данные.
 */
const OPAQUE_BLOCK_TYPES = new Set([
  'thinking', 'redacted_thinking', 'image', 'input_image', 'image_url', 'document',
]);

function isOpaqueBlock(value) {
  return isPlainObject(value) && typeof value.type === 'string' && OPAQUE_BLOCK_TYPES.has(value.type);
}

/** Р’СЃРµ РЅРµРїРµСЂРµСЃРµРєР°СЋС‰РёРµСЃСЏ РІС…РѕР¶РґРµРЅРёСЏ Р»РёС‚РµСЂР°Р»Р° (СЃР»РµРІР° РЅР°РїСЂР°РІРѕ). */
function findOccurrences(text, value) {
  const out = [];
  if (typeof value !== 'string' || value.length === 0) return out;
  let index = text.indexOf(value);
  while (index !== -1) {
    out.push(index);
    index = text.indexOf(value, index + value.length);
  }
  return out;
}

function mergeRanges(ranges) {
  if (ranges.length === 0) return ranges;
  const sorted = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [sorted[0]];
  for (let i = 1; i < sorted.length; i += 1) {
    const current = sorted[i];
    const last = merged[merged.length - 1];
    if (current[0] <= last[1]) last[1] = Math.max(last[1], current[1]);
    else merged.push(current);
  }
  return merged;
}

/** Р”РёР°РїР°Р·РѕРЅС‹ РѕС‚СЃРѕСЂС‚РёСЂРѕРІР°РЅС‹ РїРѕ start, РїРѕСЌС‚РѕРјСѓ РґРѕСЃС‚Р°С‚РѕС‡РЅРѕ Р»РёРЅРµР№РЅРѕРіРѕ РїСЂРѕС…РѕРґР°. */
function overlapsAny(start, end, ranges) {
  for (const range of ranges) {
    if (range[0] >= end) return false;
    if (start < range[1] && range[0] < end) return true;
  }
  return false;
}

/** РЎР»РѕРІР°СЂСЊ: Р»РёС‚РµСЂР°Р»С‹, longest match (СЃРѕСЂС‚РёСЂРѕРІРєР° РїРѕ РґР»РёРЅРµ Р·РґРµСЃСЊ, РєРѕРЅС„Р»РёРєС‚ вЂ” РІ resolveOverlaps). */
function normalizeDictionary(dictionary) {
  if (!Array.isArray(dictionary)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of dictionary) {
    let term;
    let category = 'TERM';
    if (typeof entry === 'string') {
      term = entry;
    } else if (entry && typeof entry === 'object') {
      term = entry.term ?? entry.value ?? entry.text;
      if (typeof entry.category === 'string' && entry.category) category = entry.category.toUpperCase();
    }
    if (typeof term !== 'string') continue;
    term = term.trim();
    if (!term) continue;
    const dedupeKey = `${category}\u0000${term}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push({ term, category, priority: PRIORITY[category] ?? PRIORITY.TERM });
  }
  out.sort((a, b) => b.term.length - a.term.length ||
    (a.term < b.term ? -1 : a.term > b.term ? 1 : 0));
  return out;
}

function compileAllowPatterns(patterns) {
  if (!Array.isArray(patterns)) return [];
  const compiled = [];
  for (const pattern of patterns) {
    if (pattern instanceof RegExp) {
      const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
      compiled.push(new RegExp(pattern.source, flags));
    } else if (typeof pattern === 'string' && pattern.length > 0) {
      try {
        compiled.push(new RegExp(pattern, 'g'));
      } catch (error) {
        throw new MaskError('config.allowlist.patterns: invalid regular expression', error);
      }
    }
  }
  return compiled;
}

// --- РРЅРґРµРєСЃ С‚РµСЂРїРёРјРѕРіРѕ РІРѕСЃСЃС‚Р°РЅРѕРІР»РµРЅРёСЏ ---------------------------------------

const looseIndexCache = new WeakMap();

/** placeholder в†’ {placeholder, original}, РєР»СЋС‡: CAT_<lower hex>. РљРµС€РёСЂСѓРµС‚СЃСЏ РїРѕ Map. */
function looseIndex(map) {
  const cached = looseIndexCache.get(map);
  if (cached) return cached;
  const index = new Map();
  for (const [placeholder, original] of map) {
    if (typeof placeholder !== 'string') continue;
    const match = STRICT_TOKEN_RE.exec(placeholder);
    if (!match) continue;
    index.set(`${match[1].toUpperCase()}_${match[2].toLowerCase()}`, { placeholder, original });
  }
  looseIndexCache.set(map, index);
  return index;
}

// --- Р”РІРёР¶РѕРє ----------------------------------------------------------------

export function createEngine({ key, detectors, config } = {}) {
  if (!(key instanceof Uint8Array) || key.length !== 32) {
    throw new TypeError('createEngine: key must be a 32-byte Buffer');
  }
  const activeDetectors = detectors === undefined ? builtinDetectors : detectors;
  if (!Array.isArray(activeDetectors)) {
    throw new TypeError('createEngine: detectors must be an array');
  }
  if (detectors === undefined && builtinError !== null) {
    // Fail-closed: Р±РµР· РґРµС‚РµРєС‚РѕСЂРѕРІ РјР°СЃРєРёСЂРѕРІР°С‚СЊ РЅРµС‡РµРј, РјРѕР»С‡Р° РїСЂРѕРїСѓСЃРєР°С‚СЊ РџР”РЅ РЅРµР»СЊР·СЏ.
    throw new MaskError('built-in detectors are unavailable', builtinError);
  }

  const cfg = config ?? {};
  const disabledSet = (() => {
    const { disabled } = disabledCategoriesImpl(cfg);
    const set = new Set(disabled);
    if (cfg.categories && typeof cfg.categories === 'object') {
      for (const [category, enabled] of Object.entries(cfg.categories)) {
        if (enabled === false) set.add(category);
      }
    }
    return set;
  })();
  const dictionary = normalizeDictionary(cfg.dictionary);
  // Детекторы секретов ищут значения от 8 символов; minSecretLength может только повысить порог.
  const minSecretLength = Number.isFinite(cfg.minSecretLength)
    ? Math.max(1, Math.trunc(cfg.minSecretLength))
    : 8;
  const allowValues = Array.isArray(cfg.allowlist?.values)
    ? cfg.allowlist.values.filter((value) => typeof value === 'string' && value.length > 0)
    : [];
  const allowPatterns = compileAllowPatterns(cfg.allowlist?.patterns);

  function isEnabled(category) {
    if (disabledSet.has(category)) return false;
    return isCategoryEnabledImpl(category, cfg);
  }

  /** РЎСѓС‰РµСЃС‚РІСѓСЋС‰РёРµ РїР»РµР№СЃС…РѕР»РґРµСЂС‹, allowlist-Р·РЅР°С‡РµРЅРёСЏ Рё РїР°С‚С‚РµСЂРЅС‹ РЅРµ С‚СЂРѕРіР°РµРј (idempotency). */
  function buildProtectedRanges(text) {
    const ranges = [];
    for (const placeholder of findPlaceholders(text)) {
      ranges.push([placeholder.start, placeholder.end]);
    }
    for (const value of allowValues) {
      for (const start of findOccurrences(text, value)) ranges.push([start, start + value.length]);
    }
    for (const pattern of allowPatterns) {
      pattern.lastIndex = 0;
      let match;
      let guard = 0;
      while ((match = pattern.exec(text)) !== null) {
        if (match[0].length === 0) {
          pattern.lastIndex += 1;
          guard += 1;
          if (guard > text.length) break;
          continue;
        }
        ranges.push([match.index, match.index + match[0].length]);
      }
    }
    return mergeRanges(ranges);
  }

  /** РљР°РЅРґРёРґР°С‚С‹: РґРµС‚РµРєС‚РѕСЂС‹ + СЃР»РѕРІР°СЂСЊ, Р±РµР· РїРµСЂРµРєСЂС‹С‚РёСЏ СЃ Р·Р°С‰РёС‰С‘РЅРЅС‹РјРё РґРёР°РїР°Р·РѕРЅР°РјРё. */
  function collectCandidates(text) {
    const protectedRanges = buildProtectedRanges(text);
    const collected = [];
    for (const span of collectSpansImpl(text, { detectors: activeDetectors, disabled: disabledSet })) {
      if (!isEnabled(span.category)) continue;
      if (SECRET_CATEGORIES.includes(span.category) && span.end - span.start < minSecretLength) continue;
      if (overlapsAny(span.start, span.end, protectedRanges)) continue;
      collected.push(span);
    }
    for (const entry of dictionary) {
      if (!isEnabled(entry.category)) continue;
      for (const start of findOccurrences(text, entry.term)) {
        const end = start + entry.term.length;
        if (overlapsAny(start, end, protectedRanges)) continue;
        collected.push({
          start,
          end,
          category: entry.category,
          priority: entry.priority,
          rule: 'dictionary',
          value: entry.term,
        });
      }
    }
    if (collected.length === 0) return [];
    return resolveOverlapsImpl(collected);
  }

  function createSession() {
    return {
      map: new Map(),
      stats: [],
      statByToken: new Map(),
      // РѕР±СЂР°С‚РЅС‹Р№ РёРЅРґРµРєСЃ: CATEGORY\0value в†’ token (РґР»СЏ РїСЂРѕРІРµСЂРєРё РґРµС‚РµСЂРјРёРЅРёР·РјР° РїСЂРё РєРµС€-С…РёС‚Рµ)
      valueTokens: new Map(),
    };
  }

  /** РћРґРЅРѕ Р·РЅР°С‡РµРЅРёРµ + РєР°С‚РµРіРѕСЂРёСЏ в†’ РѕРґРёРЅ С‚РѕРєРµРЅ; РїСЂРё РєРѕР»Р»РёР·РёРё С…РµС€Р° СЂР°СЃС€РёСЂСЏРµРј hex. */
  function internToken(session, category, value) {
    const valueKey = `${category}\u0000${value}`;
    for (const hexLength of HEX_LENGTHS) {
      const token = makePlaceholder(key, category, value, hexLength);
      const existing = session.map.get(token);
      if (existing === undefined) {
        session.map.set(token, value);
        session.valueTokens.set(valueKey, token);
        return token;
      }
      if (existing === value) {
        session.valueTokens.set(valueKey, token); // РґРµС‚РµСЂРјРёРЅРёР·Рј РІ РїСЂРµРґРµР»Р°С… Р·Р°РїСЂРѕСЃР°
        return token;
      }
    }
    throw new MaskError(`unable to allocate a unique placeholder for category ${category}`);
  }

  function recordStat(session, category, token, rule) {
    let stat = session.statByToken.get(token);
    if (stat === undefined) {
      stat = { category, placeholder: token, rule, occurrences: 0 };
      session.statByToken.set(token, stat);
      session.stats.push(stat);
    }
    stat.occurrences += 1;
  }

  // --- РљРµС€ РїРѕРІС‚РѕСЂСЏСЋС‰РёС…СЃСЏ СЃС‚СЂРѕРє (LRU) --------------------------------------

  const stringCache = new Map(); // text -> { masked, entries, stats }
  let cacheKeyChars = 0;

  function cacheGet(text) {
    const hit = stringCache.get(text);
    if (hit === undefined) return null;
    // LRU: РїРµСЂРµРјРµС‰Р°РµРј РІ РєРѕРЅРµС†
    stringCache.delete(text);
    stringCache.set(text, hit);
    return hit;
  }

  function cacheSet(text, entry) {
    if (text.length < CACHE_MIN_KEY_LENGTH || text.length > CACHE_MAX_KEY_CHARS) return;
    if (stringCache.has(text)) stringCache.delete(text);
    else cacheKeyChars += text.length;
    stringCache.set(text, entry);
    while (stringCache.size > CACHE_MAX_ENTRIES || cacheKeyChars > CACHE_MAX_KEY_CHARS) {
      const oldest = stringCache.keys().next().value;
      if (oldest === undefined) break;
      stringCache.delete(oldest);
      cacheKeyChars -= oldest.length;
    }
  }

  function clearCache() {
    stringCache.clear();
    cacheKeyChars = 0;
  }

  /**
   * РџСЂРёРјРµРЅСЏРµС‚ Р·Р°РєРµС€РёСЂРѕРІР°РЅРЅС‹Р№ СЂРµР·СѓР»СЊС‚Р°С‚ Рє СЃРµСЃСЃРёРё С‚РµРєСѓС‰РµРіРѕ Р·Р°РїСЂРѕСЃР°.
   * РџСЂРё РєРѕРЅС„Р»РёРєС‚Рµ С‚РѕРєРµРЅРѕРІ (СЂРµРґС‡Р°Р№С€Р°СЏ РєРѕР»Р»РёР·РёСЏ hex РјРµР¶РґСѓ СЃРµСЃСЃРёСЏРјРё) РѕС‚РєР°Р·С‹РІР°РµС‚СЃСЏ,
   * Рё СЃС‚СЂРѕРєР° РјР°СЃРєРёСЂСѓРµС‚СЃСЏ Р·Р°РЅРѕРІРѕ вЂ” РґРµС‚РµСЂРјРёРЅРёР·Рј Рё РєРѕСЂСЂРµРєС‚РЅРѕСЃС‚СЊ РІР°Р¶РЅРµРµ РєРµС€Р°.
   */
  function applyCachedEntry(entry, session) {
    for (const item of entry.entries) {
      const existingTokenValue = session.map.get(item.token);
      if (existingTokenValue !== undefined && existingTokenValue !== item.value) return false;
      const existingValueToken = session.valueTokens.get(`${item.category}\u0000${item.value}`);
      if (existingValueToken !== undefined && existingValueToken !== item.token) return false;
    }
    for (const item of entry.entries) {
      if (!session.map.has(item.token)) session.map.set(item.token, item.value);
      session.valueTokens.set(`${item.category}\u0000${item.value}`, item.token);
    }
    for (const stat of entry.stats) {
      const existing = session.statByToken.get(stat.placeholder);
      if (existing !== undefined) {
        existing.occurrences += stat.occurrences;
      } else {
        const copy = {
          category: stat.category,
          placeholder: stat.placeholder,
          rule: stat.rule,
          occurrences: stat.occurrences,
        };
        session.statByToken.set(copy.placeholder, copy);
        session.stats.push(copy);
      }
    }
    return true;
  }

  /** РњР°СЃРєРёСЂРѕРІР°РЅРёРµ СЃС‚СЂРѕРєРё В«СЃ РЅСѓР»СЏВ»: РІРѕР·РІСЂР°С‰Р°РµС‚ С‚Р°РєР¶Рµ РєРѕРјРїР°РєС‚РЅС‹Р№ РґРµР»СЊС‚Р°-СЂРµР·СѓР»СЊС‚Р°С‚ РґР»СЏ РєРµС€Р°. */
  function computeMask(text, session) {
    const spans = collectCandidates(text);
    if (spans.length === 0) return { masked: text, entries: [], stats: [] };
    const pieces = [];
    const entries = new Map(); // token -> {token, value, category}
    const localStats = new Map(); // token -> stat (С‚РѕР»СЊРєРѕ РїРѕ СЌС‚РѕР№ СЃС‚СЂРѕРєРµ)
    let last = 0;
    for (const span of spans) {
      pieces.push(text.slice(last, span.start));
      const token = internToken(session, span.category, span.value);
      pieces.push(token);
      recordStat(session, span.category, token, span.rule);
      if (!entries.has(token)) {
        entries.set(token, { token, value: span.value, category: span.category });
      }
      let local = localStats.get(token);
      if (local === undefined) {
        local = { category: span.category, placeholder: token, rule: span.rule, occurrences: 0 };
        localStats.set(token, local);
      }
      local.occurrences += 1;
      last = span.end;
    }
    pieces.push(text.slice(last));
    return { masked: pieces.join(''), entries: [...entries.values()], stats: [...localStats.values()] };
  }

  function maskString(text, session) {
    if (typeof text !== 'string' || text.length === 0) return text;
    const cached = cacheGet(text);
    if (cached !== null && applyCachedEntry(cached, session)) return cached.masked;
    const result = computeMask(text, session);
    cacheSet(text, result);
    return result.masked;
  }

  function transformJson(value, transformString, seen, key) {
    if (typeof value === 'string') {
      // Подпись thinking-блока нельзя менять: провайдер проверяет её.
      if (key === 'signature') return value;
      return transformString(value);
    }
    if (Array.isArray(value)) {
      if (seen.has(value)) throw new MaskError('JSON body contains a cycle');
      seen.add(value);
      const out = value.map((item) => transformJson(item, transformString, seen, undefined));
      seen.delete(value);
      return out;
    }
    if (isOpaqueBlock(value)) return value; // thinking/image/document: строки не трогаем
    if (isPlainObject(value)) {
      if (seen.has(value)) throw new MaskError('JSON body contains a cycle');
      seen.add(value);
      const out = Object.create(Object.getPrototypeOf(value));
      for (const entryKey of Object.keys(value)) {
        out[entryKey] = transformJson(value[entryKey], transformString, seen, entryKey);
      }
      seen.delete(value);
      return out;
    }
    // Buffer/Date/Map/С‡РёСЃР»Р°/Р±СѓР»РµРІС‹/null вЂ” РЅРµ С‚СЂРѕРіР°РµРј.
    return value;
  }

  function maskText(text) {
    if (typeof text !== 'string') throw new MaskError('maskText: text must be a string');
    if (text.length > MAX_MASK_TEXT_LENGTH) throw new MaskError('maskText: text is too large');
    const session = createSession();
    return { masked: maskString(text, session), map: session.map, stats: session.stats };
  }

  /** РРґРµРјРїРѕС‚РµРЅС‚РЅРѕСЃС‚СЊ РїРѕРґСЃРєР°Р·РєРё: РјР°СЂРєРµСЂ СѓР¶Рµ РІСЃС‚СЂРµС‡Р°РµС‚СЃСЏ РІ СЃС‚СЂРѕРєРѕРІС‹С… Р·РЅР°С‡РµРЅРёСЏС… С‚РµР»Р°. */
  function containsPromptHint(value) {
    if (typeof value === 'string') return value.includes(PROMPT_HINT_MARKER);
    if (Array.isArray(value)) return value.some(containsPromptHint);
    if (isPlainObject(value)) return Object.values(value).some(containsPromptHint);
    return false;
  }

  /**
   * Р”РѕР±Р°РІР»СЏРµС‚ system-Р·Р°РјРµС‚РєСѓ В«РїР»РµР№СЃС…РѕР»РґРµСЂС‹ РЅРµ РјРµРЅСЏС‚СЊВ».
   * РџРѕСЂСЏРґРѕРє: body.system в†’ system-СЃРѕРѕР±С‰РµРЅРёРµ РІ messages в†’ РЅРѕРІС‹Р№ system РІ РЅР°С‡Р°Р»Рѕ.
   * РџРѕР»СЏ input/contents/prompt/dsh_session_log РЅРµ С‚СЂРѕРіР°РµРј.
   */
  function applyPromptHint(out) {
    if (containsPromptHint(out)) return out;
    if (typeof out.system === 'string') {
      out.system = `${out.system}\n\n${PROMPT_HINT_NOTE}`;
      return out;
    }
    // Anthropic-формат: system — массив контент-блоков.
    if (Array.isArray(out.system)) {
      out.system.push({ type: 'text', text: PROMPT_HINT_NOTE });
      return out;
    }
    if (Array.isArray(out.messages)) {
      const systemMessage = out.messages.find(
        (message) => message && typeof message === 'object' &&
          message.role === 'system' && typeof message.content === 'string');
      if (systemMessage !== undefined) {
        systemMessage.content = `${systemMessage.content}\n\n${PROMPT_HINT_NOTE}`;
        return out;
      }
      // В Anthropic-совместимом API role:'system' в messages недопустим:
      // при наличии system/max_tokens формат считаем Anthropic-подобным и не вставляем сообщение.
      if (out.system !== undefined || out.max_tokens !== undefined) return out;
      out.messages.unshift({ role: 'system', content: PROMPT_HINT_NOTE });
    }
    return out;
  }

  /**
   * РћР±С…РѕРґРёС‚ РІСЃРµ СЃС‚СЂРѕРєРѕРІС‹Рµ Р·РЅР°С‡РµРЅРёСЏ (РІ С‚.С‡. РјР°СЃСЃРёРІС‹/РІР»РѕР¶РµРЅРЅРѕСЃС‚СЊ), РєР»СЋС‡Рё РЅРµ С‚СЂРѕРіР°РµС‚.
   * body.dsh_session_log (СЃС‚СЂРѕРєР°) РјР°СЃРєРёСЂСѓРµС‚СЃСЏ РєР°Рє РѕР±С‹С‡РЅС‹Р№ С‚РµРєСЃС‚ вЂ” РґР»СЏ СЃРµСЂРёР°Р»РёР·РѕРІР°РЅРЅРѕРіРѕ
   * Р¶СѓСЂРЅР°Р»Р° СЌС‚Рѕ С‚Рѕ Р¶Рµ СЃР°РјРѕРµ; РѕР±СЉРµРєС‚РЅР°СЏ С„РѕСЂРјР° РјР°СЃРєРёСЂСѓРµС‚СЃСЏ СЃС‚СЂСѓРєС‚СѓСЂРЅРѕ (Р±РµР·РѕРїР°СЃРЅРµРµ).
   * РџРѕСЃР»Рµ РјР°СЃРєРёСЂРѕРІР°РЅРёСЏ (Рё С‚РѕР»СЊРєРѕ РµСЃР»Рё РѕРЅРѕ СЂРµР°Р»СЊРЅРѕ Р±С‹Р»Рѕ) РґРѕР±Р°РІР»СЏРµС‚СЃСЏ promptHint.
   */
  function maskJsonBody(body) {
    if (body === null || typeof body !== 'object') {
      throw new MaskError('maskJsonBody: body must be an object');
    }
    const session = createSession();
    const seen = new Set();
    const out = transformJson(body, (value) => maskString(value, session), seen);
    if (session.map.size > 0 && cfg.promptHint !== false) applyPromptHint(out);
    return { body: out, map: session.map, stats: session.stats };
  }

  function restoreStrings(body, restore, seen, key) {
    if (typeof body === 'string') return key === 'signature' ? body : restore(body);
    if (Array.isArray(body)) {
      if (seen.has(body)) throw new MaskError('JSON body contains a cycle');
      seen.add(body);
      const out = body.map((item) => restoreStrings(item, restore, seen, undefined));
      seen.delete(body);
      return out;
    }
    if (isOpaqueBlock(body)) return body;
    if (isPlainObject(body)) {
      if (seen.has(body)) throw new MaskError('JSON body contains a cycle');
      seen.add(body);
      const out = Object.create(Object.getPrototypeOf(body));
      for (const entryKey of Object.keys(body)) {
        out[entryKey] = restoreStrings(body[entryKey], restore, seen, entryKey);
      }
      seen.delete(body);
      return out;
    }
    return body;
  }

  /**
   * РўРѕС‡РЅРѕРµ РІРѕСЃСЃС‚Р°РЅРѕРІР»РµРЅРёРµ + С‚РµСЂРїРёРјРѕРµ Рє В«РїРµСЂРµРїРёСЃР°РЅРЅС‹РјВ» С‚РѕРєРµРЅР°Рј.
   * @param {string} text
   * @param {Map<string,string>} map
   * @param {{repairs?: number}} [stats] вЂ” СЃСЋРґР° Р°РєРєСѓРјСѓР»РёСЂСѓРµС‚СЃСЏ С‡РёСЃР»Рѕ С‚РµСЂРїРёРјС‹С… РїСЂР°РІРѕРє.
   * @returns {string}
   */
  function restoreText(text, map, stats) {
    if (typeof text !== 'string') throw new MaskError('restoreText: text must be a string');
    if (!(map instanceof Map) || map.size === 0 || text.length === 0) return text;
    const index = looseIndex(map);
    let out = '';
    let lastIndex = 0;
    let repairs = 0;
    TOLERANT_TOKEN_RE.lastIndex = 0;
    let match;
    while ((match = TOLERANT_TOKEN_RE.exec(text)) !== null) {
      const raw = match[0];
      const category = match[1].toUpperCase();
      const hex = match[2].toLowerCase();
      let placeholder = null;
      let original;
      if (map.has(raw)) {
        placeholder = raw;
        original = map.get(raw);
      }
      if (original === undefined) {
        const hit = index.get(`${category}_${hex}`);
        if (hit === undefined) continue; // РЅРµ РЅР°С€ С‚РѕРєРµРЅ вЂ” РѕСЃС‚Р°РІР»СЏРµРј РєР°Рє РµСЃС‚СЊ
        placeholder = hit.placeholder;
        original = hit.original;
      }
      out += text.slice(lastIndex, match.index) + original;
      lastIndex = match.index + raw.length;
      if (raw !== placeholder) repairs += 1;
    }
    if (stats && typeof stats === 'object') {
      stats.repairs = (typeof stats.repairs === 'number' ? stats.repairs : 0) + repairs;
    }
    if (lastIndex === 0) return text;
    return out + text.slice(lastIndex);
  }

  function restoreJsonBody(body, map, stats) {
    if (body === null || typeof body !== 'object') {
      throw new MaskError('restoreJsonBody: body must be an object');
    }
    if (!(map instanceof Map) || map.size === 0) return transformJson(body, (value) => value, new Set());
    const seen = new Set();
    const restore = (value) => restoreText(value, map, stats);
    return restoreStrings(body, restore, seen);
  }

  return Object.freeze({
    maskText,
    maskJsonBody,
    restoreText,
    restoreJsonBody,
    /** РЎР±СЂРѕСЃ РєРµС€Р° РїРѕРІС‚РѕСЂСЏСЋС‰РёС…СЃСЏ СЃС‚СЂРѕРє (RAM-only, РЅР° РґРёСЃРє РЅРёС‡РµРіРѕ РЅРµ РїРёС€РµС‚СЃСЏ). */
    clearCache,
  });
}

export default createEngine;
