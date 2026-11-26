/**
 * Общие константы плагина dsh-ru-pii-guard.
 * Владелец: Lead. Менять только через согласование с transport-dev и plugin-shell.
 */

/** Категории. Строка категории входит в плейсхолдер: [[CAT_ab12cd34]] (только [A-Z]{2,10}). */
export const CATEGORIES = Object.freeze({
  // секреты
  APIKEY: 'APIKEY',
  TOKEN: 'TOKEN',
  PASSWORD: 'PASSWORD',
  PRIVATEKEY: 'PRIVATEKEY',
  SECRET: 'SECRET',
  COOKIE: 'COOKIE',
  // ПДн РФ и общие
  SNILS: 'SNILS',
  INN: 'INN',
  OGRN: 'OGRN',
  OGRNIP: 'OGRNIP',
  KPP: 'KPP',
  BIK: 'BIK',
  ACCOUNT: 'ACCOUNT',
  PASSPORT: 'PASSPORT',
  OMS: 'OMS',
  CARD: 'CARD',
  PHONE: 'PHONE',
  EMAIL: 'EMAIL',
  BIRTHDATE: 'BIRTHDATE',
  ADDRESS: 'ADDRESS',
  FIO: 'FIO',
  TERM: 'TERM',
});

/**
 * Приоритет категорий при пересечении спанов (больше — важнее).
 * Правило: секрет важнее ПДн (лучше перекрыть), валидируемые идентификаторы важнее эвристик.
 */
export const PRIORITY = Object.freeze({
  PRIVATEKEY: 100,
  APIKEY: 92,
  TOKEN: 90,
  PASSWORD: 88,
  SECRET: 86,
  COOKIE: 80,
  SNILS: 70,
  INN: 68,
  OGRN: 66,
  OGRNIP: 66,
  PASSPORT: 64,
  KPP: 60,
  BIK: 58,
  ACCOUNT: 56,
  OMS: 54,
  CARD: 52,
  PHONE: 40,
  EMAIL: 40,
  BIRTHDATE: 30,
  ADDRESS: 24,
  FIO: 20,
  TERM: 10,
});

/** Группа «секреты» → включается/выключается через config.secrets. */
export const SECRET_CATEGORIES = Object.freeze([
  'APIKEY', 'TOKEN', 'PASSWORD', 'PRIVATEKEY', 'SECRET', 'COOKIE',
]);

/** Категория секрета → ключ переключателя в config.secrets. */
export const SECRET_TOGGLES = Object.freeze({
  APIKEY: 'apiKeys',
  TOKEN: 'tokens',
  PASSWORD: 'passwords',
  PRIVATEKEY: 'privateKeys',
  SECRET: 'secrets',
  COOKIE: 'cookies',
});

/** Категории, у которых есть собственный переключатель в config.pii. */
export const PII_TOGGLES = Object.freeze({
  SNILS: 'snils',
  INN: 'inn',
  OGRN: 'ogrn',
  OGRNIP: 'ogrnip',
  KPP: 'kpp',
  BIK: 'bik',
  ACCOUNT: 'account',
  PASSPORT: 'passport',
  OMS: 'oms',
  CARD: 'card',
  PHONE: 'phone',
  EMAIL: 'email',
  BIRTHDATE: 'birthdate',
  ADDRESS: 'address',
  FIO: 'fio',
});
