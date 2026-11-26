/**
 * Аудит плагина dsh-ru-pii-guard: JSONL по дням, НИКОГДА не содержащий оригиналов.
 *
 * Файлы: <dir>/audit/YYYY-MM-DD.jsonl (или <dir>/YYYY-MM-DD.jsonl при subdir:null).
 * Поля записи: ts, direction, host, model, category, placeholder, rule, valueFp, occurrences.
 *
 * Гарантии:
 *  - поля не из белого списка отбрасываются, поэтому даже если transport-слой
 *    передаст сюда `value`/`original`, они не попадут на диск;
 *  - valueFp — HMAC-SHA256 от значения (ключ плагина), необратимый без ключа;
 *  - запись сериализуется внутри процесса (очередь append), чтобы строки не бились;
 *  - файлы создаются с правами 0600, каталог — 0700 (best-effort, Windows).
 *
 * Владелец: plugin-shell.
 */
import { createHmac } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';

/** Формат плейсхолдера из src/core/placeholder.mjs. */
const PLACEHOLDER_RE = /^\[\[([A-Z]{2,10})_([0-9a-f]{8,16})\]\]$/;
const CATEGORY_RE = /^[A-Z]{2,10}$/;
const FINGERPRINT_RE = /^[0-9a-f]{8,64}$/;
const DAY_FILE_RE = /^(\d{4}-\d{2}-\d{2})\.jsonl$/;
const CONTROL_RE = /[\u0000-\u001f\u007f\u2028\u2029]+/g;
const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC-дата в формате YYYY-MM-DD — имя файла аудита. */
export function dayStamp(date = new Date()) {
  const value = date instanceof Date ? date : new Date(date);
  const safe = Number.isNaN(value.getTime()) ? new Date() : value;
  const year = safe.getUTCFullYear();
  const month = String(safe.getUTCMonth() + 1).padStart(2, '0');
  const day = String(safe.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function sanitizeText(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_RE, ' ').trim().slice(0, maxLength);
}

/** Хост без схемы/пути/кредов: в аудите не должно быть URL с паролем. */
function sanitizeHost(value) {
  if (typeof value !== 'string') return null;
  let text = value.trim();
  if (!text) return null;
  if (text.includes('://')) {
    try {
      // `.host` сохраняет явный порт и отбрасывает userinfo/путь — как в transport-слое.
      text = new URL(text).host;
    } catch {
      return null;
    }
  } else {
    const slash = text.indexOf('/');
    if (slash >= 0) text = text.slice(0, slash);
  }
  const at = text.lastIndexOf('@');
  if (at >= 0) text = text.slice(at + 1);
  text = sanitizeText(text, 255).toLowerCase();
  if (!text || /[\s\\]/.test(text)) return null;
  return text;
}

function toIsoString(value, fallback) {
  const date = value === undefined || value === null ? fallback : new Date(value);
  if (Number.isNaN(date.getTime())) return fallback.toISOString();
  return date.toISOString();
}

/**
 * Приводит произвольный entry к безопасной записи журнала.
 * @returns {null | { ts: string, direction: string, host: string|null, model: string|null, category: string, placeholder: string|null, rule: string|null, valueFp: string|null, occurrences: number }}
 */
function sanitizeEntry(entry, { key, now }) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;

  const placeholderRaw = sanitizeText(entry.placeholder, 40);
  const placeholderMatch = PLACEHOLDER_RE.exec(placeholderRaw);
  const placeholder = placeholderMatch ? placeholderRaw : null;

  let category = sanitizeText(entry.category, 10).toUpperCase();
  if (!CATEGORY_RE.test(category)) category = '';
  if (!category && placeholderMatch) category = placeholderMatch[1];
  if (!category) category = 'UNKNOWN';

  const rawDirection = sanitizeText(entry.direction, 16).toLowerCase();
  const direction = rawDirection === 'request' || rawDirection === 'response' ? rawDirection : 'unknown';

  let valueFp = null;
  const givenFp = sanitizeText(entry.valueFp, 64).toLowerCase();
  if (FINGERPRINT_RE.test(givenFp)) {
    valueFp = givenFp;
  } else if (key && typeof entry.value === 'string' && entry.value.length > 0) {
    valueFp = createHmac('sha256', key)
      .update('ru-pii-guard/audit\u0000')
      .update(category)
      .update('\u0000')
      .update(entry.value, 'utf8')
      .digest('hex')
      .slice(0, 16);
  }

  const rawOccurrences = Number(entry.occurrences);
  const occurrences = Number.isFinite(rawOccurrences) && rawOccurrences >= 1
    ? Math.min(1_000_000, Math.trunc(rawOccurrences))
    : 1;

  return {
    ts: toIsoString(entry.ts, now),
    direction,
    host: sanitizeHost(entry.host),
    model: sanitizeText(entry.model, 128) || null,
    category,
    placeholder,
    rule: sanitizeText(entry.rule, 64) || null,
    valueFp,
    occurrences,
  };
}

/**
 * Создаёт журнал аудита.
 *
 * @param {{
 *   dir: string,
 *   subdir?: string|null,
 *   retentionDays?: number,
 *   logger?: any,
 *   key?: Buffer|null,
 *   now?: () => Date,
 * }} options dir — корень данных плагина; subdir='audit' по умолчанию.
 * @returns {{
 *   record(entry: object): Promise<object|object[]|null>,
 *   stats(): object,
 *   cleanup(): Promise<{removed: number, dir: string}>,
 *   flush(): Promise<void>,
 *   dir: string,
 * }}
 */
export function createAudit(options = {}) {
  const baseDir = typeof options.dir === 'string' && options.dir.trim() !== '' ? options.dir : '';
  if (!baseDir) throw new Error('createAudit: dir is required');
  const subdir = options.subdir === undefined ? 'audit' : options.subdir;
  const auditDir = subdir ? join(baseDir, subdir) : baseDir;
  const retentionDays = typeof options.retentionDays === 'number' && Number.isFinite(options.retentionDays)
    ? Math.max(0, Math.trunc(options.retentionDays))
    : 0;
  const logger = options.logger ?? null;
  const key = Buffer.isBuffer(options.key) && options.key.length > 0 ? options.key : null;
  const now = typeof options.now === 'function' ? options.now : () => new Date();

  /** @type {Set<string>} файлы, которым уже выставили 0600 */
  const chmodded = new Set();
  let dirReady = null;
  let warned = false;
  let chain = Promise.resolve();
  let closed = false;

  const counters = {
    total: 0,
    byCategory: /** @type {Record<string, number>} */ ({}),
    byDirection: /** @type {Record<string, number>} */ ({}),
    lastTs: /** @type {string|null} */ (null),
  };

  function warnOnce(error) {
    if (warned) return;
    warned = true;
    try {
      logger?.warn?.(`ru-pii-guard audit: cannot write the audit journal: ${error?.message ?? error}`);
    } catch {
      // лог не должен ломать запись
    }
  }

  async function ensureDir() {
    if (!dirReady) dirReady = fs.mkdir(auditDir, { recursive: true, mode: 0o700 });
    await dirReady;
  }

  async function appendLine(record) {
    await ensureDir();
    const file = join(auditDir, `${dayStamp(new Date(record.ts))}.jsonl`);
    const line = `${JSON.stringify(record)}\n`;
    const handle = await fs.open(file, 'a', 0o600);
    try {
      await handle.writeFile(line, 'utf8');
    } finally {
      try {
        await handle.close();
      } catch {
        // ignore
      }
    }
    if (!chmodded.has(file)) {
      chmodded.add(file);
      try {
        await fs.chmod(file, 0o600);
      } catch {
        // Windows: частичный chmod, не критично
      }
    }
  }

  function count(record) {
    counters.total += 1;
    counters.byCategory[record.category] = (counters.byCategory[record.category] ?? 0) + 1;
    counters.byDirection[record.direction] = (counters.byDirection[record.direction] ?? 0) + 1;
    counters.lastTs = record.ts;
  }

  function recordOne(entry) {
    if (closed) return Promise.resolve(null);
    const record = sanitizeEntry(entry, { key, now: now() });
    if (!record) return Promise.resolve(null);
    count(record);
    const task = chain.then(() => appendLine(record));
    chain = task.catch(() => {});
    return task.then(() => record).catch((error) => {
      warnOnce(error);
      return record;
    });
  }

  /**
   * Общий конверт transport-слоя: { direction, host, model, stats: [...] }.
   * Разворачиваем его в запись на каждый hit. `value` в hit используем только
   * для HMAC-отпечатка и на диск не пишем.
   */
  function recordEnvelope(entry) {
    const list = Array.isArray(entry.stats) ? entry.stats : entry.hits;
    const { stats, hits, ...envelope } = entry;
    if (list.length === 0) {
      // Сбой маскирования transport помечает error:true — фиксируем факт.
      if (entry.error) return recordOne({ ...envelope, category: 'UNKNOWN', rule: 'mask-error' });
      return Promise.resolve([]);
    }
    return Promise.all(list.map((hit) => recordOne({ ...envelope, ...hit })));
  }

  return {
    dir: auditDir,

    /**
     * Пишет запись. Если entry — конверт с массивом stats/hits, пишется по записи
     * на каждый hit (direction/host/model берутся из общего конверта).
     */
    record(entry) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return Promise.resolve(null);
      if (Array.isArray(entry.stats) || Array.isArray(entry.hits)) return recordEnvelope(entry);
      return recordOne(entry);
    },

    /** Счётчики за время жизни процесса (синхронно, без обращения к диску). */
    stats() {
      return {
        total: counters.total,
        byCategory: { ...counters.byCategory },
        byDirection: { ...counters.byDirection },
        lastTs: counters.lastTs,
        retentionDays,
        dir: auditDir,
      };
    },

    /** Дожидается записи всех поставленных в очередь строк. */
    async flush() {
      await chain;
    },

    /**
     * Удаляет файлы старше retentionDays (0 — хранить бессрочно).
     * @returns {Promise<{removed: number, dir: string}>}
     */
    async cleanup() {
      if (retentionDays <= 0) return { removed: 0, dir: auditDir };
      const cutoff = dayStamp(new Date(now().getTime() - retentionDays * DAY_MS));
      let names;
      try {
        names = await fs.readdir(auditDir);
      } catch {
        return { removed: 0, dir: auditDir };
      }
      let removed = 0;
      for (const name of names) {
        const match = DAY_FILE_RE.exec(name);
        if (!match || match[1] >= cutoff) continue;
        try {
          await fs.unlink(join(auditDir, name));
          removed += 1;
        } catch {
          // занятый/недоступный файл пропускаем: аудит не критичнее хоста
        }
      }
      return { removed, dir: auditDir };
    },

    /** Закрывает журнал: новые record() игнорируются, очередь дописывается. */
    async close() {
      closed = true;
      await chain;
    },
  };
}
