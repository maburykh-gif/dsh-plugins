/**
 * Плейсхолдеры: детерминированная HMAC-функция значения.
 *
 * Формат: [[<CATEGORY>_<8..16 hex>]]  — ASCII, устойчив к JSON/SSE, стабилен для prompt-cache.
 * Обратный маппинг не хранится на диске: он строится из оригинала на каждый запрос.
 *
 * Владелец: Lead. Контракт для transport-dev: makePlaceholder/PLACEHOLDER_RE/placeholderMaxLen.
 */
import { createHmac } from 'node:crypto';

/** Категория + hex; hex от 8 до 16 символов (расширяется при коллизии). */
export const PLACEHOLDER_RE = /\[\[([A-Z]{2,10})_([0-9a-f]{8,16})\]\]/g;

/** Верхняя граница длины одного токена (для holdback-буфера стрима). */
export const placeholderMaxLen = '[[PRIVATEKEY_0123456789abcdef]]'.length; // 34

/** Детерминированный хеш значения в пределах категории. */
export function valueHash(key, category, value, hexLength = 8) {
  return createHmac('sha256', key)
    .update(category)
    .update('\u0000')
    .update(value, 'utf8')
    .digest('hex')
    .slice(0, hexLength);
}

export function makePlaceholder(key, category, value, hexLength = 8) {
  return `[[${category}_${valueHash(key, category, value, hexLength)}]]`;
}

/** Достаёт токены из текста: [{placeholder, category, hex, start, end}]. */
export function findPlaceholders(text) {
  const out = [];
  PLACEHOLDER_RE.lastIndex = 0;
  let m;
  while ((m = PLACEHOLDER_RE.exec(text)) !== null) {
    out.push({
      placeholder: m[0],
      category: m[1],
      hex: m[2],
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return out;
}

/** Строка → безопасная вставка внутрь JSON-строки (без внешних кавычек). */
export function jsonEscape(value) {
  return JSON.stringify(value).slice(1, -1);
}
