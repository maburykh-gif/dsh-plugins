/**
 * Детекторы секретов для dsh-ru-pii-guard.
 *
 * Контракт (см. DESIGN.md и src/detect/index.mjs):
 *   export const detectors = [{ id, category, priority?, detect(text) -> [{start,end,rule}] }]
 *
 * Свойства:
 * - индексы — UTF-16 (как `String.prototype.slice`), только целые, 0 <= start < end <= text.length;
 * - `detect` не бросает исключений (в т.ч. на нестроковом входе);
 * - спаны не пересекаются с уже существующими плейсхолдерами `[[CAT_ab12cd34]]`;
 * - значения-заглушки (`xxxx…`, `changeme`, `example`, `your_`, `dummy`, 8+ одинаковых символов)
 *   не маскируются; реальные тестовые ключи (например `sk_test_…`) — маскируются;
 * - сырое значение наружу не возвращается — движок берёт `text.slice(start, end)`;
 * - для URL-кредов и `Bearer` маскируется только само значение (пароль/токен), не метка.
 *
 * Владелец: detector-secrets.
 */
import { PLACEHOLDER_RE } from '../core/placeholder.mjs';

/** Минимальная длина маскируемого значения (config.minSecretLength по умолчанию 8). */
const MIN_VALUE_LENGTH = 8;

/** Слова-заглушки в начале значения. */
const STUB_WORDS = /^(?:changeme|change[_-]?me|example|your[_-]|dummy|placeholder|replace[_-]?me|redacted|insert[_-]|todo)/i;

/** Явные маркеры заглушек в любом месте значения. */
const STUB_MARKERS = /EXAMPLE|PLACEHOLDER|CHANGEME|DUMMY/i;

/** Правила, для которых проверка на заглушку не применяется (PEM-блок это не «значение»). */
const STUB_EXEMPT_RULES = new Set(['private-key-pem', 'private-key-truncated']);

/** Контекстные слова для generic/high-entropy правил. */
const CONTEXT_RE = /(?<![A-Za-z])(?:api[_-]?key|apikey|access[_-]?key|client[_-]?secret|private[_-]?key|secret|token|credentials?|auth|password)(?![A-Za-z])/i;

// ---------------------------------------------------------------------------
// Общие помощники
// ---------------------------------------------------------------------------

/** Возвращает значения, похожие на заглушку. */
function isStubValue(value) {
  const v = String(value ?? '').trim();
  if (!v) return true;
  // <...>, ${...}, %VAR%, [[PLACEHOLDER]]
  if (/^(?:<[^<>]{0,120}>|\$\{[^}]{0,120}\}|%[A-Za-z0-9_]{1,120}%|\[\[[^\]]{0,120}\]\])$/.test(v)) return true;
  if (STUB_WORDS.test(v)) return true;
  if (STUB_MARKERS.test(v)) return true;
  // 8+ одинаковых символов подряд (xxxx…, 00000000, sk_test_xxxxxxxx…).
  if (/([A-Za-z0-9])\1{7,}/.test(v)) return true;
  if (/^(?:x{3,}|X{3,}|\*{3,}|\.{3,})$/i.test(v)) return true;
  return false;
}

/** Диапазоны плейсхолдеров в тексте: [[start, end], ...]. */
function placeholderRanges(text) {
  const ranges = [];
  PLACEHOLDER_RE.lastIndex = 0;
  let m;
  while ((m = PLACEHOLDER_RE.exec(text)) !== null) {
    ranges.push([m.index, m.index + m[0].length]);
    if (m.index === PLACEHOLDER_RE.lastIndex) PLACEHOLDER_RE.lastIndex += 1;
  }
  PLACEHOLDER_RE.lastIndex = 0;
  return ranges;
}

function overlapsAny(start, end, ranges) {
  for (const [rs, re] of ranges) {
    if (start < re && rs < end) return true;
  }
  return false;
}

/** Все совпадения глобального regex с защитой от зацикливания. */
function execAll(text, re) {
  const out = [];
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(text)) !== null) {
    out.push(m);
    if (m.index === re.lastIndex) re.lastIndex += 1;
    if (out.length >= 5000) break;
  }
  re.lastIndex = 0;
  return out;
}

/**
 * Диапазон первой заполненной группы захвата (regex должен иметь флаг `d`).
 * Для `"value"`/`'value'`/`value`-альтернатив группа и есть значение без кавычек.
 */
function capturedValueSpan(m) {
  if (!m.indices) return null;
  for (let i = 1; i < m.indices.length; i += 1) {
    const idx = m.indices[i];
    if (!idx) continue;
    if (idx[1] <= idx[0]) return null;
    return { start: idx[0], end: idx[1] };
  }
  return null;
}

/** Есть ли недалеко от значения контекст key/token/secret/api и т.п. */
function hasSecretContext(text, start, end, before = 40, after = 24) {
  const left = text.slice(Math.max(0, start - before), start);
  const right = text.slice(end, Math.min(text.length, end + after));
  return CONTEXT_RE.test(left) || CONTEXT_RE.test(right);
}

/**
 * Финальная фильтрация спанов: границы, пустые значения, плейсхолдеры, заглушки,
 * пересечения внутри самого детектора (оставляем первое, т.е. более специфичное правило).
 */
function sanitize(text, spans) {
  const ranges = spans.length > 0 ? placeholderRanges(text) : [];
  const accepted = [];
  for (const raw of spans) {
    if (!raw || !Number.isInteger(raw.start) || !Number.isInteger(raw.end)) continue;
    let start = raw.start;
    let end = raw.end;
    if (start < 0) start = 0;
    if (end > text.length) end = text.length;
    if (end <= start) continue;
    const value = text.slice(start, end);
    if (!value.trim()) continue;
    if (overlapsAny(start, end, ranges)) continue;
    const rule = String(raw.rule ?? 'rule');
    if (!STUB_EXEMPT_RULES.has(rule) && isStubValue(value)) continue;
    if (accepted.some((other) => start < other.end && other.start < end)) continue;
    accepted.push({ start, end, rule });
  }
  accepted.sort((a, b) => a.start - b.start || a.end - b.end);
  return accepted;
}

function safeDetect(fn) {
  return (text) => {
    try {
      if (typeof text !== 'string' || text.length === 0) return [];
      return fn(text);
    } catch {
      return [];
    }
  };
}

// ---------------------------------------------------------------------------
// APIKEY: структурные ключи + generic high-entropy при контексте
// ---------------------------------------------------------------------------

const APIKEY_RULES = [
  { rule: 'anthropic-key', re: /(?<![A-Za-z0-9_-])sk-ant-[A-Za-z0-9_-]{10,}/g },
  { rule: 'openrouter-key', re: /(?<![A-Za-z0-9_-])sk-or-[A-Za-z0-9_-]{20,}/g },
  { rule: 'openai-key', re: /(?<![A-Za-z0-9_-])sk-(?!ant-|or-)(?:proj-)?[A-Za-z0-9_-]{20,}/g },
  { rule: 'github-token', re: /(?<![A-Za-z0-9_])(?:ghp|gho|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}/g },
  { rule: 'aws-access-key', re: /(?<![A-Za-z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Za-z0-9])/g },
  { rule: 'google-api-key', re: /(?<![A-Za-z0-9_-])AIza[0-9A-Za-z_-]{35}(?![A-Za-z0-9_-])/g },
  { rule: 'slack-token', re: /(?<![A-Za-z0-9_-])xox[baprs]-[A-Za-z0-9-]{10,}/g },
  { rule: 'gitlab-token', re: /(?<![A-Za-z0-9_-])glpat-[A-Za-z0-9_-]{20,}/g },
  { rule: 'npm-token', re: /(?<![A-Za-z0-9_])npm_[A-Za-z0-9]{36}(?![A-Za-z0-9])/g },
  { rule: 'pypi-token', re: /(?<![A-Za-z0-9_-])pypi-[A-Za-z0-9_-]{30,}/g },
  { rule: 'stripe-key', re: /(?<![A-Za-z0-9_])(?:sk_live_|sk_test_|rk_live_)[A-Za-z0-9]{16,}/g },
  { rule: 'telegram-bot-token', re: /(?<![0-9])\d{8,10}:[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])/g },
  { rule: 'twilio-key', re: /(?<![A-Za-z0-9])SK[0-9a-fA-F]{32}(?![A-Za-z0-9])/g },
  { rule: 'huggingface-token', re: /(?<![A-Za-z0-9_])hf_[A-Za-z0-9]{20,}/g },
];

const GENERIC_RE = /(?<![A-Za-z0-9_+/=])([A-Za-z0-9_-]{32,})(?![A-Za-z0-9_+/=])/g;

function isGenericCandidate(text, m) {
  const value = m[1];
  if (!/[0-9]/.test(value) || !/[A-Za-z]/.test(value)) return false;
  // Чистый hex — вотчина SECRET (hex при контексте), не generic.
  if (/^[0-9a-fA-F]+$/.test(value)) return false;
  if (new Set(value).size < 12) return false;
  if (value.startsWith('eyJ')) return false;
  const start = m.index;
  const end = m.index + value.length;
  const before = start > 0 ? text[start - 1] : '';
  const after = end < text.length ? text[end] : '';
  // Не матчим сегмент JWT (base64url через точку).
  if (before === '.') return false;
  if (after === '.' && /[A-Za-z0-9_-]/.test(text[end + 1] ?? '')) return false;
  return hasSecretContext(text, start, end);
}

function detectApiKeys(text) {
  const spans = [];
  for (const { rule, re } of APIKEY_RULES) {
    for (const m of execAll(text, re)) {
      spans.push({ start: m.index, end: m.index + m[0].length, rule });
    }
  }
  for (const m of execAll(text, GENERIC_RE)) {
    if (!isGenericCandidate(text, m)) continue;
    spans.push({ start: m.index, end: m.index + m[1].length, rule: 'generic-high-entropy' });
  }
  return sanitize(text, spans);
}

// ---------------------------------------------------------------------------
// TOKEN: JWT, Bearer
// ---------------------------------------------------------------------------

const JWT_RE = /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{7,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}(?![A-Za-z0-9_-])/g;
const BEARER_RE = /(?<![A-Za-z0-9])Bearer[ \t]+([A-Za-z0-9._~+/=_-]{16,})/gid;

function detectTokens(text) {
  const spans = [];
  for (const m of execAll(text, JWT_RE)) {
    spans.push({ start: m.index, end: m.index + m[0].length, rule: 'jwt' });
  }
  for (const m of execAll(text, BEARER_RE)) {
    const span = capturedValueSpan(m);
    if (!span || span.end - span.start < 16) continue;
    spans.push({ ...span, rule: 'bearer-token' });
  }
  return sanitize(text, spans);
}

// ---------------------------------------------------------------------------
// PASSWORD: URL-креды (маскируется только пароль), password=/passwd=, пароль:
// ---------------------------------------------------------------------------

const URL_CREDS_RE = /(?<![A-Za-z0-9+.-])([A-Za-z][A-Za-z0-9+.-]*):\/\/([^\s:@/?#]+):([^\s:@/?#]{8,})@(?=[A-Za-z0-9])/g;

const VALUE_PATTERN =
  '(?:"([^"\\r\\n]{8,})"|\'([^\'\\r\\n]{8,})\'|([^\\s"\'`;&,]+))';

const PASSWORD_EQ_RE = new RegExp(
  `(?<![A-Za-z0-9_])(?:[A-Za-z0-9]+[_-])*(?:password|passwd)["']?[ \\t]*[:=][ \\t]*${VALUE_PATTERN}`,
  'gid',
);
const PGPASSWORD_RE = new RegExp(
  `(?<![A-Za-z0-9_])PGPASSWORD["']?[ \\t]*[:=][ \\t]*${VALUE_PATTERN}`,
  'gid',
);
const PASSWORD_RU_RE = new RegExp(
  `(?<![А-Яа-яЁёA-Za-z0-9_])пароль["']?[ \\t]*[:=][ \\t]*${VALUE_PATTERN}`,
  'gid',
);

function detectPasswords(text) {
  const spans = [];
  for (const m of execAll(text, URL_CREDS_RE)) {
    const at = m[0].lastIndexOf('@');
    if (at < 0) continue;
    const colon = m[0].lastIndexOf(':', at);
    if (colon < 0) continue;
    const start = m.index + colon + 1;
    const end = m.index + at;
    if (end - start < MIN_VALUE_LENGTH) continue;
    spans.push({ start, end, rule: 'url-credentials' });
  }
  const rules = [
    [PASSWORD_EQ_RE, 'password-equals'],
    [PGPASSWORD_RE, 'pgpassword-equals'],
    [PASSWORD_RU_RE, 'password-ru'],
  ];
  for (const [re, rule] of rules) {
    for (const m of execAll(text, re)) {
      const span = capturedValueSpan(m);
      if (!span || span.end - span.start < MIN_VALUE_LENGTH) continue;
      spans.push({ ...span, rule });
    }
  }
  return sanitize(text, spans);
}

// ---------------------------------------------------------------------------
// PRIVATEKEY: PEM-блок и обрезанный PEM (BEGIN + base64 без END)
// ---------------------------------------------------------------------------

const PEM_BLOCK_RE = /-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----[\s\S]*?-----END (?:[A-Z0-9]+ )?PRIVATE KEY-----/g;
const PEM_BEGIN_RE = /-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----/g;

function detectPrivateKeys(text) {
  const spans = [];
  for (const m of execAll(text, PEM_BLOCK_RE)) {
    spans.push({ start: m.index, end: m.index + m[0].length, rule: 'private-key-pem' });
  }
  for (const m of execAll(text, PEM_BEGIN_RE)) {
    if (spans.some((span) => m.index >= span.start && m.index < span.end)) continue;
    const begin = m.index;
    const bodyStart = m.index + m[0].length;
    const rest = text.slice(bodyStart);
    // Тело обрезанного ключа заканчивается на пустой строке (или конце текста).
    const blank = rest.search(/\n[ \t]*\r?\n/);
    const segment = blank === -1 ? rest : rest.slice(0, blank);
    const compact = segment.replace(/\s+/g, '');
    if (!/[A-Za-z0-9+/=]{64,}/.test(compact)) continue;
    let end = bodyStart + segment.replace(/\s+$/, '').length;
    if (end <= bodyStart) continue;
    spans.push({ start: begin, end, rule: 'private-key-truncated' });
  }
  return sanitize(text, spans);
}

// ---------------------------------------------------------------------------
// SECRET: api_key=/secret=/token=, hex 32/64 при контексте, base64 >= 24 при контексте,
//         Authorization: Basic <base64>
// ---------------------------------------------------------------------------

const BASIC_AUTH_RE = /(?<![A-Za-z0-9_-])Authorization[ \t]*:[ \t]*Basic[ \t]+([A-Za-z0-9+/=]{8,})/gid;
const SECRET_KV_RE = new RegExp(
  `(?<![A-Za-z0-9_])(?:api[_-]?key|apikey|client[_-]?secret|access[_-]?token|refresh[_-]?token|auth[_-]?token|secret|token)["']?[ \\t]*[:=][ \\t]*${VALUE_PATTERN}`,
  'gid',
);
const HEX_RE = /(?<![0-9A-Za-z])([0-9a-fA-F]{64}|[0-9a-fA-F]{32})(?![0-9A-Za-z])/gd;
const BASE64_RE = /(?<![A-Za-z0-9+/=])([A-Za-z0-9+/]{24,}={0,2})(?![A-Za-z0-9+/=])/gd;

function detectSecrets(text) {
  const spans = [];
  for (const m of execAll(text, BASIC_AUTH_RE)) {
    const span = capturedValueSpan(m);
    if (!span || span.end - span.start < MIN_VALUE_LENGTH) continue;
    spans.push({ ...span, rule: 'authorization-basic' });
  }
  for (const m of execAll(text, SECRET_KV_RE)) {
    const span = capturedValueSpan(m);
    if (!span || span.end - span.start < MIN_VALUE_LENGTH) continue;
    spans.push({ ...span, rule: 'secret-key-value' });
  }
  for (const m of execAll(text, HEX_RE)) {
    const span = capturedValueSpan(m);
    if (!span) continue;
    if (!hasSecretContext(text, span.start, span.end)) continue;
    spans.push({ ...span, rule: 'hex-secret' });
  }
  for (const m of execAll(text, BASE64_RE)) {
    const span = capturedValueSpan(m);
    if (!span) continue;
    const value = text.slice(span.start, span.end);
    if (value.length < 24) continue;
    if (!/[0-9]/.test(value) || !/[A-Za-z]/.test(value)) continue;
    if (new Set(value.replace(/=+$/, '')).size < 12) continue;
    if (!hasSecretContext(text, span.start, span.end)) continue;
    spans.push({ ...span, rule: 'base64-secret' });
  }
  return sanitize(text, spans);
}

// ---------------------------------------------------------------------------
// COOKIE: Cookie:/Set-Cookie:, известные имена сессионных cookie
// ---------------------------------------------------------------------------

const COOKIE_HEADER_RE = /(?<![A-Za-z0-9_-])(?:set-cookie|cookie)[ \t]*:[ \t]*([^\r\n]+)/gid;
const COOKIE_PAIR_RE = /([A-Za-z0-9_.$-]+)=("[^"]*"|[^;\s,]+)/g;
const COOKIE_NAMES = new Set(['jsessionid', 'phpsessid', 'bduss', 'sessionid', '_session_id']);

function detectCookies(text) {
  const spans = [];
  for (const m of execAll(text, COOKIE_HEADER_RE)) {
    const headerSpan = m.indices && m.indices[1];
    if (!headerSpan) continue;
    const header = text.slice(headerSpan[0], headerSpan[1]);
    for (const pair of execAll(header, COOKIE_PAIR_RE)) {
      const name = pair[1];
      if (!COOKIE_NAMES.has(name.toLowerCase())) continue;
      let value = pair[2];
      let offset = pair[0].indexOf('=') + 1;
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
        offset += 1;
      }
      if (value.length < MIN_VALUE_LENGTH) continue;
      const start = headerSpan[0] + pair.index + offset;
      spans.push({ start, end: start + value.length, rule: 'cookie-known-name' });
    }
  }
  return sanitize(text, spans);
}

// ---------------------------------------------------------------------------
// Экспорт
// ---------------------------------------------------------------------------

export const detectors = [
  { id: 'secrets.api-keys', category: 'APIKEY', detect: safeDetect(detectApiKeys) },
  { id: 'secrets.tokens', category: 'TOKEN', detect: safeDetect(detectTokens) },
  { id: 'secrets.passwords', category: 'PASSWORD', detect: safeDetect(detectPasswords) },
  { id: 'secrets.private-keys', category: 'PRIVATEKEY', detect: safeDetect(detectPrivateKeys) },
  { id: 'secrets.secrets', category: 'SECRET', detect: safeDetect(detectSecrets) },
  { id: 'secrets.cookies', category: 'COOKIE', detect: safeDetect(detectCookies) },
];

export default detectors;
