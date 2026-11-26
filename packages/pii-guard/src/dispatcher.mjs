/**
 * Транспортный слой dsh-ru-pii-guard: подмена глобального undici.Dispatcher.
 *
 * Запрос: POST с JSON-телом, в котором есть поля модели (messages/input/contents/
 * prompt/dsh_session_log) — маскируем; всё остальное проходит прозрачно.
 * Ответ: SSE/JSON восстанавливаем из map этого запроса; gzip/deflate/br декодируем.
 * mode='audit': считаем masked/map/stats и пишем audit-событие, но на провод уходит
 * оригинальное тело (раскатка: видно, что было бы замаскировано); ответ не трогаем.
 * mode='off' (или enabled:false): слой не вмешивается в трафик.
 *
 * Контракт (DESIGN.md):
 *   class PiiGuardDispatcher extends Dispatcher { constructor(downstream, engine, options) }
 *   installDispatcher({ engine, options, setGlobalDispatcher, getGlobalDispatcher })
 *     -> { uninstall, isInstalled }
 *
 * Владелец: transport-dev.
 */
import {
  Dispatcher,
  getGlobalDispatcher as undiciGetGlobalDispatcher,
  setGlobalDispatcher as undiciSetGlobalDispatcher,
} from 'undici';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { createTextStreamRestorer } from './stream.mjs';

/** Поля, по которым опознаём запрос к модели (title/compaction/выгрузка журнала тоже). */
const MODEL_BODY_KEYS = Object.freeze(['messages', 'input', 'contents', 'prompt', 'dsh_session_log']);

const SUPPORTED_ENCODINGS = Object.freeze({
  gzip: 'gzip',
  'x-gzip': 'gzip',
  deflate: 'deflate',
  br: 'br',
});

// --- Общие утилиты ---------------------------------------------------------

function makeLogger(options) {
  const logger = options?.logger;
  return (message, error) => {
    try {
      if (typeof logger === 'function') logger(message, error);
      else if (logger && typeof logger.warn === 'function') logger.warn(message, error);
    } catch {
      // логирование не должно ломать трафик
    }
  };
}

function hostOfOrigin(origin) {
  if (!origin) return undefined;
  try {
    if (typeof origin === 'string') return new URL(origin).host;
    if (origin instanceof URL) return origin.host;
    if (typeof origin === 'object' && typeof origin.href === 'string') return new URL(origin.href).host;
  } catch {
    return undefined;
  }
  return undefined;
}

function normalizeHostList(value) {
  const hosts = new Set();
  if (!Array.isArray(value)) return hosts;
  for (const entry of value) {
    if (typeof entry !== 'string' || entry.length === 0) continue;
    let host = entry.trim().toLowerCase();
    if (host.includes('://')) {
      try {
        host = new URL(host).host;
      } catch {
        continue;
      }
    }
    if (host) hosts.add(host);
  }
  return hosts;
}

function headerValue(headers, name) {
  const wanted = name.toLowerCase();
  if (!headers) return undefined;
  if (Array.isArray(headers)) {
    for (let i = 0; i + 1 < headers.length; i += 2) {
      if (bufferText(headers[i]).toLowerCase() === wanted) return bufferText(headers[i + 1]);
    }
    return undefined;
  }
  if (typeof headers === 'object') {
    for (const [key, value] of Object.entries(headers)) {
      if (String(key).toLowerCase() !== wanted) continue;
      return Array.isArray(value) ? value.join(', ') : String(value);
    }
  }
  return undefined;
}

/** Заголовки запроса undici приходят объектом; приводим к нижнему регистру и строкам. */
function normalizeRequestHeaders(headers) {
  const out = {};
  if (!headers) return out;
  if (Array.isArray(headers)) {
    for (let i = 0; i + 1 < headers.length; i += 2) {
      out[bufferText(headers[i]).toLowerCase()] = bufferText(headers[i + 1]);
    }
    return out;
  }
  for (const [key, value] of Object.entries(headers)) {
    out[String(key).toLowerCase()] = Array.isArray(value) ? value.join(', ') : String(value);
  }
  return out;
}

// --- Заголовки ответа (undici передаёт сырой массив Buffer-пар) ------------

function toHeaderBuffer(value) {
  return Buffer.isBuffer(value) ? value : Buffer.from(String(value), 'latin1');
}

function bufferText(value) {
  return Buffer.isBuffer(value) ? value.toString('latin1') : String(value);
}

function normalizeResponseHeaders(rawHeaders) {
  const pairs = [];
  if (Array.isArray(rawHeaders)) {
    for (let i = 0; i + 1 < rawHeaders.length; i += 2) {
      pairs.push([toHeaderBuffer(rawHeaders[i]), toHeaderBuffer(rawHeaders[i + 1])]);
    }
  } else if (rawHeaders && typeof rawHeaders === 'object') {
    for (const [name, value] of Object.entries(rawHeaders)) {
      const values = Array.isArray(value) ? value : [value];
      for (const item of values) {
        pairs.push([Buffer.from(String(name), 'latin1'), Buffer.from(String(item), 'latin1')]);
      }
    }
  }
  return pairs;
}

function getResponseHeader(pairs, name) {
  const wanted = name.toLowerCase();
  let found;
  for (const [headerName, headerValueRaw] of pairs) {
    if (bufferText(headerName).toLowerCase() === wanted) found = bufferText(headerValueRaw);
  }
  return found;
}

function flattenResponseHeaders(pairs) {
  const flat = new Array(pairs.length * 2);
  for (let i = 0; i < pairs.length; i += 1) {
    flat[i * 2] = pairs[i][0];
    flat[i * 2 + 1] = pairs[i][1];
  }
  return flat;
}

// --- Body --------------------------------------------------------------

function chunkToBuffer(chunk) {
  if (Buffer.isBuffer(chunk)) return chunk;
  if (chunk instanceof Uint8Array) return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  if (chunk instanceof ArrayBuffer) return Buffer.from(chunk);
  return Buffer.from(String(chunk), 'utf8');
}

/**
 * string/Buffer/Uint8Array/Readable/async-iterable → Buffer.
 * Читается один раз; дальше тело уходит downstream как Buffer.
 */
async function collectRequestBody(body) {
  if (body == null) return Buffer.alloc(0);
  if (typeof body === 'string') return Buffer.from(body, 'utf8');
  if (Buffer.isBuffer(body)) return Buffer.from(body);
  if (body instanceof ArrayBuffer) return Buffer.from(body);
  if (body instanceof Uint8Array) return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  if (typeof body === 'object' && typeof body[Symbol.asyncIterator] === 'function') {
    const chunks = [];
    for await (const chunk of body) chunks.push(chunkToBuffer(chunk));
    return Buffer.concat(chunks);
  }
  if (typeof body === 'object' && typeof body.on === 'function') {
    return new Promise((resolve, reject) => {
      const chunks = [];
      body.on('data', (chunk) => chunks.push(chunkToBuffer(chunk)));
      body.on('end', () => resolve(Buffer.concat(chunks)));
      body.on('error', (error) => reject(error));
    });
  }
  throw new Error(`PiiGuardDispatcher: unsupported request body type ${Object.prototype.toString.call(body)}`);
}

// --- Content-encoding ------------------------------------------------------

function parseEncoding(headerValueRaw) {
  if (!headerValueRaw) return { identity: true, supported: false, encoding: null };
  const tokens = String(headerValueRaw)
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter((token) => token.length > 0);
  const meaningful = tokens.filter((token) => token !== 'identity');
  if (meaningful.length === 0) return { identity: true, supported: false, encoding: null };
  if (meaningful.length === 1) {
    const encoding = SUPPORTED_ENCODINGS[meaningful[0]];
    if (encoding) return { identity: false, supported: true, encoding };
  }
  return { identity: false, supported: false, encoding: null };
}

function createDecoder(encoding) {
  if (encoding === 'gzip') return createGunzip();
  if (encoding === 'deflate') return createInflate();
  if (encoding === 'br') return createBrotliDecompress();
  return null;
}

// --- Обёртка handler ответа ------------------------------------------------

function wrapResponseHandler(inner, context) {
  const { engine, map, restore, onAudit, host, model, logFailure } = context;

  let mode = 'none'; // none | sse | json
  let passthrough = false;
  let finished = false;
  let restorer = null;
  let decoder = null;
  let chunks = null;
  let trailersHeld = null;
  let inputEnded = false;
  let decoderEnded = true;
  let emitted = false;

  function auditResponse(repairs = 0) {
    if (typeof onAudit !== 'function') return;
    try {
      onAudit({ direction: 'response', stats: [], host, model, repairs });
    } catch (error) {
      logFailure('onAudit(response) failed', error);
    }
  }

  function emit(chunk) {
    if (chunk === null || chunk === undefined || chunk.length === 0) return true;
    emitted = true;
    if (typeof inner.onData !== 'function') return true;
    try {
      return inner.onData(chunk) !== false;
    } catch (error) {
      logFailure('response onData failed', error);
      return true;
    }
  }

  function finish(trailers) {
    if (finished) return;
    finished = true;
    if (mode === 'sse') {
      try {
        const tail = restorer.flush();
        if (tail) emit(Buffer.from(tail, 'utf8'));
      } catch (error) {
        logFailure('SSE flush failed', error);
      }
      auditResponse(restorer.repairs);
    } else if (mode === 'json') {
      const stats = { repairs: 0 };
      let output = Buffer.concat(chunks);
      try {
        const text = output.toString('utf8');
        if (text.trim() !== '') {
          const parsed = JSON.parse(text);
          output = Buffer.from(JSON.stringify(engine.restoreJsonBody(parsed, map, stats)), 'utf8');
        }
      } catch (error) {
        logFailure('response JSON restore failed; passing decoded body through', error);
        output = Buffer.concat(chunks);
      }
      emit(output);
      auditResponse(stats.repairs);
    }
    try {
      inner.onComplete?.(trailers);
    } catch (error) {
      logFailure('response onComplete failed', error);
    }
  }

  function failRestore(error) {
    if (finished) return;
    finished = true;
    logFailure('response restore failed; aborting body decode', error);
    if (!emitted && typeof inner.onError === 'function') {
      try {
        inner.onError(error);
        return;
      } catch (innerError) {
        logFailure('response onError failed', innerError);
      }
    }
    try {
      inner.onComplete?.(null);
    } catch (innerError) {
      logFailure('response onComplete failed', innerError);
    }
  }

  function maybeFinish() {
    if (finished) return;
    if (inputEnded && decoderEnded) finish(trailersHeld);
  }

  function forwardDecoded(chunk) {
    if (finished || chunk.length === 0) return;
    if (mode === 'sse') {
      const text = restorer.push(chunk);
      if (text) emit(Buffer.from(text, 'utf8'));
    } else if (mode === 'json') {
      chunks.push(Buffer.from(chunk));
    }
  }

  function attachDecoder(encoding) {
    decoder = createDecoder(encoding);
    if (decoder === null) return false;
    decoderEnded = false;
    decoder.on('data', (chunk) => {
      try {
        forwardDecoded(chunk);
      } catch (error) {
        failRestore(error);
      }
    });
    decoder.on('error', (error) => failRestore(error));
    decoder.on('end', () => {
      decoderEnded = true;
      maybeFinish();
    });
    return true;
  }

  return {
    onConnect(abort) {
      try {
        inner.onConnect?.(abort);
      } catch (error) {
        logFailure('response onConnect failed', error);
      }
    },
    onError(error) {
      if (finished) return;
      finished = true;
      try {
        inner.onError?.(error);
      } catch (innerError) {
        logFailure('response onError failed', innerError);
      }
    },
    onHeaders(statusCode, rawHeaders, resume, statusText) {
      let forwardHeaders = rawHeaders;
      try {
        const pairs = normalizeResponseHeaders(rawHeaders);
        const contentType = getResponseHeader(pairs, 'content-type') ?? '';
        const isSse = /text\/event-stream/i.test(contentType);
        const isJson = /application\/json|\+json/i.test(contentType);
        const encoding = parseEncoding(getResponseHeader(pairs, 'content-encoding'));
        const restorable = restore && map instanceof Map && map.size > 0 &&
          (isSse || isJson) && (encoding.identity || encoding.supported);
        if (restorable) {
          mode = isSse ? 'sse' : 'json';
          if (mode === 'sse') restorer = createTextStreamRestorer({ map, escape: 'json' });
          else chunks = [];
          if (!encoding.identity && !attachDecoder(encoding.encoding)) {
            passthrough = true;
            mode = 'none';
            restorer = null;
            chunks = null;
          } else {
            const modified = pairs.filter(([name]) => {
              const lower = bufferText(name).toLowerCase();
              if (lower === 'content-length') return false;
              if (!encoding.identity && lower === 'content-encoding') return false;
              return true;
            });
            forwardHeaders = flattenResponseHeaders(modified);
          }
        } else {
          passthrough = true;
        }
      } catch (error) {
        logFailure('response onHeaders inspection failed; passing through', error);
        passthrough = true;
        mode = 'none';
        restorer = null;
        chunks = null;
        decoder = null;
        decoderEnded = true;
        forwardHeaders = rawHeaders;
      }
      try {
        return inner.onHeaders(statusCode, forwardHeaders, resume, statusText);
      } catch (error) {
        logFailure('response onHeaders failed', error);
        return true;
      }
    },
    onData(chunk) {
      if (passthrough) {
        try {
          return inner.onData?.(chunk) !== false;
        } catch (error) {
          logFailure('pass-through onData failed', error);
          return true;
        }
      }
      if (finished) return true;
      try {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        if (buffer.length === 0) return true;
        if (decoder !== null) {
          decoder.write(buffer);
          return true;
        }
        forwardDecoded(buffer);
        return true;
      } catch (error) {
        failRestore(error);
        return true;
      }
    },
    onComplete(trailers) {
      if (passthrough) {
        try {
          inner.onComplete?.(trailers);
        } catch (error) {
          logFailure('pass-through onComplete failed', error);
        }
        return;
      }
      if (finished) return;
      inputEnded = true;
      trailersHeld = trailers;
      if (decoder !== null) {
        try {
          decoder.end();
        } catch (error) {
          failRestore(error);
        }
        return; // ждём 'end' zlib — только тогда отдаём onComplete
      }
      decoderEnded = true;
      finish(trailers);
    },
    onBodySent(chunkSize, totalBytesSent) {
      if (typeof inner.onBodySent !== 'function') return;
      try {
        inner.onBodySent(chunkSize, totalBytesSent);
      } catch (error) {
        logFailure('response onBodySent failed', error);
      }
    },
  };
}

// --- Диспетчер -------------------------------------------------------------

export class PiiGuardDispatcher extends Dispatcher {
  constructor(downstream, engine, options = {}) {
    super();
    if (!downstream || typeof downstream.dispatch !== 'function') {
      throw new TypeError('PiiGuardDispatcher: downstream dispatcher is required');
    }
    if (!engine || typeof engine.maskJsonBody !== 'function') {
      throw new TypeError('PiiGuardDispatcher: masking engine is required');
    }
    this.downstream = downstream;
    this.engine = engine;
    this.options = options ?? {};
    this.logFailure = makeLogger(this.options);
    this.mode = String(this.options.mode ?? this.options.config?.mode ?? 'enforce').toLowerCase();
    this.failClosed = this.options.failClosed ?? this.options.config?.failClosed ?? true;
    this.restoreEnabled = this.options.restore ?? this.options.config?.restore ?? true;
    this.maskEnabled = this.options.enabled ?? this.options.config?.enabled ?? true;
    if (this.mode === 'off') this.maskEnabled = false;
    this.onAudit = typeof this.options.onAudit === 'function' ? this.options.onAudit : null;
    this.excludeHosts = normalizeHostList(this.options.excludeHosts ?? this.options.config?.excludeHosts);
  }

  /** Контракт undici: синхронный boolean. Для маскируемых запросов downstream зовём асинхронно. */
  dispatch(opts, handler) {
    let shouldMask;
    try {
      shouldMask = this._shouldMask(opts);
    } catch (error) {
      this.logFailure('request inspection failed', error);
      this._failOrForwardRequest(opts, handler, null, error);
      return true;
    }
    if (!shouldMask) return this.downstream.dispatch(opts, handler);
    this._maskAndForward(opts, handler).catch((error) => {
      this.logFailure('request masking pipeline failed', error);
      this._failOrForwardRequest(opts, handler, null, error);
    });
    return true;
  }

  _shouldMask(opts) {
    if (!this.maskEnabled) return false;
    if (!opts || opts.body == null) return false;
    const method = String(opts.method ?? 'GET').toUpperCase();
    if (method !== 'POST') return false;
    const host = hostOfOrigin(opts.origin);
    if (host !== undefined && this.excludeHosts.has(host)) return false;
    const headers = normalizeRequestHeaders(opts.headers);
    const contentType = headers['content-type'] ?? '';
    const isJson = /^application\/json\b/i.test(contentType) || /\+json\b/i.test(contentType);
    return isJson;
  }

  _isModelBody(body) {
    return MODEL_BODY_KEYS.some((key) => Object.prototype.hasOwnProperty.call(body, key));
  }

  /** Маскировать нечего (или тело не разобралось) — отправляем исходное тело и не трогаем ответ. */
  _forwardCollected(opts, handler, bodyBuffer) {
    const original = opts.body;
    const keepOriginal = typeof original === 'string' || Buffer.isBuffer(original) || original instanceof Uint8Array;
    const body = keepOriginal ? original : bodyBuffer;
    try {
      this.downstream.dispatch({ ...opts, body }, handler);
      return undefined;
    } catch (error) {
      this.logFailure('downstream dispatch failed', error);
      try {
        handler.onError?.(error);
      } catch (innerError) {
        this.logFailure('handler.onError failed', innerError);
      }
      return undefined;
    }
  }

  _audit(event) {
    if (this.onAudit === null) return;
    try {
      this.onAudit(event);
    } catch (error) {
      this.logFailure('onAudit failed', error);
    }
  }

  /** Fail-closed: запрос не отправляется. При failClosed=false — отправляем как есть. */
  _failOrForwardRequest(opts, handler, bodyBuffer, error) {
    this._audit({ direction: 'request', stats: [], host: hostOfOrigin(opts?.origin), model: undefined, error: true });
    if (this.failClosed || bodyBuffer === null) {
      try {
        handler.onError?.(error);
      } catch (innerError) {
        this.logFailure('handler.onError failed', innerError);
      }
      return;
    }
    this._forwardCollected(opts, handler, bodyBuffer);
  }

  async _maskAndForward(opts, handler) {
    let bodyBuffer;
    try {
      bodyBuffer = await collectRequestBody(opts.body);
    } catch (error) {
      this._failOrForwardRequest(opts, handler, null, error);
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(bodyBuffer.toString('utf8'));
    } catch {
      this._forwardCollected(opts, handler, bodyBuffer);
      return;
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed) || !this._isModelBody(parsed)) {
      this._forwardCollected(opts, handler, bodyBuffer);
      return;
    }

    let masked;
    try {
      masked = this.engine.maskJsonBody(parsed);
    } catch (error) {
      this._failOrForwardRequest(opts, handler, bodyBuffer, error);
      return;
    }

    const { body: maskedBody, map, stats } = masked;
    const host = hostOfOrigin(opts.origin);
    const model = typeof parsed.model === 'string' ? parsed.model : undefined;
    this._audit({ direction: 'request', stats, host, model });

    // Аудит-режим: считаем stats, но на провод уходит оригинал; ответ не трогаем.
    if (this.mode === 'audit') {
      this._forwardCollected(opts, handler, bodyBuffer);
      return;
    }

    if (!Array.isArray(stats) || stats.length === 0 || !(map instanceof Map) || map.size === 0) {
      this._forwardCollected(opts, handler, bodyBuffer);
      return;
    }

    let outBody;
    try {
      outBody = Buffer.from(JSON.stringify(maskedBody), 'utf8');
    } catch (error) {
      this._failOrForwardRequest(opts, handler, bodyBuffer, error);
      return;
    }

    const headers = normalizeRequestHeaders(opts.headers);
    headers['content-length'] = String(outBody.length);
    delete headers['content-encoding'];
    headers['accept-encoding'] = 'identity';

    const wrappedHandler = wrapResponseHandler(handler, {
      engine: this.engine,
      map,
      restore: this.restoreEnabled,
      onAudit: this.onAudit,
      host,
      model,
      logFailure: this.logFailure,
    });

    try {
      this.downstream.dispatch({ ...opts, body: outBody, headers }, wrappedHandler);
    } catch (error) {
      this.logFailure('downstream dispatch failed', error);
      try {
        handler.onError?.(error);
      } catch (innerError) {
        this.logFailure('handler.onError failed', innerError);
      }
    }
  }

  close(...args) {
    if (typeof this.downstream.close === 'function') return this.downstream.close(...args);
    return super.close(...args);
  }

  destroy(...args) {
    if (typeof this.downstream.destroy === 'function') return this.downstream.destroy(...args);
    return super.destroy(...args);
  }
}

// --- Установка/снятие ------------------------------------------------------

/** Последний установленный слой: повторная установка снимает его, не наслаивая. */
let activeLayer = null;

/**
 * Обёртка над глобальным dispatcher.
 * @param {{ engine: object, options?: object,
 *           setGlobalDispatcher?: Function, getGlobalDispatcher?: Function }} args
 * @returns {{ dispatcher: PiiGuardDispatcher, uninstall(): any, isInstalled(): boolean }}
 */
export function installDispatcher({
  engine,
  options = {},
  setGlobalDispatcher: setGlobal,
  getGlobalDispatcher: getGlobal,
} = {}) {
  const set = typeof setGlobal === 'function' ? setGlobal : undiciSetGlobalDispatcher;
  const get = typeof getGlobal === 'function' ? getGlobal : undiciGetGlobalDispatcher;

  if (activeLayer !== null && activeLayer.isInstalled()) activeLayer.uninstall();

  const original = get();
  const dispatcher = new PiiGuardDispatcher(original, engine, options);
  let installed = false;

  const layer = {
    dispatcher,
    uninstall() {
      if (!installed) return original;
      try {
        if (get() === dispatcher) set(original);
      } finally {
        installed = false;
        if (activeLayer === layer) activeLayer = null;
      }
      return original;
    },
    isInstalled() {
      return installed && get() === dispatcher;
    },
  };

  set(dispatcher);
  installed = true;
  activeLayer = layer;
  return layer;
}

export default PiiGuardDispatcher;
