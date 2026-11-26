/**
 * dsh-ru-pii-guard — Host-часть DSH-плагина.
 *
 * Маскирует ПДн РФ и секреты в исходящих запросах к модели и восстанавливает
 * оригиналы в ответе: провайдер видит плейсхолдеры [[CATEGORY_hex]],
 * а агент, инструменты и журнал сессии работают с настоящими данными.
 *
 * Точка перехвата — undici.Dispatcher (см. src/dispatcher.mjs), поэтому плагин
 * не зависит от конкретного LLM-провайдера. Здесь: нормализация конфига, ключ,
 * аудит, установка/снятие диспетчера и опциональные инструменты статуса.
 *
 * Владелец: plugin-shell.
 */
import { createAudit } from './src/audit.mjs';
import { normalizeConfig, resolveAuditDir, resolveDataDir } from './src/config.mjs';
import { keyFingerprint, loadKeyInfo } from './src/keys.mjs';

/** Имя плагина в композиции cordis. */
export const name = 'ru-pii-guard';

/** Версия для инструмента статуса (держится в синхроне с package.json). */
export const version = '0.1.0';

/** Максимальная длина текста для pii_guard_preview. */
const PREVIEW_MAX_INPUT = 200_000;
const PREVIEW_DEFAULT_LIMIT = 4_000;
const PREVIEW_MAX_LIMIT = 20_000;

function messageOf(error) {
  if (error && typeof error === 'object' && typeof error.message === 'string') return error.message;
  return String(error);
}

/** Безопасная обёртка над ctx.logger: логирование не должно ронять плагин. */
function wrapLogger(base) {
  const make = (level) => (message, ...args) => {
    try {
      const fn = base?.[level];
      if (typeof fn === 'function') fn.call(base, message, ...args);
    } catch {
      // ignore
    }
  };
  return {
    info: make('info'),
    warn: make('warn'),
    error: make('error'),
    debug: make('debug'),
  };
}

/** ctx.get(name) может отсутствовать в тестовом/ограниченном контексте. */
function safeGet(ctx, service) {
  if (!ctx || typeof ctx.get !== 'function') return undefined;
  try {
    return ctx.get(service);
  } catch {
    return undefined;
  }
}

/**
 * Обёртка движка: кладёт в stats значение оригинала из map, чтобы аудит успел
 * посчитать HMAC-отпечаток (valueFp). Значение живёт только в памяти этого
 * запроса: src/audit.mjs отбрасывает его и пишет на диск лишь fingerprint.
 */
function withAuditValues(engine) {
  const enrich = (result) => {
    if (!result || !Array.isArray(result.stats) || !(result.map instanceof Map)) return result;
    const stats = result.stats.map((stat) => {
      if (!stat || typeof stat.placeholder !== 'string') return stat;
      const value = result.map.get(stat.placeholder);
      return typeof value === 'string' ? { ...stat, value } : stat;
    });
    return { ...result, stats };
  };
  return {
    ...engine,
    maskText(text) {
      return enrich(engine.maskText(text));
    },
    maskJsonBody(body) {
      return enrich(engine.maskJsonBody(body));
    },
    restoreText(...args) {
      return engine.restoreText(...args);
    },
    restoreJsonBody(...args) {
      return engine.restoreJsonBody(...args);
    },
  };
}

/** Снимает диспетчер и закрывает аудит; вызывается на dispose и при сбое старта. */
function dispose(state, logger) {
  try {
    const result = state.installed?.uninstall?.();
    if (result && typeof result.then === 'function') result.then(undefined, () => {});
  } catch (error) {
    logger.warn(`ru-pii-guard: cannot uninstall the dispatcher cleanly: ${messageOf(error)}`);
  }
  state.installed = null;
  const audit = state.audit;
  state.audit = null;
  if (!audit || typeof audit.close !== 'function') return undefined;
  try {
    // Возвращаем promise: cordis дождётся его при disposal, и очередь аудита
    // успеет дописаться до остановки процесса.
    const closed = audit.close();
    return closed && typeof closed.then === 'function' ? closed.catch(() => {}) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Устанавливает диспетчер и подключает аудит/инструменты.
 * Бросает только при фатальной ошибке — apply это ловит и логирует.
 */
async function start(ctx, config, logger, state) {
  const dataDir = resolveDataDir(config);
  const keyInfo = await loadKeyInfo(dataDir);
  logger.info(`ru-pii-guard: HMAC key loaded (source=${keyInfo.source}, fingerprint=${keyFingerprint(keyInfo.key)})`);

  if (config.audit.enabled) {
    state.audit = createAudit({
      dir: resolveAuditDir(config),
      subdir: null,
      retentionDays: config.audit.retentionDays,
      logger,
      key: keyInfo.key,
    });
  }

  // Лениво: ядро плагина (движок/диспетчер) импортируется только при включённом
  // плагине, поэтому host-модуль грузится даже пока ядро не готово.
  const engineModule = await import('./src/engine.mjs');
  if (typeof engineModule.createEngine !== 'function') {
    throw new Error('src/engine.mjs does not export createEngine');
  }
  const engine = withAuditValues(engineModule.createEngine({ key: keyInfo.key, config }));

  const dispatcherModule = await import('./src/dispatcher.mjs');
  if (typeof dispatcherModule.installDispatcher !== 'function') {
    throw new Error('src/dispatcher.mjs does not export installDispatcher');
  }
  const undici = await import('undici');

  const onAudit = (entry) => {
    if (!state.audit) return;
    try {
      const result = state.audit.record(entry);
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch (error) {
      logger.warn(`ru-pii-guard audit: cannot record an entry: ${messageOf(error)}`);
    }
  };

  const options = {
    onAudit,
    logger,
    failClosed: config.failClosed,
    mode: config.mode,
    excludeHosts: [...config.excludeHosts],
    restore: config.restore,
    promptHint: config.promptHint,
    config,
  };

  const installed = await dispatcherModule.installDispatcher({
    engine,
    options,
    setGlobalDispatcher: undici.setGlobalDispatcher,
    getGlobalDispatcher: undici.getGlobalDispatcher,
  });
  if (!installed || typeof installed.uninstall !== 'function') {
    throw new Error('installDispatcher did not return an uninstall() handle');
  }
  state.installed = installed;

  if (typeof ctx?.effect !== 'function') {
    throw new Error('ctx.effect is unavailable: cannot tie the dispatcher to the plugin lifetime');
  }
  // Корректное снятие при dispose/перезагрузке плагина.
  ctx.effect(() => () => dispose(state, logger));

  if (state.audit) {
    try {
      const cleanup = await state.audit.cleanup();
      if (cleanup.removed > 0) {
        logger.info(`ru-pii-guard audit: removed ${cleanup.removed} expired journal file(s)`);
      }
    } catch (error) {
      logger.warn(`ru-pii-guard audit: retention cleanup failed: ${messageOf(error)}`);
    }
  }

  registerTools(ctx, { engine, config, audit: state.audit, keyInfo, dataDir, logger });

  logger.info(`ru-pii-guard: masking enabled (mode=${config.mode}, failClosed=${config.failClosed}, restore=${config.restore})`);
}

/** Безопасная регистрация инструментов: только при доступном сервисе `tools`. */
function registerTools(ctx, deps) {
  const tools = safeGet(ctx, 'tools');
  if (!tools || typeof tools.register !== 'function') return;
  if (typeof ctx?.effect !== 'function') return;

  const register = (definition) => {
    try {
      ctx.effect(() => tools.register(definition));
    } catch (error) {
      deps.logger.warn(`ru-pii-guard: cannot register the ${definition?.name} tool: ${messageOf(error)}`);
    }
  };

  register({
    name: 'pii_guard_status',
    description:
      'Report the ru-pii-guard plugin state: mode, HMAC key fingerprint (not the key), which PII and secret categories are masked, audit counters and paths. Returns no originals.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: {
        type: 'object',
        properties: {
          version: { type: 'string' },
          mode: { type: 'string' },
          failClosed: { type: 'boolean' },
          restore: { type: 'boolean' },
          key: { type: 'object' },
          audit: { type: 'object' },
          categories: { type: 'object' },
        },
        additionalProperties: true,
      },
      render: (_args, value) => {
        const lines = [
          `ru-pii-guard ${value.version}: mode=${value.mode}, failClosed=${value.failClosed}, restore=${value.restore}`,
          `key: source=${value.key?.source ?? 'unknown'}, fingerprint=${value.key?.fingerprint ?? '-'}`,
        ];
        if (value.audit?.enabled) {
          lines.push(
            `audit: ${value.audit.stats?.total ?? 0} record(s) this process, retention ${value.audit.retentionDays} day(s)`,
            `audit dir: ${value.audit.dir}`,
          );
        } else {
          lines.push('audit: disabled');
        }
        lines.push(`masked categories: ${(value.enabledCategories ?? []).join(', ') || 'none'}`);
        return [{ type: 'text', text: lines.join('\n') }];
      },
    },
    execute: async () => buildStatus(deps),
  });

  register({
    name: 'pii_guard_preview',
    description:
      'Preview how ru-pii-guard would mask a text before it is sent to the model. Returns the masked text, the placeholders and per-category counters; the originals are never returned.',
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Text to mask with the current configuration.' },
        limit: {
          type: 'number',
          description: `Maximum number of masked characters to return (default ${PREVIEW_DEFAULT_LIMIT}, max ${PREVIEW_MAX_LIMIT}).`,
        },
      },
      required: ['text'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          masked: { type: 'string' },
          truncated: { type: 'boolean' },
          placeholders: { type: 'number' },
          hits: { type: 'array', items: { type: 'object' } },
        },
        additionalProperties: true,
      },
      render: (_args, value) => {
        const summary = [
          `Placeholders: ${value.placeholders}${value.truncated ? ' (masked text truncated)' : ''}`,
          ...(value.hits ?? []).map(
            (hit) => `  ${hit.category}: ${hit.placeholder ?? '-'} (${hit.occurrences}x, ${hit.rule ?? 'rule'})`,
          ),
        ];
        return [{ type: 'text', text: summary.join('\n') }];
      },
    },
    execute: async (args) => previewMask(deps, args),
  });
}

/** Данные инструмента статуса: только конфигурация и счётчики, без оригиналов. */
function buildStatus(deps) {
  const { config, audit, keyInfo, dataDir } = deps;
  const enabledCategories = Object.keys(config.categories).filter((category) => config.categories[category]);
  return {
    version,
    enabled: true,
    mode: config.mode,
    failClosed: config.failClosed,
    restore: config.restore,
    promptHint: config.promptHint,
    key: { source: keyInfo.source, fingerprint: keyFingerprint(keyInfo.key) },
    dataDir,
    audit: audit
      ? {
          enabled: true,
          dir: audit.dir,
          retentionDays: config.audit.retentionDays,
          stats: audit.stats(),
        }
      : { enabled: false },
    categories: { ...config.categories },
    enabledCategories,
    pii: { ...config.pii },
    secrets: { ...config.secrets },
    dictionaryTerms: config.dictionary.length,
    allowlist: {
      values: config.allowlist.values.length,
      patterns: config.allowlist.patterns.length,
    },
    excludeHosts: [...config.excludeHosts],
  };
}

/** Данные инструмента превью: замаскированный фрагмент + счётчики. */
async function previewMask(deps, args) {
  const text = typeof args?.text === 'string' ? args.text : '';
  if (!text.trim()) throw new Error('text is required');
  if (text.length > PREVIEW_MAX_INPUT) {
    throw new Error(`text is limited to ${PREVIEW_MAX_INPUT} characters`);
  }
  const requested = Number(args?.limit);
  const limit = Number.isFinite(requested)
    ? Math.min(PREVIEW_MAX_LIMIT, Math.max(100, Math.trunc(requested)))
    : PREVIEW_DEFAULT_LIMIT;

  const result = deps.engine.maskText(text);
  const rawHits = Array.isArray(result?.stats) ? result.stats : [];
  // Белый список полей: даже расширенный stats не должен вернуть оригинал.
  const hits = rawHits.map((hit) => ({
    category: typeof hit?.category === 'string' ? hit.category : 'UNKNOWN',
    placeholder: typeof hit?.placeholder === 'string' ? hit.placeholder : null,
    rule: typeof hit?.rule === 'string' ? hit.rule : null,
    occurrences: Number.isFinite(Number(hit?.occurrences)) ? Number(hit.occurrences) : 1,
  }));
  const full = typeof result?.masked === 'string' ? result.masked : '';
  const truncated = full.length > limit;
  return {
    masked: truncated ? full.slice(0, limit) : full,
    truncated,
    placeholders: hits.length,
    hits,
  };
}

/**
 * Точка входа cordis. Ошибки логируются и не пробрасываются: сбой плагина
 * не должен ронять хост.
 *
 * @param {any} ctx cordis-контекст плагина
 * @param {object} [rawConfig] config из cordis.patch.yml
 */
export async function apply(ctx, rawConfig = {}) {
  const logger = wrapLogger(ctx?.logger);
  const warnings = [];
  let config;
  try {
    config = normalizeConfig(rawConfig, { logger, warnings });
  } catch (error) {
    logger.error(`ru-pii-guard: invalid configuration: ${messageOf(error)}`);
    return;
  }

  if (config.enabled === false) {
    logger.info(`ru-pii-guard: disabled by configuration (mode=${config.mode})`);
    return;
  }

  /** @type {{ installed: any, audit: any }} */
  const state = { installed: null, audit: null };
  try {
    await start(ctx, config, logger, state);
  } catch (error) {
    logger.error(`ru-pii-guard: failed to start; model requests are NOT masked: ${messageOf(error)}`);
    dispose(state, logger);
  }
}
