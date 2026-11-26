/**
 * Детекторы ПДн РФ: СНИЛС, ИНН, ОГРН/ОГРНИП, КПП, БИК, р/с, паспорт, ОМС, телефон,
 * e-mail, карта, дата рождения, адрес, ФИО.
 *
 * Владелец: detector-ru. Контракт — DESIGN.md: `export const detectors = [...]`,
 * каждый детектор { id, category, priority?, detect(text) -> [{start,end,rule}] }.
 *
 * Общие принципы:
 * - detect — чистая функция (единственное «состояние» — однозначный memo последнего
 *   текста для маскировки плейсхолдеров и скомпилированных регулярках; на результат
 *   не влияет). Ничего не бросает: битый/пустой/огромный текст → [] или частичные спаны.
 * - Индексы — UTF-16, как String.prototype.slice.
 * - Возвращаются только валидные значения: контрольные суммы СНИЛС/ИНН/ОГРН/ОГРНИП,
 *   алгоритм ЦБ для р/с по БИК, Луна для карт, календарная дата, формат+контекст.
 * - Совпадения внутри уже существующих плейсхолдеров [[CAT_hex]] исключаются:
 *   для сканирования берётся копия текста той же длины, где байты плейсхолдеров
 *   заменены на '\u0001' (см. scanCopy).
 *
 * Известные FP-риски (сознательный компромисс, приоритеты категорий низкие,
 * маскирование обратимо):
 * - KPP/BIK/OMS/PASSPORT/BIRTHDATE/ADDRESS детектируются только при контексте,
 *   поэтому контекстное слово в обычном тексте может «подтянуть» число.
 * - ADDRESS-улица: метки «д.», «кв.» встречаются и в бытовом тексте («дом 5»),
 *   поэтому возможен ложный спан; зато адрес собирается в ОДИН спан (см. mergeAddressSpans).
 * - FIO — эвристика: 3 слова с заглавной + эвристика фамилии/отчества (иначе
 *   «Новый Год Праздник» тоже стал бы ФИО); 2 слова — только при контексте.
 *   Инициалы, ЗАГЛАВНЫЕ ФИО и нерусские имена не покрываются.
 * - PHONE требует префикс +7/7/8 и ровно 10 цифр после него; городские номера
 *   без кода страны, внутренние добавочные и «доб. 123» не детектируются.
 */

import { findPlaceholders } from '../core/placeholder.mjs';

/** Заглушка вместо байтов плейсхолдера при сканировании (длина сохраняется). */
const SCAN_SENTINEL = '\u0001';

/* ------------------------------------------------------------------ */
/* Защита плейсхолдеров                                                */
/* ------------------------------------------------------------------ */

let scanCacheInput = '';
let scanCacheOutput = '';

/**
 * Копия текста для регулярных выражений: символы существующих плейсхолдеров
 * [[CAT_hex]] заменены на '\u0001'. Длина строки и все индексы сохраняются,
 * поэтому спаны можно возвращать как есть. Memo на один последний текст:
 * агрегатор вызывает детекторы последовательно на одной и той же строке.
 */
function scanCopy(text) {
  if (text.indexOf('[[') === -1) return text;
  if (scanCacheInput === text) return scanCacheOutput;
  const placeholders = findPlaceholders(text);
  let output = text;
  if (placeholders.length > 0) {
    const chunks = [];
    let cursor = 0;
    for (const placeholder of placeholders) {
      chunks.push(text.slice(cursor, placeholder.start));
      chunks.push(SCAN_SENTINEL.repeat(placeholder.end - placeholder.start));
      cursor = placeholder.end;
    }
    chunks.push(text.slice(cursor));
    output = chunks.join('');
  }
  scanCacheInput = text;
  scanCacheOutput = output;
  return output;
}

/* ------------------------------------------------------------------ */
/* Мелкие помощники                                                    */
/* ------------------------------------------------------------------ */

function digitsOnly(value) {
  return value.replace(/\D/g, '');
}

/** Все цифры одинаковые (00000000000, 11111111111, ...). Такие значения не ПДн. */
function allSameDigits(value) {
  return /^(\d)\1+$/.test(value);
}

/** Контекст в окне [start - before, end + after]. */
function hasContext(scan, start, end, re, before = 40, after = 40) {
  const from = Math.max(0, start - before);
  const to = Math.min(scan.length, end + after);
  return re.test(scan.slice(from, to));
}

function luhnValid(digits) {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = digits.charCodeAt(i) - 48;
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}

/* ------------------------------------------------------------------ */
/* Валидаторы контрольных сумм                                         */
/* ------------------------------------------------------------------ */

/**
 * СНИЛС: 11 цифр, контрольное число — сумма первых 9 цифр с весами 9..1.
 * <100 → КЧ = сумма; 100/101 → 00; иначе сумма % 101, 100/101 → 00.
 */
export function validateSnils(value) {
  const digits = digitsOnly(value);
  if (!/^\d{11}$/.test(digits)) return false;
  if (allSameDigits(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i += 1) sum += Number(digits[i]) * (9 - i);
  let control;
  if (sum < 100) {
    control = sum;
  } else if (sum === 100 || sum === 101) {
    control = 0;
  } else {
    control = sum % 101;
    if (control === 100 || control === 101) control = 0;
  }
  return Number(digits.slice(9)) === control;
}

const INN10_WEIGHTS = Object.freeze([2, 4, 10, 3, 5, 9, 4, 6, 8]);
const INN11_WEIGHTS = Object.freeze([7, 2, 4, 10, 3, 5, 9, 4, 6, 8]);
const INN12_WEIGHTS = Object.freeze([3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8]);

function weightedSum(digits, weights) {
  let sum = 0;
  for (let i = 0; i < weights.length; i += 1) sum += Number(digits[i]) * weights[i];
  return sum;
}

/** ИНН: 10 цифр (один контрольный разряд) или 12 цифр (два контрольных разряда). */
export function validateInn(value) {
  const digits = digitsOnly(value);
  if (allSameDigits(digits)) return false;
  if (/^\d{10}$/.test(digits)) {
    return weightedSum(digits, INN10_WEIGHTS) % 11 % 10 === Number(digits[9]);
  }
  if (/^\d{12}$/.test(digits)) {
    if (weightedSum(digits, INN11_WEIGHTS) % 11 % 10 !== Number(digits[10])) return false;
    return weightedSum(digits, INN12_WEIGHTS) % 11 % 10 === Number(digits[11]);
  }
  return false;
}

/** ОГРН: 13 цифр, (первые 12) % 11 % 10 == 13-я цифра. */
export function validateOgrn(value) {
  const digits = digitsOnly(value);
  if (!/^\d{13}$/.test(digits) || allSameDigits(digits)) return false;
  return Number(digits.slice(0, 12)) % 11 % 10 === Number(digits[12]);
}

/** ОГРНИП: 15 цифр, (первые 14) % 13 % 10 == 15-я цифра. */
export function validateOgrnip(value) {
  const digits = digitsOnly(value);
  if (!/^\d{15}$/.test(digits) || allSameDigits(digits)) return false;
  return Number(digits.slice(0, 14)) % 13 % 10 === Number(digits[14]);
}

/**
 * Расчётный счёт по ключу БИК (алгоритм ЦБ РФ): 23 цифры = 3 последние цифры БИК
 * + 20 цифр счёта, веса 7,1,3 по кругу; сумма должна делиться на 10.
 */
export function validateAccountKey(bik, account) {
  const accountDigits = digitsOnly(account);
  const bikDigits = digitsOnly(bik);
  if (!/^\d{20}$/.test(accountDigits) || !/^\d{9}$/.test(bikDigits)) return false;
  const value = `${bikDigits.slice(-3)}${accountDigits}`;
  let sum = 0;
  for (let i = 0; i < 23; i += 1) sum += Number(value[i]) * [7, 1, 3][i % 3];
  return sum % 10 === 0;
}

/** Карта: 13–19 цифр, реальный IIN-префикс (2/3/4/5/6), не все одинаковые, Луна. */
export function validateCard(value) {
  const digits = digitsOnly(value);
  if (!/^\d{13,19}$/.test(digits)) return false;
  if (!'23456'.includes(digits[0])) return false;
  if (allSameDigits(digits)) return false;
  return luhnValid(digits);
}

/** Практичная проверка структуры e-mail (локальная часть + домен + TLD). */
export function validateEmail(value) {
  if (value.length > 254) return false;
  const at = value.indexOf('@');
  if (at <= 0 || at !== value.lastIndexOf('@')) return false;
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  if (local.length > 64) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (domain.length === 0 || domain.includes('..') || domain.startsWith('.') || domain.endsWith('.')) return false;
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  for (const label of labels) {
    if (!label || label.length > 63) return false;
    if (label.startsWith('-') || label.endsWith('-')) return false;
  }
  return /^[\p{L}]{2,24}$/u.test(labels[labels.length - 1]);
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

const DAYS_IN_MONTH = Object.freeze([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);

/** Календарная дата + правдоподобный год рождения 1900..2015. */
function isValidBirthDate(day, month, year) {
  if (year < 1900 || year > 2015) return false;
  if (month < 1 || month > 12) return false;
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day >= 1 && day <= limit;
}

/* ------------------------------------------------------------------ */
/* Регулярные выражения детекторов                                     */
/* ------------------------------------------------------------------ */

// Одиннадцать цифр; допускаются разделители формата «112-233-445 95».
const SNILS_RE = /(?<!\d)(?:\d{3}-\d{3}-\d{3}[ -]\d{2}|\d{11})(?!\d)/g;

const INN_RE = /(?<!\d)(?:\d{12}|\d{10})(?!\d)/g;
const OGRN_RE = /(?<!\d)\d{13}(?!\d)/g;
const OGRNIP_RE = /(?<!\d)\d{15}(?!\d)/g;

const KPP_RE = /(?<![\p{L}\p{N}])\d{4}[0-9A-Z]{2}\d{3}(?![\p{L}\p{N}])/gu;
const KPP_CONTEXT_RE = /кпп/i;

const BIK_RE = /(?<!\d)04\d{7}(?!\d)/g;
const BIK_CONTEXT_RE = /бик/i;

const ACCOUNT_RE = /(?<!\d)\d{20}(?!\d)/g;
const ACCOUNT_BIK_RE = /(?<!\d)04\d{7}(?!\d)/g;
const ACCOUNT_CONTEXT_RE = /(?:р\/с|расч[её]тн\w*\s+сч[её]т|сч[её]т|счет)/i;

const PASSPORT_RE = /(?<!\d)(\d{4})[ -](\d{6})(?!\d)/g;
const PASSPORT_CONTEXT_RE = /(?:паспорт|серия|номер|выдан)/i;

const OMS_RE = /(?<!\d)\d{16}(?!\d)/g;
const OMS_CONTEXT_RE = /(?:полис|омс|медицинск)/i;

// +7 / 8 / 7, затем 10 цифр с любыми пробелами, дефисами и скобками.
const PHONE_RE = /(?<![\d\p{L}_])(?:\+7|8|7)[\s-]?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}(?![\d\p{L}])/gu;

const EMAIL_RE = /(?<![\p{L}\p{N}._%+@-])[\p{L}\p{N}_%+-][\p{L}\p{N}._%+-]*@(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,60}[\p{L}\p{N}])?\.)+[\p{L}]{2,24}(?![\p{L}\p{N}@-])/gu;

// 13–19 цифр, пробелы/дефисы между ними; точный диапазон проверяет validateCard.
const CARD_RE = /(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g;

// dd.mm.yyyy (точка/слэш) и yyyy-mm-dd.
const BIRTHDATE_RE = /(?<!\d)(?:(\d{2})[./](\d{2})[./](\d{4})|(\d{4})-(\d{2})-(\d{2}))(?!\d)/g;
const BIRTHDATE_CONTEXT_RE = /(?:дата\s+рождения|родил(?:ся|ась)|г\.?\s*р\.|д\.?\s*р\.)/i;

// Индекс РФ: 6 цифр только рядом со словом «индекс/почтовый».
const POSTAL_RE = /(?<!\d)\d{6}(?!\d)/g;
const POSTAL_CONTEXT_RE = /(?:индекс|почтов)/i;

// Метки адреса: с точкой — слитно, без точки — через пробел.
const STREET_LABEL_RE = /(?<![\p{L}])(?:(?:ул\.|пер\.|пл\.|наб\.|ш\.|д\.|кв\.|корп\.|стр\.|пр-т)\s*|(?:улица|проспект|переулок|площадь|набережная|шоссе|дом|квартира|корпус|строение)\s+)/giu;
// Значение для «д./кв./дом/...»: номер с необязательной буквой/дробью.
const HOUSE_VALUE_RE = /^(\d{1,4}[А-ЯЁа-яёA-Za-z]?(?:\s*[/-]\s*\d{1,3})?)/u;
// Значение для улицы: 1–2 слова с заглавной (или «8 Марта»).
const STREET_VALUE_RE = /^((?:\d{1,3}\s+)?[А-ЯЁA-Z][\p{L}\p{N}.'-]*(?:\s+[А-ЯЁA-Z][\p{L}\p{N}.'-]*){0,1})/u;

// ФИО: слово с заглавной, 3 слова — безусловно, 2 — при контексте.
const FIO_WORD = '[А-ЯЁ][а-яё]+(?:-[А-ЯЁ][а-яё]+)?';
const FIO3_RE = new RegExp(`(?<![А-Яа-яЁё-])${FIO_WORD}(?:\\s+${FIO_WORD}){2}(?![А-Яа-яЁё-])`, 'gu');
const FIO2_RE = new RegExp(`(?<![А-Яа-яЁё-])${FIO_WORD}\\s+${FIO_WORD}(?![А-Яа-яЁё-])`, 'gu');
const FIO_CONTEXT_RE = /(?:фио|гр\.|гражданин|гражданка)/i;
// Слова, которые не бывают ФИО (география, месяцы, дни недели, праздники).
const FIO_STOP_PREFIXES = Object.freeze([
  'российск', 'федерац', 'москв', 'московск', 'ленинград', 'петербург', 'санкт',
  'област', 'красн', 'площад', 'проспект', 'улиц', 'переулок', 'набережн',
  'шоссе', 'город', 'посел', 'деревн', 'республик', 'район', 'край',
  'январ', 'феврал', 'март', 'апрел', 'июн', 'июл', 'август', 'сентябр',
  'октябр', 'ноябр', 'декабр', 'понедельник', 'вторник', 'сред', 'четверг',
  'пятниц', 'суббот', 'воскресен', 'новый', 'велик', 'отечествен', 'война', 'год',
]);
const FIO_NAME_SUFFIXES = Object.freeze([
  'ов', 'ев', 'ёв', 'ин', 'ын', 'ский', 'цкий', 'ая', 'яя', 'ко', 'ук', 'юк',
  'ян', 'дзе', 'швили', 'ич', 'овна', 'евна', 'ична', 'инична',
]);

function isFioStopWord(token) {
  const lower = token.toLowerCase();
  return FIO_STOP_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

function looksLikeFio(tokens) {
  return tokens.some((token) => {
    const lower = token.toLowerCase();
    return FIO_NAME_SUFFIXES.some((suffix) => lower.endsWith(suffix));
  });
}

/* ------------------------------------------------------------------ */
/* Вспомогательные поиски                                              */
/* ------------------------------------------------------------------ */

/** Все 9-значные БИК (04…) в окне ±200 символов вокруг счёта. */
function nearbyBikCandidates(scan, start, end) {
  const from = Math.max(0, start - 200);
  const to = Math.min(scan.length, end + 200);
  const windowText = scan.slice(from, to);
  const found = [];
  ACCOUNT_BIK_RE.lastIndex = 0;
  let match;
  while ((match = ACCOUNT_BIK_RE.exec(windowText)) !== null) found.push(match[0]);
  return found;
}

/**
 * Спаны адреса: метка + значение; соседние метки одного адреса («ул. Ленина,
 * д. 5, кв. 12») склеиваются в ОДИН спан, если между ними только пробелы/знаки.
 */
function mergeAddressSpans(scan, anchors) {
  const sorted = [...anchors].sort((a, b) => a.start - b.start);
  const merged = [];
  for (const span of sorted) {
    const previous = merged[merged.length - 1];
    if (previous && span.start < previous.end) {
      previous.end = Math.max(previous.end, span.end);
      continue;
    }
    if (previous && span.start - previous.end <= 30) {
      const gap = scan.slice(previous.end, span.start);
      if (/^[\s,.;]*$/.test(gap)) {
        previous.end = span.end;
        continue;
      }
    }
    merged.push({ start: span.start, end: span.end });
  }
  return merged;
}

/* ------------------------------------------------------------------ */
/* Детекторы                                                           */
/* ------------------------------------------------------------------ */

const snils = {
  id: 'ru.snils',
  category: 'SNILS',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 11) return spans;
    const scan = scanCopy(text);
    SNILS_RE.lastIndex = 0;
    let match;
    while ((match = SNILS_RE.exec(scan)) !== null) {
      if (!validateSnils(match[0])) continue;
      spans.push({ start: match.index, end: match.index + match[0].length, rule: 'snils-checksum' });
    }
    return spans;
  },
};

const inn = {
  id: 'ru.inn',
  category: 'INN',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 10) return spans;
    const scan = scanCopy(text);
    INN_RE.lastIndex = 0;
    let match;
    while ((match = INN_RE.exec(scan)) !== null) {
      if (!validateInn(match[0])) continue;
      const rule = digitsOnly(match[0]).length === 12 ? 'inn12-checksum' : 'inn10-checksum';
      spans.push({ start: match.index, end: match.index + match[0].length, rule });
    }
    return spans;
  },
};

const ogrn = {
  id: 'ru.ogrn',
  category: 'OGRN',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 13) return spans;
    const scan = scanCopy(text);
    OGRN_RE.lastIndex = 0;
    let match;
    while ((match = OGRN_RE.exec(scan)) !== null) {
      if (!validateOgrn(match[0])) continue;
      spans.push({ start: match.index, end: match.index + match[0].length, rule: 'ogrn-checksum' });
    }
    return spans;
  },
};

const ogrnip = {
  id: 'ru.ogrnip',
  category: 'OGRNIP',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 15) return spans;
    const scan = scanCopy(text);
    OGRNIP_RE.lastIndex = 0;
    let match;
    while ((match = OGRNIP_RE.exec(scan)) !== null) {
      if (!validateOgrnip(match[0])) continue;
      spans.push({ start: match.index, end: match.index + match[0].length, rule: 'ogrnip-checksum' });
    }
    return spans;
  },
};

const kpp = {
  id: 'ru.kpp',
  category: 'KPP',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 9) return spans;
    const scan = scanCopy(text);
    KPP_RE.lastIndex = 0;
    let match;
    while ((match = KPP_RE.exec(scan)) !== null) {
      const end = match.index + match[0].length;
      if (!hasContext(scan, match.index, end, KPP_CONTEXT_RE, 40, 40)) continue;
      spans.push({ start: match.index, end, rule: 'kpp-context' });
    }
    return spans;
  },
};

const bik = {
  id: 'ru.bik',
  category: 'BIK',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 9) return spans;
    const scan = scanCopy(text);
    BIK_RE.lastIndex = 0;
    let match;
    while ((match = BIK_RE.exec(scan)) !== null) {
      const end = match.index + match[0].length;
      if (!hasContext(scan, match.index, end, BIK_CONTEXT_RE, 40, 40)) continue;
      spans.push({ start: match.index, end, rule: 'bik-context' });
    }
    return spans;
  },
};

const account = {
  id: 'ru.account',
  category: 'ACCOUNT',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 20) return spans;
    const scan = scanCopy(text);
    ACCOUNT_RE.lastIndex = 0;
    let match;
    while ((match = ACCOUNT_RE.exec(scan)) !== null) {
      const value = match[0];
      if (allSameDigits(value)) continue;
      const end = match.index + value.length;
      const candidates = nearbyBikCandidates(scan, match.index, end);
      if (candidates.length > 0) {
        // БИК рядом — обязательна проверка контрольного разряда по ключу БИК.
        if (!candidates.some((candidate) => validateAccountKey(candidate, value))) continue;
        spans.push({ start: match.index, end, rule: 'account-bik-key' });
        continue;
      }
      // БИК нет — только при контексте «р/с / расчётный счёт / счёт».
      if (!hasContext(scan, match.index, end, ACCOUNT_CONTEXT_RE, 80, 20)) continue;
      spans.push({ start: match.index, end, rule: 'account-context' });
    }
    return spans;
  },
};

const passport = {
  id: 'ru.passport',
  category: 'PASSPORT',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 10) return spans;
    const scan = scanCopy(text);
    PASSPORT_RE.lastIndex = 0;
    let match;
    while ((match = PASSPORT_RE.exec(scan)) !== null) {
      const series = match[1];
      // Серия «0000» невалидна, «00xx» — резерв (не выдаётся).
      if (series === '0000' || series.startsWith('00')) continue;
      const end = match.index + match[0].length;
      if (!hasContext(scan, match.index, end, PASSPORT_CONTEXT_RE, 60, 60)) continue;
      spans.push({ start: match.index, end, rule: 'passport-context' });
    }
    return spans;
  },
};

const oms = {
  id: 'ru.oms',
  category: 'OMS',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 16) return spans;
    const scan = scanCopy(text);
    OMS_RE.lastIndex = 0;
    let match;
    while ((match = OMS_RE.exec(scan)) !== null) {
      if (allSameDigits(match[0])) continue;
      const end = match.index + match[0].length;
      if (!hasContext(scan, match.index, end, OMS_CONTEXT_RE, 60, 60)) continue;
      spans.push({ start: match.index, end, rule: 'oms-context' });
    }
    return spans;
  },
};

const phone = {
  id: 'ru.phone',
  category: 'PHONE',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 11) return spans;
    const scan = scanCopy(text);
    PHONE_RE.lastIndex = 0;
    let match;
    while ((match = PHONE_RE.exec(scan)) !== null) {
      const digits = digitsOnly(match[0]);
      // Ровно 11 цифр, первая 7/8 (нормализация), не «88888888888».
      if (digits.length !== 11 || !/^[78]/.test(digits) || allSameDigits(digits)) continue;
      spans.push({ start: match.index, end: match.index + match[0].length, rule: 'phone-normalized' });
    }
    return spans;
  },
};

const email = {
  id: 'ru.email',
  category: 'EMAIL',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 6 || !text.includes('@')) return spans;
    const scan = scanCopy(text);
    EMAIL_RE.lastIndex = 0;
    let match;
    while ((match = EMAIL_RE.exec(scan)) !== null) {
      if (!validateEmail(match[0])) continue;
      spans.push({ start: match.index, end: match.index + match[0].length, rule: 'email-syntax' });
    }
    return spans;
  },
};

const card = {
  id: 'ru.card',
  category: 'CARD',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 13) return spans;
    const scan = scanCopy(text);
    CARD_RE.lastIndex = 0;
    let match;
    while ((match = CARD_RE.exec(scan)) !== null) {
      if (!validateCard(match[0])) continue;
      spans.push({ start: match.index, end: match.index + match[0].length, rule: 'card-luhn' });
    }
    return spans;
  },
};

const birthdate = {
  id: 'ru.birthdate',
  category: 'BIRTHDATE',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 8) return spans;
    const scan = scanCopy(text);
    BIRTHDATE_RE.lastIndex = 0;
    let match;
    while ((match = BIRTHDATE_RE.exec(scan)) !== null) {
      // dd.mm.yyyy → группы 1,2,3; yyyy-mm-dd → группы 4,5,6 (год, месяц, день).
      const day = Number(match[1] ?? match[6]);
      const month = Number(match[2] ?? match[5]);
      const year = Number(match[3] ?? match[4]);
      if (!isValidBirthDate(day, month, year)) continue;
      const end = match.index + match[0].length;
      if (!hasContext(scan, match.index, end, BIRTHDATE_CONTEXT_RE, 60, 20)) continue;
      spans.push({ start: match.index, end, rule: 'birthdate-context' });
    }
    return spans;
  },
};

const address = {
  id: 'ru.address',
  category: 'ADDRESS',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 6) return spans;
    const scan = scanCopy(text);

    // 1) Почтовый индекс: 6 цифр + контекст «индекс/почтовый».
    POSTAL_RE.lastIndex = 0;
    let match;
    while ((match = POSTAL_RE.exec(scan)) !== null) {
      const value = match[0];
      if (allSameDigits(value)) continue;
      const end = match.index + value.length;
      if (!hasContext(scan, match.index, end, POSTAL_CONTEXT_RE, 40, 40)) continue;
      spans.push({ start: match.index, end, rule: 'address-postal-index' });
    }

    // 2) Улица/дом/квартира: метка + значение, затем склейка в один спан.
    const anchors = [];
    STREET_LABEL_RE.lastIndex = 0;
    while ((match = STREET_LABEL_RE.exec(scan)) !== null) {
      const label = match[0].trim().toLowerCase();
      const isHouse = /^(?:д\.|кв\.|корп\.|стр\.|дом|квартира|корпус|строение)$/.test(label);
      const valueStart = match.index + match[0].length;
      const valueMatch = (isHouse ? HOUSE_VALUE_RE : STREET_VALUE_RE).exec(scan.slice(valueStart));
      if (!valueMatch) continue;
      anchors.push({ start: match.index, end: valueStart + valueMatch[0].length });
    }
    for (const merged of mergeAddressSpans(scan, anchors)) {
      spans.push({ ...merged, rule: 'address-street' });
    }

    // Спаны идут в порядке добавления; агрегатор их отсортирует, но для
    // детерминированности собственных тестов сортируем по start.
    spans.sort((a, b) => a.start - b.start);
    return spans;
  },
};

const fio = {
  id: 'ru.fio',
  category: 'FIO',
  detect(text) {
    const spans = [];
    if (typeof text !== 'string' || text.length < 5) return spans;
    const scan = scanCopy(text);

    // 3 слова: Фамилия Имя Отчество (или Имя Отчество Фамилия).
    FIO3_RE.lastIndex = 0;
    let match;
    while ((match = FIO3_RE.exec(scan)) !== null) {
      const tokens = match[0].split(/\s+/);
      if (tokens.some(isFioStopWord)) continue;
      const end = match.index + match[0].length;
      const contextual = hasContext(scan, match.index, end, FIO_CONTEXT_RE, 40, 40);
      // Эвристика: без контекста требуем фамилие/отчество-подобный суффикс,
      // иначе «Новый Год Праздник» тоже считался бы ФИО.
      if (!contextual && !looksLikeFio(tokens)) continue;
      spans.push({ start: match.index, end, rule: 'fio-three-words' });
    }

    // 2 слова — только при контексте «ФИО / гр. / гражданин(ка)».
    FIO2_RE.lastIndex = 0;
    while ((match = FIO2_RE.exec(scan)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (spans.some((span) => start < span.end && span.start < end)) continue;
      const tokens = match[0].split(/\s+/);
      if (tokens.some(isFioStopWord)) continue;
      if (!hasContext(scan, start, end, FIO_CONTEXT_RE, 60, 20)) continue;
      spans.push({ start, end, rule: 'fio-context-2words' });
    }

    spans.sort((a, b) => a.start - b.start);
    return spans;
  },
};

/* ------------------------------------------------------------------ */
/* Экспорт                                                             */
/* ------------------------------------------------------------------ */

export const detectors = Object.freeze([
  snils,
  inn,
  ogrn,
  ogrnip,
  kpp,
  bik,
  account,
  passport,
  oms,
  phone,
  email,
  card,
  birthdate,
  address,
  fio,
]);

export default detectors;
