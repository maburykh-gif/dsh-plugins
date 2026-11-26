/**
 * HMAC-ключ плагина dsh-ru-pii-guard.
 *
 * Ключ — 32 случайных байта. Источники (по приоритету):
 *   1. переменная окружения PII_GUARD_KEY (hex или base64/base64url);
 *   2. файл <dir>/pii-guard.key (0600), создаётся crypto.randomBytes при отсутствии.
 *
 * Ключ никогда не логируется и не возвращается в виде строки: наружу уходит
 * только fingerprint (sha256 от домена + ключа), пригодный для диагностики.
 *
 * Владелец: plugin-shell.
 */
import { createHash, randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';

/** Длина ключа в байтах. */
export const KEY_BYTES = 32;
/** Имя файла ключа в каталоге данных плагина. */
export const KEY_FILENAME = 'pii-guard.key';
/** Переменная окружения, перекрывающая файл ключа. */
export const KEY_ENV = 'PII_GUARD_KEY';

/** Ошибка конфигурации ключа: сообщение безопасно показывать пользователю. */
export class PiiGuardKeyError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PiiGuardKeyError';
  }
}

/**
 * Разбирает hex/base64/base64url-представление 32-байтного ключа.
 * @param {unknown} value
 * @returns {Buffer|null} null, если значение не задаёт ровно 32 байта
 */
export function decodeKey(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return null;
  if (/^[0-9a-f]{64}$/i.test(text)) return Buffer.from(text, 'hex');

  const normalized = text.replace(/-/g, '+').replace(/_/g, '/');
  const unpadded = normalized.replace(/=+$/, '');
  try {
    const buffer = Buffer.from(normalized, 'base64');
    if (buffer.length !== KEY_BYTES) return null;
    // Buffer.from(..., 'base64') прощает мусор; сверяем обратное кодирование.
    if (buffer.toString('base64').replace(/=+$/, '') !== unpadded) return null;
    return buffer;
  } catch {
    return null;
  }
}

/**
 * Короткий отпечаток ключа для диагностики. Не является ключом и не позволяет
 * его восстановить, но связывает записи между перезапусками.
 * @param {Buffer} key
 * @returns {string} 12 hex-символов
 */
export function keyFingerprint(key) {
  if (!Buffer.isBuffer(key) || key.length === 0) return '';
  return createHash('sha256')
    .update('ru-pii-guard/fingerprint\u0000')
    .update(key)
    .digest('hex')
    .slice(0, 12);
}

async function chmodBestEffort(path, mode) {
  try {
    await fs.chmod(path, mode);
  } catch {
    // Windows: chmod частично no-op; плагин не должен падать из-за прав.
  }
}

async function writeKeyFile(filePath, key) {
  const temporary = `${filePath}.tmp-${process.pid}-${randomBytes(4).toString('hex')}`;
  await fs.writeFile(temporary, `${key.toString('hex')}\n`, { mode: 0o600, flag: 'wx' });
  await chmodBestEffort(temporary, 0o600);
  await fs.rename(temporary, filePath);
  await chmodBestEffort(filePath, 0o600);
}

/**
 * Возвращает ключ и его происхождение (для инструмента статуса).
 *
 * @param {string} dir каталог данных плагина
 * @param {{ env?: Record<string, string|undefined>, envName?: string, filename?: string }} [options]
 * @returns {Promise<{ key: Buffer, source: 'env'|'file', path: string|null, created: boolean }>}
 */
export async function loadKeyInfo(dir, options = {}) {
  const env = options.env ?? process.env;
  const envName = options.envName ?? KEY_ENV;
  const filename = options.filename ?? KEY_FILENAME;

  const fromEnv = env?.[envName];
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') {
    const key = decodeKey(fromEnv);
    if (!key) {
      // Значение в env не повторяем: это секрет.
      throw new PiiGuardKeyError(
        `${envName} is set but is not a 32-byte key in hex or base64 (expected 64 hex characters or 44 base64 characters)`,
      );
    }
    return { key, source: 'env', path: null, created: false };
  }

  if (typeof dir !== 'string' || dir.trim() === '') {
    throw new PiiGuardKeyError('a data directory is required to store the HMAC key');
  }
  const filePath = join(dir, filename);
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });

  let existing;
  try {
    existing = await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      throw new PiiGuardKeyError(`cannot read the HMAC key file ${filePath}: ${error?.message ?? error}`);
    }
  }

  if (existing !== undefined) {
    const key = decodeKey(existing);
    if (!key) {
      throw new PiiGuardKeyError(
        `the HMAC key file ${filePath} does not contain a 32-byte hex key; delete it to generate a new key (old placeholders will stop being restorable)`,
      );
    }
    await chmodBestEffort(filePath, 0o600);
    return { key, source: 'file', path: filePath, created: false };
  }

  const key = randomBytes(KEY_BYTES);
  await writeKeyFile(filePath, key);
  return { key, source: 'file', path: filePath, created: true };
}

/**
 * Возвращает 32-байтный HMAC-ключ, создавая файл при необходимости.
 * @param {string} dir каталог данных плагина
 * @param {{ env?: Record<string, string|undefined>, envName?: string, filename?: string }} [options]
 * @returns {Promise<Buffer>}
 */
export async function loadOrCreateKey(dir, options = {}) {
  const { key } = await loadKeyInfo(dir, options);
  return key;
}

/**
 * Генерирует новый ключ и атомарно заменяет файл ключа.
 * При заданном PII_GUARD_KEY файл не используется — менять нужно переменную окружения.
 *
 * @param {string} dir каталог данных плагина
 * @param {{ env?: Record<string, string|undefined>, envName?: string, filename?: string, key?: Buffer }} [options]
 * @returns {Promise<Buffer>} новый ключ
 */
export async function rotateKey(dir, options = {}) {
  const env = options.env ?? process.env;
  const envName = options.envName ?? KEY_ENV;
  const filename = options.filename ?? KEY_FILENAME;

  const fromEnv = env?.[envName];
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') {
    throw new PiiGuardKeyError(
      `${envName} overrides the key file; change the environment variable to rotate the key`,
    );
  }
  if (typeof dir !== 'string' || dir.trim() === '') {
    throw new PiiGuardKeyError('a data directory is required to store the HMAC key');
  }

  const key = options.key ?? randomBytes(KEY_BYTES);
  if (!Buffer.isBuffer(key) || key.length !== KEY_BYTES) {
    throw new PiiGuardKeyError(`the new key must be a Buffer of ${KEY_BYTES} bytes`);
  }
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  await writeKeyFile(join(dir, filename), key);
  return key;
}
