/**
 * Isolated logic test for the incognito host half.
 *
 * It reproduces the Cordis shapes the plugin relies on: a persistence service
 * reachable through a traceable proxy that exposes the raw backend under
 * `Symbol.for('cordis.original')`, prototype methods on that backend, and a
 * volatile config getter. No DSH process is involved.
 */

import { apply } from './_incognito_core.mjs';

const ORIGINAL = Symbol.for('cordis.original');

let failures = 0;
function check(name, condition) {
  if (condition) {
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}`);
  }
}

class FakeBackend {
  constructor() {
    this.created = [];
    this.disk = new Map();
  }
  async create(header) {
    this.created.push(String(header.id));
    const record = { id: header.id, header, events: [] };
    this.disk.set(String(header.id), record);
    return {
      id: header.id,
      header,
      inheritedEventCount: 0,
      access: 'write',
      async read() { return { eventState: 'shared-frozen', events: record.events }; },
      async append(events) { record.events.push(...events); },
      async flush() {},
      async close() {},
    };
  }
  async open(id) {
    const record = this.disk.get(String(id));
    if (record === undefined) throw new Error('not found');
    return { id: record.id, header: record.header, inheritedEventCount: 0, access: 'read', async read() { return { eventState: 'shared-frozen', events: record.events }; }, async append() {}, async flush() {}, async close() {} };
  }
  async stat(id) {
    const record = this.disk.get(String(id));
    if (record === undefined) return undefined;
    return { header: record.header, revision: `disk:${id}:${record.events.length}` };
  }
  async list() {
    return [...this.disk.values()].map((record) => ({ header: record.header, revision: `disk:${record.id}:${record.events.length}` }));
  }
}

const backend = new FakeBackend();
const proxy = new Proxy(backend, {
  get(target, property, receiver) {
    if (property === ORIGINAL) return target;
    return Reflect.get(target, property, receiver);
  },
});

const cacheWrites = [];
const cacheBackend = {
  async write(session) {
    cacheWrites.push(String(session.id));
  },
};
const cacheProxy = new Proxy(cacheBackend, {
  get(target, property, receiver) {
    if (property === ORIGINAL) return target;
    return Reflect.get(target, property, receiver);
  },
});

const savedImages = [];
const attachmentBackend = {
  async saveImage(input) {
    savedImages.push(input);
    return { id: `sha256:${savedImages.length}` };
  },
  async saveFile() {
    return { id: 'file-1' };
  },
  async saveFileStream() {
    return { id: 'file-2' };
  },
};
const attachmentProxy = new Proxy(attachmentBackend, {
  get(target, property, receiver) {
    if (property === ORIGINAL) return target;
    return Reflect.get(target, property, receiver);
  },
});

/**
 * Minimal stand-in for the workspace domain table: `update` runs the mutator at
 * its "chain slot" and stores whatever it returns, exactly like the real
 * `KvTable.update`.
 */
class FakeTable {
  constructor(records) {
    this.records = records;
  }
  async update(key, fn) {
    if (!this.records.has(key)) throw new Error(`missing workspace record '${key}'`);
    const next = fn(this.records.get(key));
    this.records.set(key, next);
    return next;
  }
}

/**
 * Stand-in for `WorkspaceEntity`: the durable account lives in the table, the
 * in-memory snapshot in `record`, and every mutation goes through `host.table()`.
 */
class FakeWorkspace {
  constructor(table, record) {
    this.id = record.id;
    this.host = { table: () => table };
    this.record = record;
  }
  get sessionIds() {
    return this.record.sessionIds;
  }
  async mutate(fn) {
    this.record = await this.host.table().update(this.id, (current) => ({
      ...fn(current),
      updatedAt: new Date().toISOString(),
    }));
  }
  async attachSession(sessionId) {
    await this.mutate((current) => (current.sessionIds.includes(sessionId)
      ? current
      : { ...current, sessionIds: [sessionId, ...current.sessionIds] }));
  }
  async detachSession(sessionId) {
    await this.mutate((current) => (current.sessionIds.includes(sessionId)
      ? { ...current, sessionIds: current.sessionIds.filter((id) => id !== sessionId) }
      : current));
  }
  async setTitle(title) {
    await this.mutate((current) => ({ ...current, title }));
  }
}

const workspaceRecords = new Map([
  ['ws-1', { id: 'ws-1', path: 'C:/x', title: 'x', createdAt: 'c', updatedAt: 'u', sessionIds: ['disk-1'] }],
]);
const workspaceTable = new FakeTable(workspaceRecords);
const workspace = new FakeWorkspace(workspaceTable, workspaceRecords.get('ws-1'));
const registryBackend = {
  get: (id) => (id === 'ws-1' ? workspace : undefined),
  list: () => [workspace],
  async resolveByPath() {
    return workspace;
  },
};
const registryProxy = new Proxy(registryBackend, {
  get(target, property, receiver) {
    if (property === ORIGINAL) return target;
    return Reflect.get(target, property, receiver);
  },
});

const state = { enabled: false };
const config = { enabled: { get: () => state.enabled } };

const listeners = [];
const disposers = [];
const ctx = {
  get: (name) => {
    if (name === 'sessionPersistence') return proxy;
    if (name === 'sessionProjectionCache') return cacheProxy;
    if (name === 'attachments') return attachmentProxy;
    if (name === 'workspaceRegistry') return registryProxy;
    return undefined;
  },
  inject: (dependencyNames, callback) => {
    callback(ctx);
  },
  effect: (fn) => {
    const dispose = fn();
    disposers.push(() => dispose?.());
    return () => dispose?.();
  },
  on: (event, handler) => {
    listeners.push({ event, handler });
  },
  logger: { info: () => {} },
};

apply(ctx, config);

const header = (id) => ({ id, version: 4, createdAt: Date.now(), isSeeded: false, cwd: 'C:/x' });
const event = (seq) => ({ type: 'turn/start', seq, time: Date.now(), data: { turn: 1 } });

// 1. Toggle off: creation goes to disk as before.
{
  const created = await proxy.create(header('disk-1'));
  check('off: the real backend still receives create', backend.created.includes('disk-1'));
  await created.append([event(0)]);
  const stat = await proxy.stat('disk-1');
  check('off: disk record keeps events', backend.disk.get('disk-1').events.length === 1);
  check('off: disk stat reports a disk revision', String(stat.revision).startsWith('disk:'));
}

// 2. Toggle on: creation must not reach the backend.
{
  state.enabled = true;
  const before = backend.created.length;
  const handle = await proxy.create(header('mem-1'));
  check('on: backend.create was not called', backend.created.length === before);
  check('on: handle is writable', handle.access === 'write');

  await handle.append([event(0), event(1)]);
  const read = await handle.read(0);
  check('on: handle reads back two events', read.events.length === 2);
  check('on: events are frozen for sharing', Object.isFrozen(read.events[0]));

  const stat = await proxy.stat('mem-1');
  check('on: stat finds the in-memory session', stat !== undefined && stat.eventCount === 2);
  check('on: stat revision is incognito-scoped', String(stat.revision).startsWith('incognito:'));

  const listed = await proxy.list();
  check('on: list merges in-memory sessions', listed.some((item) => String(item.header.id) === 'mem-1'));
  check('on: list keeps disk sessions', listed.some((item) => String(item.header.id) === 'disk-1'));

  const reopened = await proxy.open('mem-1', 'read');
  check('on: open serves the in-memory session', reopened.access === 'read');

  let diskTouched = false;
  try {
    await proxy.open('mem-1', 'read');
    diskTouched = !backend.disk.has('mem-1');
  } catch {
    diskTouched = true;
  }
  check('on: no disk artifact for the incognito session', backend.disk.has('mem-1') === false && diskTouched);
}

// 2b. Projection checkpoints: skipped for incognito sessions, kept for disk ones.
{
  await cacheProxy.write({ id: 'mem-1' });
  check('on: projection checkpoint skipped for the incognito session', cacheWrites.includes('mem-1') === false);
  await cacheProxy.write({ id: 'disk-1' });
  check('on: projection checkpoint kept for on-disk sessions', cacheWrites.includes('disk-1') === true);

  let attachmentRefused = false;
  try {
    await attachmentProxy.saveImage({ bytes: new Uint8Array([1]) });
  } catch (error) {
    attachmentRefused = error.name === 'IncognitoAttachmentError';
  }
  check('on: attachment persistence is refused', attachmentRefused === true && savedImages.length === 0);
}

// 2c. Workspace index: the id stays in the entity, never in the durable record.
{
  const accounted = () => workspaceRecords.get('ws-1').sessionIds;

  await registryProxy.get('ws-1').attachSession('mem-1');
  check('on: the workspace entity shows the incognito session', workspace.sessionIds.includes('mem-1'));
  check('on: the durable workspace account omits the incognito id', accounted().includes('mem-1') === false);
  check('on: the durable workspace account keeps the earlier sessions', accounted().includes('disk-1'));

  await registryProxy.get('ws-1').attachSession('disk-ws');
  check('on: a non-incognito session still reaches the durable account', accounted().includes('disk-ws'));

  await workspace.setTitle('renamed');
  check('on: a real workspace mutation still persists', workspaceRecords.get('ws-1').title === 'renamed');
  check('on: the real mutation keeps the incognito id out of the file', accounted().includes('mem-1') === false);
  check('on: the entity still accounts the incognito session', workspace.sessionIds.includes('mem-1'));

  check('on: attach is idempotent for an already-accounted incognito id', await (async () => {
    const before = accounted().length;
    await workspace.attachSession('mem-1');
    return accounted().length === before && workspace.sessionIds.filter((id) => id === 'mem-1').length === 1;
  })());
}

// 2d. Plugin reload (profile recomposition): state and guards survive.
{
  const accounted = () => workspaceRecords.get('ws-1').sessionIds;
  for (const dispose of disposers.splice(0)) dispose();
  apply(ctx, config);

  const stat = await proxy.stat('mem-1');
  check('reload: the in-memory session survives a plugin reload', stat !== undefined && stat.eventCount === 2);

  const handle = await proxy.create(header('mem-2'));
  await handle.append([event(0)]);
  await registryProxy.get('ws-1').attachSession('mem-2');
  check('reload: a new incognito id stays out of the durable account', accounted().includes('mem-2') === false);
  check('reload: the entity accounts both incognito sessions', ['mem-1', 'mem-2'].every((id) => workspace.sessionIds.includes(id)));

  await workspace.setTitle('renamed-again');
  check('reload: mutations after reload still keep every hidden id out of the file', ['mem-1', 'mem-2'].every((id) => accounted().includes(id) === false));
  check('reload: mutations after reload still show them in the entity', ['mem-1', 'mem-2'].every((id) => workspace.sessionIds.includes(id)));
}

// 3. Toggle off again: memory is dropped, nothing to clean on disk.
{
  state.enabled = false;
  for (const listener of listeners) await listener.handler();
  const stat = await proxy.stat('mem-1');
  check('off: in-memory session is gone after the toggle', stat === undefined);
  check('off: backend methods are still the patched ones (no crash)', typeof proxy.create === 'function');
  check('off: the workspace entity drops the incognito ids', ['mem-1', 'mem-2'].every((id) => workspace.sessionIds.includes(id) === false));
  check('off: the durable account never held the incognito ids', ['mem-1', 'mem-2'].every((id) => workspaceRecords.get('ws-1').sessionIds.includes(id) === false));

  const handle = await proxy.create(header('disk-2'));
  check('off: create reaches the backend again', backend.created.includes('disk-2'));
  await handle.append([event(0)]);
  check('off: disk session persists events', backend.disk.get('disk-2').events.length === 1);

  await attachmentProxy.saveImage({ bytes: new Uint8Array([2]) });
  check('off: attachment persistence works again', savedImages.length === 1);
}

console.log(failures === 0 ? 'ALL PASSED' : `${failures} FAILURE(S)`);
process.exitCode = failures === 0 ? 0 : 1;
