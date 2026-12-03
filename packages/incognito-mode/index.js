/**
 * Host half of the incognito-mode bundle.
 *
 * While the toggle is on, a conversation's durable session log stays in process
 * memory: `ctx.sessionPersistence` is the single chokepoint through which the
 * agent loop acquires write handles, and that service resolves the backend
 * lazily on every call. This plugin therefore decorates the *live backend
 * instance* (own-property override over its prototype methods) instead of
 * replacing the service, which Cordis does not allow for existing consumers.
 *
 * The same rule applies to the workspace index, the second durable place a
 * conversation id reaches: the API gateway attaches every new session to its
 * workspace, which writes the id into `<DSH_HOME>/storages/workspace.json`.
 * `attachSession` is left untouched — its header/cwd validation must keep
 * running — and only the durable projection is filtered, so the session stays
 * visible in the sidebar (the entity keeps the id in its in-memory record)
 * while the file never learns about it.
 *
 * Design consequences, all intentional:
 * - Sessions created while the toggle is on never reach disk: the backend's own
 *   write tracker never sees them, so its `session/event` routing ignores them.
 * - Handles that already exist keep working untouched; flipping the toggle
 *   never restarts a fiber and never breaks a running conversation.
 * - In-memory logs and the set of hidden session ids live on a process-wide
 *   registry, so a plugin reload (profile recomposition) neither loses the
 *   conversation nor forgets which ids must stay out of the workspace index.
 *   They are dropped on the toggle going off or on process exit.
 *
 * @module dsh-incognito-mode
 */

import z from '@deepseek-ai/schemastery';

/** Cordis exposes the raw service behind every traceable proxy under this symbol. */
const CORDIS_ORIGINAL = Symbol.for('cordis.original');

/** Marker preventing a second decoration of the same backend instance. */
const PATCHED = Symbol.for('dsh-incognito-mode/patched');

/** Marker preventing a second decoration of the same workspace registry. */
const WORKSPACE_PATCHED = Symbol.for('dsh-incognito-mode/workspace-patched');

/** Marker preventing a second decoration of the same registry host object. */
const WORKSPACE_HOST_PATCHED = Symbol.for('dsh-incognito-mode/workspace-host-patched');

/** Marker preventing a second decoration of one workspace entity. */
const WORKSPACE_ENTITY_PATCHED = Symbol.for('dsh-incognito-mode/workspace-entity-patched');

/** Marks a workspace change this plugin re-published with the hidden ids restored. */
const SYNTHETIC_CHANGE = Symbol.for('dsh-incognito-mode/synthetic-change');

/** Process-wide state slot, deliberately outside the module instance. */
const SHARED_STATE = Symbol.for('dsh-incognito-mode/state');

/** Host plugin config; `enabled` is volatile so the toggle applies without a reload. */
export const Config = z.object({
  enabled: z.boolean().default(false).volatile(),
});

/** This plugin decorates the persistence backend, so wait for it to be mounted. */
export const inject = ['sessionPersistence'];

/**
 * Read the process-wide bundle state, creating it once.
 *
 * The registry outlives one module instance on purpose: a profile recomposition
 * replaces the plugin, and a plain module-scope Map would take every in-memory
 * conversation with it. Nothing here is persisted — the data dies with the
 * process.
 *
 * @returns the shared state record.
 */
function sharedState() {
  const root = globalThis;
  let state = root[SHARED_STATE];
  if (state === undefined) {
    state = {
      /** In-memory session logs, keyed by session id. */
      records: new Map(),
      /** Session ids whose log lives only in memory for the current process. */
      incognitoIds: new Set(),
      /** Workspace id -> incognito session ids its entity accounts but its record must not. */
      workspaceHidden: new Map(),
    };
    Object.defineProperty(root, SHARED_STATE, {
      value: state,
      configurable: true,
      enumerable: false,
      writable: false,
    });
  }
  return state;
}

/**
 * Deep-freeze one stored event so readers may share it safely.
 * @param value - event value decoded from the live session.
 * @returns the same value, frozen in place when it is an object.
 */
function freezeDeep(value) {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const key of Object.keys(value)) freezeDeep(value[key]);
  return Object.freeze(value);
}

/**
 * Read the toggle state without trusting the config object's shape.
 * @param config - validated plugin config.
 * @returns whether incognito currently applies.
 */
function enabledNow(config) {
  try {
    return config?.enabled?.get?.() === true;
  } catch {
    return false;
  }
}

/**
 * Read a service and the raw object behind its traceable proxy.
 * @param ctx - plugin context.
 * @param name - service name.
 * @returns the raw service, or undefined when it is absent.
 */
function rawService(ctx, name) {
  let service;
  try {
    service = ctx.get(name);
  } catch {
    return undefined;
  }
  if (service === undefined || service === null) return undefined;
  try {
    return service[CORDIS_ORIGINAL] ?? service;
  } catch {
    return service;
  }
}

/**
 * Read the raw backend instance behind the persistence service.
 * @param ctx - plugin context.
 * @returns the backend object, or undefined when it cannot be reached.
 */
function resolveBackend(ctx) {
  const backend = rawService(ctx, 'sessionPersistence');
  if (backend === undefined || typeof backend.create !== 'function') return undefined;
  return backend;
}

/**
 * Build the in-memory handle over one stored record.
 * @param record - in-memory log record.
 * @param access - handle authority.
 * @returns a session handle shaped like the backend's own.
 */
function handleFor(record, access) {
  return {
    id: record.header.id,
    header: record.header,
    inheritedEventCount: record.inheritedEventCount,
    access,
    async read(offset = 0, length) {
      const start = Number.isInteger(offset) && offset > 0 ? offset : 0;
      const end = Number.isInteger(length) ? start + length : record.events.length;
      return { eventState: 'shared-frozen', events: record.events.slice(start, end) };
    },
    async append(events) {
      if (access !== 'write') {
        const error = new Error(`session ${String(record.header.id)} was opened read-only`);
        error.name = 'SessionReadOnlyError';
        throw error;
      }
      for (const event of events ?? []) {
        if (typeof event?.seq === 'number' && event.seq < record.events.length) continue;
        record.events.push(freezeDeep(event));
      }
      record.generation += 1;
    },
    async flush() {},
    async close() {},
    async [Symbol.asyncDispose]() {},
  };
}

/**
 * Install the in-memory branch over a live persistence backend.
 * @param ctx - plugin context.
 * @param config - validated plugin config.
 * @param state - process-wide bundle state.
 * @returns a disposer restoring the original backend methods.
 */
function install(ctx, config, state) {
  const backend = resolveBackend(ctx);
  if (backend === undefined || backend[PATCHED] === true) return undefined;

  /** Whether sessions created right now should stay in memory. */
  const isOn = () => enabledNow(config);

  const { records, incognitoIds } = state;

  /** Revision token that changes whenever a log grows. */
  const revisionOf = (record) => `incognito:${String(record.header.id)}:${record.generation}`;

  /** Project one in-memory log onto the backend's snapshot shape. */
  const snapshotOf = (record) => ({
    header: record.header,
    revision: revisionOf(record),
    eventCount: record.events.length,
    sizeBytes: 0,
  });

  const original = {
    create: backend.create.bind(backend),
    open: backend.open.bind(backend),
    stat: backend.stat.bind(backend),
    list: backend.list.bind(backend),
  };

  backend.create = async (header, options) => {
    if (!isOn()) return original.create(header, options);
    const record = {
      header,
      events: [],
      generation: 1,
      inheritedEventCount: Number.isInteger(options?.inheritedEventCount) ? options.inheritedEventCount : 0,
    };
    records.set(String(header.id), record);
    incognitoIds.add(String(header.id));
    ctx.logger?.info?.('incognito: session %s stays in memory', String(header.id));
    return handleFor(record, 'write');
  };

  backend.open = async (id, access, options) => {
    const record = records.get(String(id));
    if (record !== undefined) return handleFor(record, access);
    return original.open(id, access, options);
  };

  backend.stat = async (id, options) => {
    const record = records.get(String(id));
    if (record !== undefined) return snapshotOf(record);
    return original.stat(id, options);
  };

  backend.list = async (options) => {
    const stored = await original.list(options);
    if (records.size === 0) return stored;
    return [...stored, ...[...records.values()].map(snapshotOf)];
  };

  backend[PATCHED] = true;

  return {
    /**
     * Drop every in-memory log and remove their ids from the workspace index.
     * Called when the toggle goes off: after this point the sessions are gone
     * from the process and nothing was ever written to the session log.
     */
    async purge() {
      await detachFromWorkspaces(ctx, state);
      records.clear();
      incognitoIds.clear();
      state.workspaceHidden.clear();
    },
    /**
     * Restore the backend's methods. The shared records survive on purpose: a
     * profile recomposition reloads this module while the Host keeps running,
     * and dropping the logs there would kill open incognito conversations.
     */
    restore() {
      for (const [key, fn] of Object.entries(original)) {
        delete backend[key];
        if (typeof backend[key] !== 'function') backend[key] = fn;
      }
      delete backend[PATCHED];
    },
  };
}

/**
 * Stop durable projection checkpoints for incognito sessions.
 *
 * The projection cache is a second durable store under the DSH home. Its rows
 * hold derived state that includes the conversation title and the first
 * prompt's full text, so an incognito session must not leave them behind
 * either. Checkpoints are disposable derived data: skipping them costs a
 * replay from the in-memory log on a cold read, and nothing else.
 *
 * @param ctx - context that carries the projection cache service.
 * @param state - process-wide bundle state.
 * @returns a disposer restoring the original method, when the guard was installed.
 */
function guardProjectionCache(ctx, state) {
  const cache = rawService(ctx, 'sessionProjectionCache');
  if (cache === undefined || typeof cache.write !== 'function' || cache[PATCHED] === true) return undefined;
  const originalWrite = cache.write.bind(cache);
  cache.write = async (session) => {
    if (state.incognitoIds.has(String(session?.id))) return undefined;
    return originalWrite(session);
  };
  cache[PATCHED] = true;
  return () => {
    delete cache.write;
    if (typeof cache.write !== 'function') cache.write = originalWrite;
    delete cache[PATCHED];
  };
}

/**
 * Refuse attachment persistence while incognito is on.
 *
 * Attachment bytes are stored content-addressed under `<DSH_HOME>/attachments`
 * by a service that knows nothing about sessions, so there is no way to keep one
 * conversation's images only in memory. Refusing the save is the honest option:
 * the alternative is to promise privacy and quietly write the file to disk.
 *
 * @param ctx - context that carries the attachment service.
 * @param isOn - reads the current toggle state.
 * @returns a disposer restoring the original methods, when the guard was installed.
 */
function guardAttachments(ctx, isOn) {
  const store = rawService(ctx, 'attachments');
  if (store === undefined || store[PATCHED] === true) return undefined;

  const refused = () => {
    const error = new Error(
      'Режим инкогнито: вложения не сохраняются локально, поэтому файл не принят. '
        + 'Выключите инкогнито, чтобы прикрепить изображение или документ.',
    );
    error.name = 'IncognitoAttachmentError';
    return error;
  };

  const patched = new Map();
  for (const method of ['saveImage', 'saveFile', 'saveFileStream']) {
    if (typeof store[method] !== 'function') continue;
    const original = store[method].bind(store);
    store[method] = async (...args) => {
      if (isOn()) throw refused();
      return original(...args);
    };
    patched.set(method, original);
  }
  if (patched.size === 0) return undefined;

  store[PATCHED] = true;
  return () => {
    for (const [method, original] of patched) {
      delete store[method];
      if (typeof store[method] !== 'function') store[method] = original;
    }
    delete store[PATCHED];
  };
}

/**
 * Serialize a workspace record without the fields an incognito attach touches,
 * so a write that only adds hidden ids can be recognized and suppressed.
 * @param record - workspace record.
 * @returns its stable JSON fingerprint.
 */
function fingerprint(record) {
  const copy = { ...record };
  delete copy.sessionIds;
  delete copy.updatedAt;
  return JSON.stringify(copy);
}

/**
 * Wrap one domain table so incognito session ids never reach its records.
 *
 * `WorkspaceEntity.attachSession` validates the stored header cwd and then asks
 * the table to persist the new account. The wrapper lets that validation and the
 * in-memory bookkeeping run, strips the hidden ids from what is written, and
 * merges them back into the value the entity keeps in memory. The sidebar
 * therefore shows the conversation while `workspace.json` never learns its id.
 *
 * @param table - the domain table instance.
 * @param state - process-wide bundle state.
 * @returns a proxy with the same surface and a filtered `update`.
 */
function wrapTable(table, state) {
  const update = table.update.bind(table);
  const hiddenFor = (key) => {
    let hidden = state.workspaceHidden.get(String(key));
    if (hidden === undefined) {
      hidden = new Set();
      state.workspaceHidden.set(String(key), hidden);
    }
    return hidden;
  };
  return new Proxy(table, {
    get(target, property) {
      if (property === 'update') {
        return async (key, fn) => {
          const hidden = hiddenFor(key);
          const applied = await update(key, (current) => {
            const next = fn(current);
            if (next === null || typeof next !== 'object' || !Array.isArray(next.sessionIds)) return next;
            const accounted = Array.isArray(current?.sessionIds) ? current.sessionIds : [];
            for (const id of next.sessionIds) {
              if (!accounted.includes(id) && state.incognitoIds.has(String(id))) hidden.add(String(id));
            }
            const durableIds = next.sessionIds.filter((id) => !hidden.has(String(id)));
            if (fingerprint(next) === fingerprint(current) && durableIds.length === accounted.length) {
              // A pure hidden-id accounting change: nothing durable may change.
              return { ...current };
            }
            return { ...next, sessionIds: durableIds };
          });
          if (hidden.size === 0) return applied;
          const ids = Array.isArray(applied?.sessionIds) ? applied.sessionIds : [];
          const missing = [...hidden].filter((id) => !ids.includes(id));
          return { ...applied, sessionIds: [...missing, ...ids] };
        };
      }
      const value = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

/**
 * Install the durable-projection filter over one registry host object.
 *
 * The registry owns a single host object shared by every workspace entity, and
 * every durable mutation funnels through `host.table()`, so one wrapper covers
 * entities that already exist and entities created later.
 *
 * @param host - the registry's private host object.
 * @param state - process-wide bundle state.
 * @returns whether the host is guarded now.
 */
function guardWorkspaceHost(host, state) {
  if (host === undefined || host === null || typeof host.table !== 'function') return false;
  if (typeof host[WORKSPACE_HOST_PATCHED] === 'function') return true;
  const originalTable = host.table.bind(host);
  const wrappers = new WeakMap();
  host.table = () => {
    const table = originalTable();
    if (table === undefined || table === null || typeof table.update !== 'function') return table;
    let wrapped = wrappers.get(table);
    if (wrapped === undefined) {
      wrapped = wrapTable(table, state);
      wrappers.set(table, wrapped);
    }
    return wrapped;
  };
  host[WORKSPACE_HOST_PATCHED] = originalTable;
  return true;
}

/**
 * Hide incognito sessions from the workspace index.
 *
 * `attachSession` stays intact — its validation and its in-memory record are
 * wanted — and only the table write is filtered, lazily, on the entities the
 * registry hands out.
 *
 * @param ctx - context that carries the workspace registry.
 * @param state - process-wide bundle state.
 * @returns a disposer restoring the registry methods, when the guard was installed.
 */
function guardWorkspaceRegistry(ctx, state) {
  const registry = rawService(ctx, 'workspaceRegistry');
  if (registry === undefined || typeof registry.get !== 'function' || typeof registry.list !== 'function') {
    return undefined;
  }
  if (registry[WORKSPACE_PATCHED] === true) return undefined;

  const guarded = new WeakSet();
  const hosts = [];
  const entities = [];

  /**
   * Patch one entity's `detachSession` so an explicit detach also drops the id
   * from the hidden set; without this a mutation can add hidden ids but never
   * remove them, and the toggle-off purge could not clean up.
   * @param entity - workspace entity handed out by the registry.
   */
  const patchEntity = (entity) => {
    if (typeof entity.detachSession !== 'function' || entity[WORKSPACE_ENTITY_PATCHED] === true) return;
    const original = entity.detachSession.bind(entity);
    entity.detachSession = async (sessionId) => {
      try {
        state.workspaceHidden.get(String(entity.id))?.delete(String(sessionId));
      } catch {
        /* the hidden set is bookkeeping only; never block the real detach */
      }
      return original(sessionId);
    };
    entity[WORKSPACE_ENTITY_PATCHED] = true;
    entities.push(entity);
  };

  const install = (entity) => {
    if (entity === undefined || entity === null || guarded.has(entity)) return entity;
    guarded.add(entity);
    let host;
    try {
      host = entity.host;
    } catch {
      host = undefined;
    }
    if (guardWorkspaceHost(host, state) && !hosts.includes(host)) hosts.push(host);
    patchEntity(entity);
    return entity;
  };

  const originals = {
    get: registry.get.bind(registry),
    list: registry.list.bind(registry),
  };
  registry.get = (id) => install(originals.get(id));
  registry.list = () => originals.list().map(install);

  const wrapped = ['resolveByPath', 'create', 'initializeDefault'];
  for (const name of wrapped) {
    if (typeof registry[name] !== 'function') continue;
    originals[name] = registry[name].bind(registry);
    registry[name] = async (...args) => install(await originals[name](...args));
  }

  registry[WORKSPACE_PATCHED] = true;
  return () => {
    for (const [name, original] of Object.entries(originals)) {
      delete registry[name];
      if (typeof registry[name] !== 'function') registry[name] = original;
    }
    delete registry[WORKSPACE_PATCHED];
    for (const entity of entities) {
      delete entity.detachSession;
      delete entity[WORKSPACE_ENTITY_PATCHED];
    }
    for (const host of hosts) {
      const originalTable = host[WORKSPACE_HOST_PATCHED];
      if (typeof originalTable === 'function') host.table = originalTable;
      delete host[WORKSPACE_HOST_PATCHED];
    }
  };
}

/**
 * Re-publish workspace changes with the ids the durable filter removed.
 *
 * The Workspace feed projects every `domain/changed` workspace record verbatim,
 * and the durable record never learns an incognito session id. Without this
 * correction the browser half cannot associate the new Session with its
 * Workspace: the composer's Workspace chip stays empty and the composer refuses
 * input until the page is reloaded. The corrected notification repeats the
 * committed record with the hidden ids restored and is marked so this listener
 * ignores its own emission.
 *
 * @param ctx - plugin context carrying the workspace feed.
 * @param state - process-wide bundle state.
 * @returns disposer detaching the listener.
 */
function guardWorkspaceFeed(ctx, state) {
  const onChanged = (change) => {
    try {
      if (change === null || typeof change !== 'object') return;
      if (change[SYNTHETIC_CHANGE] === true) return;
      if (change.domain !== 'workspace' || change.table !== 'workspaces' || change.operation !== 'put') return;
      const hidden = state.workspaceHidden.get(String(change.key));
      if (hidden === undefined || hidden.size === 0) return;
      const record = change.value;
      if (record === null || typeof record !== 'object' || !Array.isArray(record.sessionIds)) return;
      const missing = [...hidden].filter((id) => !record.sessionIds.includes(id));
      if (missing.length === 0) return;
      const corrected = {
        ...change,
        value: { ...record, sessionIds: [...missing, ...record.sessionIds] },
        [SYNTHETIC_CHANGE]: true,
      };
      queueMicrotask(() => {
        try {
          ctx.emit('domain/changed', corrected);
        } catch {
          /* the notification is advisory: a failed correction cannot undo the write */
        }
      });
    } catch {
      /* the feed is a second-best seam: never let it break the write path */
    }
  };
  const dispose = ctx.on('domain/changed', onChanged);
  return () => {
    try {
      if (typeof dispose === 'function') dispose();
      else if (typeof ctx.off === 'function') ctx.off('domain/changed', onChanged);
    } catch {
      /* listener removal is best effort */
    }
  };
}

/**
 * Remove incognito session ids from every workspace that still accounts them.
 *
 * With the filter installed this only has work to do for ids that reached the
 * index before the plugin could intercept them (a session created by an older
 * build, or an attach that raced a reload). Detaching is idempotent: an id that
 * is not accounted resolves without writing.
 *
 * @param ctx - plugin context.
 * @param state - process-wide bundle state.
 * @returns resolution after every attempted detach.
 */
async function detachFromWorkspaces(ctx, state) {
  if (state.incognitoIds.size === 0) return;
  const registry = rawService(ctx, 'workspaceRegistry');
  if (registry === undefined || typeof registry.list !== 'function') return;
  let workspaces;
  try {
    workspaces = registry.list();
  } catch {
    return;
  }
  for (const workspace of workspaces) {
    let accounted;
    try {
      accounted = Array.isArray(workspace.record?.sessionIds)
        ? workspace.record.sessionIds
        : workspace.sessionIds;
    } catch {
      accounted = undefined;
    }
    if (!Array.isArray(accounted)) continue;
    for (const id of [...state.incognitoIds]) {
      if (!accounted.includes(id)) continue;
      try {
        await workspace.detachSession(id);
        ctx.logger?.info?.('incognito: session %s removed from the workspace index', String(id));
      } catch (error) {
        ctx.logger?.warn?.('incognito: could not detach session %s from the workspace index: %s', String(id), String(error));
      }
    }
  }
}

/**
 * Bundle entry point: keeps session logs in memory while incognito is on.
 * @param ctx - plugin context.
 * @param config - validated plugin config.
 */
export function apply(ctx, config) {
  // Fail loudly rather than pretend to intercept: a silently inactive plugin
  // would still show a working-looking chip while writing everything to disk.
  if (resolveBackend(ctx) === undefined) {
    throw new Error('incognito: the session-persistence backend is unreachable, so no interception was installed');
  }

  const state = sharedState();

  /** Installed interceptor, usable from the toggle listener below. */
  let interceptor;

  ctx.effect(() => {
    interceptor = install(ctx, config, state);
    return () => {
      interceptor?.restore();
      interceptor = undefined;
    };
  }, 'incognito: memory-only session log');

  ctx.inject(['sessionProjectionCache'], (cacheCtx) => {
    cacheCtx.effect(
      () => guardProjectionCache(cacheCtx, state) ?? undefined,
      'incognito: skip projection checkpoints',
    );
  });

  ctx.inject(['attachments'], (attachmentCtx) => {
    attachmentCtx.effect(
      () => guardAttachments(attachmentCtx, () => enabledNow(config)) ?? undefined,
      'incognito: refuse attachment persistence',
    );
  });

  ctx.inject(['workspaceRegistry'], (registryCtx) => {
    registryCtx.effect(() => {
      try {
        return guardWorkspaceRegistry(registryCtx, state) ?? undefined;
      } catch (error) {
        // The workspace index is a second-best effort: a broken seam must never
        // take the memory-only session log down with it.
        registryCtx.logger?.warn?.('incognito: workspace-index guard unavailable: %s', String(error));
        return undefined;
      }
    }, 'incognito: hide sessions from the workspace index');
  });

  ctx.effect(() => guardWorkspaceFeed(ctx, state), 'incognito: workspace feed correction');

  ctx.on('loader/volatile-update', async () => {
    if (enabledNow(config)) return;
    await interceptor?.purge();
    ctx.logger?.info?.('incognito: off, in-memory session logs dropped');
  });
}
