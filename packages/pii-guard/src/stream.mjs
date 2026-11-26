/**
 * Восстановление плейсхолдеров в текстовом потоке (SSE/JSON-фрагменты).
 *
 * Модель отдаёт ответ кусками; токен [[CAT_hash]] может быть разорван границей
 * чанков. Держим хвост (holdback) и отдаём только ту часть, где токен уже не
 * может быть недописан. Байты вне токенов не меняются.
 *
 * escape='json' — оригинал вставляется как содержимое JSON-строки
 * (JSON.stringify(original).slice(1, -1)); это нужно и для SSE `data:`-JSON,
 * и для tool-call arguments.
 *
 * Владелец: transport-dev.
 */
import { StringDecoder } from 'node:string_decoder';
import { placeholderMaxLen, jsonEscape } from './core/placeholder.mjs';

/** Хвост, который держим: максимальная длина токена + запас на «переписанные» пробелы. */
export const HOLD_BACK = placeholderMaxLen + 16;

const TOKEN_RE = /\[\[?\s*([A-Za-z]{2,10})\s*_\s*([0-9a-fA-F]{8,16})\s*\]\]?/g;
const STRICT_TOKEN_RE = /^\[\[([A-Za-z]{2,10})_([0-9a-fA-F]{8,16})\]\]$/;

/** placeholder → {placeholder, original}, ключ CAT_<lower hex>; для терпимого поиска. */
function buildLooseIndex(map) {
  const index = new Map();
  for (const [placeholder, original] of map) {
    if (typeof placeholder !== 'string') continue;
    const match = STRICT_TOKEN_RE.exec(placeholder);
    if (!match) continue;
    index.set(`${match[1].toUpperCase()}_${match[2].toLowerCase()}`, { placeholder, original });
  }
  return index;
}

/**
 * @param {{ map: Map<string,string>, escape?: 'json'|'none' }} options
 * @returns {{ push(chunk: string|Uint8Array): string, flush(): string, repairs: number }}
 */
export function createTextStreamRestorer({ map, escape = 'none' } = {}) {
  if (!(map instanceof Map)) throw new TypeError('createTextStreamRestorer: map must be a Map');
  const escapeJson = escape === 'json';
  const index = buildLooseIndex(map);
  const TOKEN_MAX = placeholderMaxLen;

  let carry = '';
  let decoder = null; // StringDecoder нужен, когда чанки — байты (UTF-8 на границе)
  let finished = false;
  let repairs = 0;

  function decoderInstance() {
    if (decoder === null) decoder = new StringDecoder('utf8');
    return decoder;
  }

  function replaceToken(match) {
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
      if (hit === undefined) return null; // не наш токен — оставляем как есть
      placeholder = hit.placeholder;
      original = hit.original;
    }
    if (raw !== placeholder) repairs += 1;
    return escapeJson ? jsonEscape(original) : original;
  }

  /** Заменяет все законченные токены в готовом куске текста. */
  function restoreComplete(text) {
    if (!text) return '';
    let out = '';
    let last = 0;
    let match;
    TOKEN_RE.lastIndex = 0;
    while ((match = TOKEN_RE.exec(text)) !== null) {
      const replacement = replaceToken(match);
      if (replacement === null) continue;
      out += text.slice(last, match.index) + replacement;
      last = match.index + match[0].length;
    }
    if (last === 0) return text;
    return out + text.slice(last);
  }

  /** Отдаёт префикс буфера, оставляя в carry только потенциально недописанный хвост. */
  function drainCarry() {
    const text = carry;
    if (text.length <= HOLD_BACK) return '';
    let boundary = text.length - HOLD_BACK;
    // Токен не может начинаться раньше чем за TOKEN_MAX символов до boundary.
    const windowStart = Math.max(0, boundary - TOKEN_MAX - 2);
    const bracket = text.lastIndexOf('[', boundary - 1);
    let cut = boundary;
    if (bracket >= windowStart) cut = bracket;
    // Не разрываем суррогатную пару.
    const code = cut > 0 ? text.charCodeAt(cut - 1) : 0;
    if (code >= 0xd800 && code <= 0xdbff) cut -= 1;
    if (cut <= 0) return '';
    const head = text.slice(0, cut);
    carry = text.slice(cut);
    return restoreComplete(head);
  }

  function push(chunk) {
    if (finished) throw new Error('createTextStreamRestorer: push() after flush()');
    let text;
    if (typeof chunk === 'string') {
      text = chunk;
    } else if (chunk instanceof Uint8Array) {
      text = decoderInstance().write(Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength));
    } else if (chunk == null) {
      text = '';
    } else {
      text = String(chunk);
    }
    if (!text) return '';
    carry += text;
    return drainCarry();
  }

  function flush() {
    if (finished) return '';
    finished = true;
    let text = carry;
    carry = '';
    if (decoder !== null) {
      text += decoder.end();
      decoder = null;
    }
    return restoreComplete(text);
  }

  return {
    push,
    flush,
    get repairs() {
      return repairs;
    },
  };
}

export default createTextStreamRestorer;
