/**
 * Конфиг плагина dsh-ru-pii-guard: дефолты и нормализация.
 *
 * Владелец: plugin-shell. Контракт для остальных модулей:
 *   normalizeConfig(rawInput, { logger?, warnings? }) -> plain object
 *   defaults -> замороженный объект дефолтов (см. DESIGN.md)
 *   resolveDataDir(config, env?) -> абсолютный путь к каталогу данных плагина
 *   resolveAuditDir(config, env?) -> абсолютный путь к каталогу аудита
 *
 * Нормализация никогда не бросает: непонятное значение заменяется дефолтом,
 * а причина уходит в warnings (и в logger.warn, если logger передан).
 * Это требование к плагину: битый конфиг не должен ронять хост.
 */
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { CATEGORIES, PII_TOGGLES, SECRET_TOGGLES } from './core/types.mjs';

/** Допустимые режимы работы. `off` — то же, что enabled:false. */
export const MODES = Object.freeze(['enforce', 'audit', 'off']);

const TRUE_WORDS = new Set(['true', '1', 'yes', 'on', 'y']);
const FALSE_WORDS = new Set(['false', '0', 'no', 'off', 'n']);

/** Известные ключи верхнего уровня: всё остальное — предупреждение, не ошибка. */
const TOP_LEVEL_KEYS = new Set([
  'enabled',
  'mode',
  'failClosed',
  'categories',
  'pii',
  'secrets',
  'allowlist',
  'dictionary',
  'minSecretLength',
  'promptHint',
  'restore',
  'audit',
  'excludeHosts',
  'dir',
]);

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const key of Object.keys(value)) deepFreeze(value[key]);
    Object.freeze(value);
  }
  return value;
}

function buildCategoryToggles() {
  /** @type {Record<string, boolean>} */
  const toggles = {};
  for (const category of Object.keys(CATEGORIES)) toggles[category] = true;
  return toggles;
}

/** Дефолты из DESIGN.md. Значения заморожены: normalizeConfig их копирует. */
export const defaults = deepFreeze({
  enabled: true,
  mode: 'enforce',
  failClosed: true,
  categories: buildCategoryToggles(),
  pii: {
    snils: true,
    inn: true,
    ogrn: true,
    ogrnip: true,
    kpp: true,
    bik: true,
    account: true,
    passport: true,
    oms: true,
    phone: true,
    email: true,
    card: true,
    birthdate: true,
    address: true,
    fio: true,
  },
  secrets: {
    apiKeys: true,
    tokens: true,
    passwords: true,
    privateKeys: true,
    cookies: false,
    // SECRET (generic `api_key=`/`secret=`/`token=`) из core/types.mjs SECRET_TOGGLES.
    secrets: true,
  },
  allowlist: { values: [], patterns: [] },
  dictionary: [],
  minSecretLength: 8,
  promptHint: true,
  restore: true,
  audit: { enabled: true, retentionDays: 90, dir: '' },
  excludeHosts: [],
  dir: '',
});

/** @param {unknown} value */
export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Короткое безопасное описание значения для предупреждений (без секретов конфига). */
function describe(value) {
  let text;
  if (typeof value === 'string') text = JSON.stringify(value);
  else if (typeof value === 'number' || typeof value === 'boolean' || value === null) text = String(value);
  else text = Array.isArray(value) ? 'an array' : typeof value;
  if (typeof text === 'string' && text.length > 80) text = `${text.slice(0, 77)}...`;
  return text;
}

function makeNotifier(warnings, logger) {
  return (message) => {
    warnings.push(message);
    try {
      logger?.warn?.(message);
    } catch {
      // логирование не должно ломать нормализацию
    }
  };
}

function toBoolean(value, fallback, label, note) {
  if (typeof value === 'boolean') return value;
  if (value === 1) return true;
  if (value === 0) return false;
  if (typeof value === 'string') {
    const word = value.trim().toLowerCase();
    if (TRUE_WORDS.has(word)) return true;
    if (FALSE_WORDS.has(word)) return false;
  }
  if (value !== undefined && value !== null) {
    note(`config.${label}: expected a boolean, got ${describe(value)}; using ${String(fallback)}`);
  }
  return fallback;
}

function toInteger(value, fallback, { min, max, label }, note) {
  if (value === undefined || value === null) return fallback;
  const number = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== ''
      ? Number(value)
      : Number.NaN;
  if (!Number.isFinite(number) || !Number.isInteger(number)) {
    note(`config.${label}: expected an integer, got ${describe(value)}; using ${fallback}`);
    return fallback;
  }
  if (number < min || number > max) {
    const clamped = Math.min(max, Math.max(min, number));
    note(`config.${label}: ${number} is outside [${min}, ${max}]; using ${clamped}`);
    return clamped;
  }
  return number;
}

function toStringList(value, label, note) {
  if (value === undefined || value === null) return [];
  let items;
  if (typeof value === 'string') {
    note(`config.${label}: expected an array of strings, got a string; wrapping it into an array`);
    items = [value];
  } else if (Array.isArray(value)) {
    items = value;
  } else {
    note(`config.${label}: expected an array of strings, got ${describe(value)}; ignoring it`);
    return [];
  }
  const out = [];
  for (const item of items) {
    if (typeof item !== 'string') {
      note(`config.${label}: ignoring a non-string entry (${describe(item)})`);
      continue;
    }
    const text = item.trim();
    if (text) out.push(text);
  }
  return out;
}

function normalizeMode(value, note) {
  if (value === undefined || value === null) return defaults.mode;
  if (typeof value !== 'string') {
    note(`config.mode: expected one of ${MODES.join(', ')}; got ${describe(value)}; using "${defaults.mode}"`);
    return defaults.mode;
  }
  const mode = value.trim().toLowerCase();
  if (MODES.includes(mode)) return mode;
  if (mode === 'disabled' || mode === 'none' || mode === 'false') return 'off';
  note(`config.mode: unknown value ${describe(value)}; expected one of ${MODES.join(', ')}; using "${defaults.mode}"`);
  return defaults.mode;
}

/**
 * Хост для excludeHosts: без схемы, пути и кредов, но с явным портом —
 * ровно в той же форме, в какой его сравнивает transport-слой (URL.host).
 * Возвращает `''`, если значение не похоже на хост.
 */
export function normalizeHost(value) {
  if (typeof value !== 'string') return '';
  let text = value.trim().toLowerCase();
  if (!text) return '';
  if (text.includes('://')) {
    try {
      text = new URL(text).host;
    } catch {
      return '';
    }
  } else {
    const slash = text.indexOf('/');
    if (slash >= 0) text = text.slice(0, slash);
  }
  const at = text.lastIndexOf('@');
  if (at >= 0) text = text.slice(at + 1);
  if (!text || /[\s\\]/.test(text)) return '';
  return text;
}

/** Строка вида `/pattern/flags` или обычный regex-исходник. */
function compilePattern(raw, note) {
  if (raw instanceof RegExp) return raw;
  if (typeof raw !== 'string' || !raw.trim()) {
    note(`config.allowlist.patterns: ignoring ${describe(raw)} (expected a non-empty regular expression string)`);
    return null;
  }
  const text = raw.trim();
  const slashForm = /^\/(.*)\/([a-z]*)$/s.exec(text);
  try {
    return slashForm ? new RegExp(slashForm[1], slashForm[2]) : new RegExp(text);
  } catch (error) {
    note(`config.allowlist.patterns: invalid regular expression ${JSON.stringify(text)} ignored (${error?.message ?? error})`);
    return null;
  }
}

function normalizeDictionary(value, note) {
  const items = toStringList(value, 'dictionary', note);
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

/**
 * Нормализует пользовательский конфиг: merge с дефолтами, приведение типов,
 * валидация. Не бросает.
 *
 * @param {unknown} input сырой config из cordis.patch.yml
 * @param {{ logger?: any, warnings?: string[] }} [options] sink для предупреждений
 * @returns {object} нормализованный конфиг (новый объект на каждый вызов)
 */
export function normalizeConfig(input, options = {}) {
  const warnings = Array.isArray(options.warnings) ? options.warnings : [];
  const note = makeNotifier(warnings, options.logger);

  let source = {};
  if (isPlainObject(input)) source = input;
  else if (input !== undefined && input !== null) {
    note(`config: expected a plain object, got ${describe(input)}; using defaults`);
  }

  for (const key of Object.keys(source)) {
    if (!TOP_LEVEL_KEYS.has(key)) note(`config: unknown option "${key}" ignored`);
  }

  const config = {
    enabled: toBoolean(source.enabled, defaults.enabled, 'enabled', note),
    mode: normalizeMode(source.mode, note),
    failClosed: toBoolean(source.failClosed, defaults.failClosed, 'failClosed', note),
    categories: { ...defaults.categories },
    pii: { ...defaults.pii },
    secrets: { ...defaults.secrets },
    allowlist: { values: [], patterns: [] },
    dictionary: normalizeDictionary(source.dictionary, note),
    minSecretLength: toInteger(source.minSecretLength, defaults.minSecretLength, {
      min: 4,
      max: 1024,
      label: 'minSecretLength',
    }, note),
    promptHint: toBoolean(source.promptHint, defaults.promptHint, 'promptHint', note),
    restore: toBoolean(source.restore, defaults.restore, 'restore', note),
    audit: {
      enabled: defaults.audit.enabled,
      retentionDays: defaults.audit.retentionDays,
      dir: '',
    },
    excludeHosts: [],
    dir: '',
  };

  // --- pii / secrets -------------------------------------------------------
  const piiSource = source.pii;
  if (piiSource !== undefined && !isPlainObject(piiSource)) {
    note(`config.pii: expected an object, got ${describe(piiSource)}; using defaults`);
  } else if (piiSource) {
    for (const key of Object.keys(piiSource)) {
      if (!(key in config.pii)) note(`config.pii: unknown option "${key}" ignored`);
    }
    for (const key of Object.keys(config.pii)) {
      config.pii[key] = toBoolean(piiSource[key], config.pii[key], `pii.${key}`, note);
    }
  }

  const secretsSource = source.secrets;
  if (secretsSource !== undefined && !isPlainObject(secretsSource)) {
    note(`config.secrets: expected an object, got ${describe(secretsSource)}; using defaults`);
  } else if (secretsSource) {
    for (const key of Object.keys(secretsSource)) {
      if (!(key in config.secrets)) note(`config.secrets: unknown option "${key}" ignored`);
    }
    for (const key of Object.keys(config.secrets)) {
      config.secrets[key] = toBoolean(secretsSource[key], config.secrets[key], `secrets.${key}`, note);
    }
  }

  // --- categories ----------------------------------------------------------
  const categoryOverrides = {};
  if (source.categories !== undefined && !isPlainObject(source.categories)) {
    note(`config.categories: expected an object, got ${describe(source.categories)}; using defaults`);
  } else if (source.categories) {
    for (const [rawKey, rawValue] of Object.entries(source.categories)) {
      const category = rawKey.trim().toUpperCase();
      if (!(category in config.categories)) {
        note(`config.categories: unknown category "${rawKey}" ignored`);
        continue;
      }
      categoryOverrides[category] = rawValue;
    }
  }

  // categories, pii и secrets — три представления одного переключателя.
  // Приводим их к согласованному состоянию, чтобы детекторы и движок
  // не расходились в трактовке конфига.
  for (const [category, toggle] of Object.entries(PII_TOGGLES)) {
    if (category in categoryOverrides) {
      config.pii[toggle] = toBoolean(categoryOverrides[category], config.pii[toggle], `categories.${category}`, note);
    }
    config.categories[category] = config.pii[toggle] !== false;
  }
  for (const [category, toggle] of Object.entries(SECRET_TOGGLES)) {
    if (category in categoryOverrides) {
      config.secrets[toggle] = toBoolean(categoryOverrides[category], config.secrets[toggle], `categories.${category}`, note);
    }
    config.categories[category] = config.secrets[toggle] !== false;
  }

  // --- allowlist -----------------------------------------------------------
  const allowSource = source.allowlist;
  if (allowSource !== undefined && !isPlainObject(allowSource)) {
    note(`config.allowlist: expected an object, got ${describe(allowSource)}; ignoring it`);
  } else if (allowSource) {
    for (const key of Object.keys(allowSource)) {
      if (key !== 'values' && key !== 'patterns') note(`config.allowlist: unknown option "${key}" ignored`);
    }
    config.allowlist.values = toStringList(allowSource.values, 'allowlist.values', note);
    const rawPatterns = allowSource.patterns;
    const patternList = Array.isArray(rawPatterns)
      ? rawPatterns
      : rawPatterns === undefined || rawPatterns === null
        ? []
        : (note(`config.allowlist.patterns: expected an array, got ${describe(rawPatterns)}; ignoring it`), []);
    for (const raw of patternList) {
      const compiled = compilePattern(raw, note);
      if (compiled) config.allowlist.patterns.push(compiled);
    }
  }

  // --- excludeHosts --------------------------------------------------------
  for (const raw of toStringList(source.excludeHosts, 'excludeHosts', note)) {
    const host = normalizeHost(raw);
    if (!host) {
      note(`config.excludeHosts: ignoring ${JSON.stringify(raw)} (not a host name)`);
      continue;
    }
    if (!config.excludeHosts.includes(host)) config.excludeHosts.push(host);
  }

  // --- audit ---------------------------------------------------------------
  const auditSource = source.audit;
  if (auditSource !== undefined && !isPlainObject(auditSource)) {
    note(`config.audit: expected an object, got ${describe(auditSource)}; using defaults`);
  } else if (auditSource) {
    for (const key of Object.keys(auditSource)) {
      if (!['enabled', 'retentionDays', 'dir'].includes(key)) note(`config.audit: unknown option "${key}" ignored`);
    }
    config.audit.enabled = toBoolean(auditSource.enabled, config.audit.enabled, 'audit.enabled', note);
    config.audit.retentionDays = toInteger(auditSource.retentionDays, config.audit.retentionDays, {
      min: 0,
      max: 3650,
      label: 'audit.retentionDays',
    }, note);
    if (auditSource.dir !== undefined) {
      if (typeof auditSource.dir === 'string') config.audit.dir = auditSource.dir.trim();
      else note(`config.audit.dir: expected a string, got ${describe(auditSource.dir)}; using ""`);
    }
  }

  // --- dir -----------------------------------------------------------------
  if (source.dir !== undefined) {
    if (typeof source.dir === 'string') config.dir = source.dir.trim();
    else note(`config.dir: expected a string, got ${describe(source.dir)}; using ""`);
  }

  // mode:'off' — это и есть выключение; держим оба поля согласованными.
  if (config.mode === 'off') config.enabled = false;
  if (config.enabled === false && config.mode !== 'off') config.mode = 'off';

  return config;
}

function expandHomePath(input) {
  if (input === '~') return homedir();
  if (input.startsWith('~/') || input.startsWith('~\\')) return join(homedir(), input.slice(2));
  return input;
}

/**
 * Домашний каталог DSH: явный configured, иначе непустой $DSH_HOME, иначе ~/.dsh.
 * @param {string|undefined} configured
 * @param {Record<string, string|undefined>} [env]
 */
export function resolveDshHome(configured, env = process.env) {
  const fromEnv = env?.DSH_HOME;
  const candidate = configured
    || (typeof fromEnv === 'string' && fromEnv.trim() !== '' ? fromEnv.trim() : join(homedir(), '.dsh'));
  return resolve(expandHomePath(candidate));
}

/**
 * Каталог данных плагина: config.dir, иначе <DSH_HOME>/pii-guard.
 * @param {object} config нормализованный конфиг
 * @param {Record<string, string|undefined>} [env]
 */
export function resolveDataDir(config, env = process.env) {
  const configured = typeof config?.dir === 'string' && config.dir.trim() !== '' ? config.dir.trim() : '';
  if (configured) return resolve(expandHomePath(configured));
  return join(resolveDshHome(undefined, env), 'pii-guard');
}

/**
 * Каталог аудита: config.audit.dir, иначе <dataDir>/audit.
 * @param {object} config
 * @param {Record<string, string|undefined>} [env]
 */
export function resolveAuditDir(config, env = process.env) {
  const configured = typeof config?.audit?.dir === 'string' && config.audit.dir.trim() !== ''
    ? config.audit.dir.trim()
    : '';
  if (configured) return resolve(expandHomePath(configured));
  return join(resolveDataDir(config, env), 'audit');
}
