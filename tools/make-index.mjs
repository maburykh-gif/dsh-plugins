#!/usr/bin/env node
// make-index.mjs — собирает market/index.json (формат 1) для четырёх плагинов.
//
//   node tools/make-index.mjs --repo https://gitlab.com/group/repo --commit <40-hex>
//
// Без --commit берёт HEAD текущего репозитория, без --repo оставляет плейсхолдер.

import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const args = process.argv.slice(2)
function arg(name, fallback) {
  const index = args.indexOf(`--${name}`)
  return index >= 0 ? args[index + 1] : fallback
}

const root = join(import.meta.dirname, '..')

/** Version of a package from its own package.json, so the index never drifts from the code. */
function packageVersion(dir) {
  return JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8')).version
}
const repo = arg('repo', 'https://gitlab.com/YOUR-GROUP/dsh-plugins')
let commit = arg('commit', '')
if (!commit) {
  try {
    commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
  } catch {
    console.error('Не удалось прочитать HEAD: укажите --commit вручную.')
    process.exit(1)
  }
}
if (!/^[0-9a-f]{40}$/.test(commit)) {
  console.error(`Коммит должен быть 40 hex-символов, получено: ${commit}`)
  process.exit(1)
}

const now = Math.floor(Date.now() / 1000)

const index = {
  format: 1,
  title: {
    en: 'DSH plugins: AI hubs, text.ru, privacy and Russian UI',
    ru: 'Плагины DSH: AI-хабы, text.ru, приватность и русский интерфейс',
  },
  description: {
    en: 'Bundles for DeepSeek Harness: model routes for eight AI hubs (AITunnel, Polza.ai, GenAPI, ruGPT, ChadGPT, BotHub, provod.ai, GPTunnel), text.ru uniqueness checks, a reversible Russian PII and secrets masking gateway, a Russian-language pause gate for the composer, and an incognito toggle that keeps new conversations in process memory only.',
    ru: 'Бандлы для DeepSeek Harness: маршруты моделей для восьми AI-хабов (AITunnel, Polza.ai, GenAPI, ruGPT, ChadGPT, BotHub, provod.ai, GPTunnel), проверка уникальности через text.ru, обратимое маскирование ПДн РФ и секретов, русская пауза во время ответа агента и режим инкогнито, который держит новые беседы только в памяти процесса.',
  },
  metadata: {
    categories: {
      ai: { title: { en: 'AI and models', ru: 'ИИ и модели' } },
      seo: { title: { en: 'SEO and content', ru: 'SEO и контент' } },
      ui: { title: { en: 'Interface and usability', ru: 'Интерфейс и удобство' } },
      performance: { title: { en: 'Performance', ru: 'Производительность' } },
      security: { title: { en: 'Security and privacy', ru: 'Безопасность и приватность' } },
      knowledge: { title: { en: 'Memory and knowledge', ru: 'Память и знания' } },
    },
    labels: {
      'needs-api-key': { title: { en: 'Needs an API key', ru: 'Нужен ключ API' } },
      russian: { title: { en: 'Russian-language', ru: 'Для русского языка' } },
    },
    sortKeys: {},
  },
  plugins: [
    {
      name: 'dsh-aitunnel-models',
      title: {
        en: 'AITunnel model routes',
        ru: 'Модели AITunnel',
      },
      description: {
        en: "Adds AITunnel's OpenAI-compatible gateway as five model sections: text, architecture, design, images and video. A settings card links to the AITunnel key page (author referral link, disclosed).",
        ru: 'Подключает шлюз AITunnel пятью разделами моделей: тексты, архитектура, дизайн, изображения и видео. В настройках — карточка со ссылкой на страницу ключа AITunnel (реферальная ссылка автора, с пометкой).',
      },
      author: 'DSH Plugins contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/aitunnel-models' },
      metadata: {
        category: 'ai',
        keywords: ['aitunnel', 'llm', 'models', 'openai-compatible', 'providers'],
        labels: ['needs-api-key'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/aitunnel-models'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/aitunnel-models' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-textru-unique',
      title: {
        en: 'Text.ru uniqueness',
        ru: 'Проверка уникальности text.ru',
      },
      description: {
        en: 'Checks text uniqueness through the text.ru API and returns the score, matching sources and the fragments that need a rewrite.',
        ru: 'Проверяет уникальность через API text.ru и возвращает процент, источники и фрагменты, которые нужно переписать.',
      },
      author: 'DSH Plugins contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/textru-unique' },
      metadata: {
        category: 'seo',
        keywords: ['textru', 'uniqueness', 'antiplagiat', 'seo', 'copywriting'],
        labels: ['needs-api-key', 'russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/textru-unique'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/textru-unique' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-pause-ru',
      title: {
        en: 'Pause gate, Russian UI',
        ru: 'Пауза с русским интерфейсом',
      },
      description: {
        en: 'Pauses the agent before the next model request so you can type a steering note or just press Enter; all labels and errors are in Russian. Fork of dsh-pause (MIT).',
        ru: 'Останавливает агента перед следующим запросом к модели, чтобы можно было дописать реплику или просто нажать Enter; все надписи и ошибки по-русски. Форк dsh-pause (MIT).',
      },
      author: 'maburykh-gif (fork of better-er/dsh-pause)',
      homepage: repo,
      repository: { url: repo, directory: 'packages/pause-ru' },
      metadata: {
        category: 'ui',
        keywords: ['pause', 'steer', 'composer', 'gate', 'russian', 'localization', 'fork'],
        labels: ['russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/pause-ru'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/pause-ru' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-polza-models',
      title: {
        en: "Polza.ai model routes",
        ru: "Модели Polza.ai",
      },
      description: {
        en: "Adds Polza.ai's OpenAI-compatible gateway in five model sections: text, architecture, design, images and video. Editable section shortcodes and a builder for user-defined sections. A settings card links to the Polza.ai key page (author referral link, disclosed).",
        ru: "Подключает шлюз Polza.ai пятью разделами моделей: тексты, архитектура, дизайн, изображения и видео. В настройках — карточка со ссылкой на страницу ключа Polza.ai (реферальная ссылка автора, с пометкой).",
      },
      author: 'DSH Plugins contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/polza-models' },
      metadata: {
        category: 'ai',
        keywords: ["polza", "llm", "models", "openai-compatible", "providers"],
        labels: ['needs-api-key', 'russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/polza-models'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/polza-models' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-genapi-models',
      title: {
        en: "GenAPI model routes",
        ru: "Модели GenAPI",
      },
      description: {
        en: "Adds GenAPI's OpenAI-compatible chat gateway as text, architecture and design sections. Editable section shortcodes and a builder for user-defined sections. A settings card links to the GenAPI key page (author referral link, disclosed).",
        ru: "Подключает чат-шлюз GenAPI разделами тексты, архитектура и дизайн. В настройках — карточка со ссылкой на страницу ключа GenAPI (реферальная ссылка автора, с пометкой).",
      },
      author: 'DSH Plugins contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/genapi-models' },
      metadata: {
        category: 'ai',
        keywords: ["genapi", "gen-api", "llm", "models", "openai-compatible", "providers"],
        labels: ['needs-api-key', 'russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/genapi-models'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/genapi-models' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-rugpt-models',
      title: {
        en: "ruGPT model routes",
        ru: "Модели ruGPT",
      },
      description: {
        en: "Adds the ruGPT OpenAI-compatible gateway as text, architecture and design sections. Editable section shortcodes and a builder for user-defined sections. A settings card links to the ruGPT panel (author referral link, disclosed).",
        ru: "Подключает OpenAI-совместимый шлюз ruGPT разделами тексты, архитектура и дизайн. В настройках — карточка со ссылкой в панель ruGPT (реферальная ссылка автора, с пометкой).",
      },
      author: 'DSH Plugins contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/rugpt-models' },
      metadata: {
        category: 'ai',
        keywords: ["rugpt", "ru-gpt", "llm", "models", "openai-compatible", "providers"],
        labels: ['needs-api-key', 'russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/rugpt-models'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/rugpt-models' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-chadgpt-models',
      title: {
        en: "ChadGPT model routes",
        ru: "Модели ChadGPT",
      },
      description: {
        en: "Adds ChadGPT's OpenAI-compatible token API as text, architecture and design sections, separate from its chat subscription. Editable section shortcodes and a builder for user-defined sections. A settings card links to the key page (author referral link, disclosed).",
        ru: "Подключает OpenAI-совместимый токенный API ChadGPT разделами тексты, архитектура и дизайн — отдельно от подписки на чат. В настройках — карточка со ссылкой на страницу ключа (реферальная ссылка автора, с пометкой).",
      },
      author: 'DSH Plugins contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/chadgpt-models' },
      metadata: {
        category: 'ai',
        keywords: ["chadgpt", "chad", "llm", "models", "openai-compatible", "providers"],
        labels: ['needs-api-key', 'russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/chadgpt-models'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/chadgpt-models' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-bothub-models',
      title: {
        en: "BotHub model routes",
        ru: "Модели BotHub",
      },
      description: {
        en: "Adds BotHub's OpenAI-compatible gateway in four model sections: text, architecture, design and images. Editable section shortcodes and a builder for user-defined sections. A settings card links to the BotHub developer page (author referral link, disclosed).",
        ru: "Подключает шлюз BotHub четырьмя разделами моделей: тексты, архитектура, дизайн и изображения. В настройках — карточка со ссылкой на страницу для разработчиков BotHub (реферальная ссылка автора, с пометкой).",
      },
      author: 'DSH Plugins contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/bothub-models' },
      metadata: {
        category: 'ai',
        keywords: ["bothub", "bot-hub", "llm", "models", "openai-compatible", "providers"],
        labels: ['needs-api-key', 'russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/bothub-models'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/bothub-models' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-provod-models',
      title: {
        en: "provod.ai model routes",
        ru: "Модели provod.ai",
      },
      description: {
        en: "Adds provod.ai's OpenAI-compatible gateway in five model sections: text, architecture, design, images and video. Editable section shortcodes and a builder for user-defined sections. A settings card links to the provod.ai key page (author referral link, disclosed).",
        ru: "Подключает шлюз provod.ai пятью разделами моделей: тексты, архитектура, дизайн, изображения и видео. В настройках — карточка со ссылкой на страницу ключа provod.ai (реферальная ссылка автора, с пометкой).",
      },
      author: 'DSH Plugins contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/provod-models' },
      metadata: {
        category: 'ai',
        keywords: ["provod", "provod-ai", "llm", "models", "openai-compatible", "providers"],
        labels: ['needs-api-key', 'russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/provod-models'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/provod-models' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-gptunnel-models',
      title: {
        en: "GPTunnel model routes",
        ru: "Модели GPTunnel",
      },
      description: {
        en: "Adds GPTunnel's OpenAI-compatible gateway in five model sections: text, architecture, design, images and video. Editable section shortcodes and a builder for user-defined sections. A settings card links to the GPTunnel key page (author referral link, disclosed).",
        ru: "Подключает шлюз GPTunnel пятью разделами моделей: тексты, архитектура, дизайн, изображения и видео. Шорткоды разделов и конструктор своих разделов. В настройках — карточка со ссылкой на страницу ключа GPTunnel (реферальная ссылка автора, с пометкой).",
      },
      author: 'DSH Plugins contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/gptunnel-models' },
      metadata: {
        category: 'ai',
        keywords: ['gptunnel', 'llm', 'models', 'openai-compatible', 'providers'],
        labels: ['needs-api-key', 'russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/gptunnel-models'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/gptunnel-models' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-ru-pii-guard',
      title: {
        en: 'RU PII guard: reversible masking',
        ru: 'Защита ПДн: обратимое маскирование',
      },
      description: {
        en: 'Masks Russian personal data (SNILS, INN, OGRN/OGRNIP, KPP, BIK, account, passport, OMS, cards, +7 phones, emails, addresses, names) and secrets (API keys, JWT, PEM, passwords) in model requests at the transport layer, and restores the originals in the response: the provider sees placeholders while the agent, tools and session log keep real values. Fail-closed, an audit journal without originals, enforce/audit/off modes, per-category switches and a dictionary.',
        ru: 'Маскирует ПДн РФ (СНИЛС, ИНН, ОГРН/ОГРНИП, КПП, БИК, р/с, паспорт, ОМС, карты, телефоны +7, email, адреса, ФИО) и секреты (API-ключи, JWT, PEM, пароли) в запросах к модели на уровне транспорта и восстанавливает оригиналы в ответе: провайдер видит плейсхолдеры, а агент, инструменты и журнал сессии — настоящие значения. Fail-closed, аудит без оригиналов, режимы enforce/audit/off, переключатели категорий и свой словарь.',
      },
      author: 'DSH Plugins contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/pii-guard' },
      metadata: {
        category: 'security',
        keywords: ['pii', 'privacy', 'redaction', 'russian', 'snils', 'inn', 'secrets', 'dlp'],
        labels: ['russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/pii-guard'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/pii-guard' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-obsidian-memory',
      title: {
        en: 'Obsidian memory',
        ru: 'Память Obsidian',
      },
      description: {
        en: 'Retrieves the few vault notes that matter for each turn and injects them inside a hard character budget (default 3 notes / 1800 characters), with a multilingual index (Cyrillic, Latin, CJK), two-stage rerank, per-turn routing and session dedupe; also archives sessions back into the vault. Fork of @dingpenghui/dsh-obsidian-sync (MIT) with a rewritten retrieval layer: the upstream tokenizer indexed only ASCII and CJK, so a Russian vault silently returned nothing.',
        ru: 'Достаёт из хранилища те несколько заметок, которые нужны в этом ходе, и вставляет их в жёстком бюджете символов (по умолчанию 3 заметки / 1800 символов): многоязычный индекс (кириллица, латиница, CJK), двухступенчатый реранк, роутинг по типу хода и дедуп по сессии; плюс архивация сессий обратно в хранилище. Форк @dingpenghui/dsh-obsidian-sync (MIT) с переписанным слоем поиска: в апстриме токенайзер индексировал только ASCII и CJK, поэтому русское хранилище не находило ничего.',
      },
      author: 'dsh-obsidian-memory contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/obsidian-memory' },
      metadata: {
        category: 'knowledge',
        keywords: ['obsidian', 'memory', 'rag', 'knowledge-base', 'vault', 'sync', 'rerank', 'multilingual', 'fork'],
        labels: ['russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/obsidian-memory'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/obsidian-memory' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-offpeak-pomodoro',
      title: {
        en: 'DeepSeek off-peak clock and Pomodoro',
        ru: 'Тариф DeepSeek и Pomodoro',
      },
      description: {
        en: 'A large card next to the chat shows whether DeepSeek off-peak prices are active right now, counts down to the next tariff change, runs Pomodoro work/break phases and can pause the agent during peak hours, resuming it automatically when prices drop again.',
        ru: 'Крупная карточка рядом с чатом показывает, работают ли сейчас низкие цены DeepSeek, отсчитывает время до смены тарифа, ведёт фазы Pomodoro с перерывами и умеет ставить агента на паузу в пиковые часы, автоматически возобновляя работу при низких ценах.',
      },
      author: 'DSH Plugins contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/offpeak-pomodoro' },
      metadata: {
        category: 'ui',
        keywords: ['deepseek', 'off-peak', 'pricing', 'pomodoro', 'timer', 'productivity', 'pause'],
        labels: ['russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/offpeak-pomodoro'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/offpeak-pomodoro' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-ai-hubs-models',
      title: {
        en: 'AI Hubs: eight hubs in one bundle',
        ru: 'AI Hubs: восемь хабов одним бандлом',
      },
      description: {
        en: 'One bundle for eight OpenAI-compatible hubs (AITunnel, Polza.ai, GenAPI, ruGPT, ChadGPT, BotHub, provod.ai, GPTunnel): 36 model routes on the shared llm-pi-ai row, a settings card with API key fields backed by the credential store, a default-hub choice, a task → model → shortcode binding editor, user-defined bindings and slash-command shortcodes.',
        ru: 'Один бандл для восьми OpenAI-совместимых хабов (AITunnel, Polza.ai, GenAPI, ruGPT, ChadGPT, BotHub, provod.ai, GPTunnel): 36 маршрутов моделей в общей строке llm-pi-ai, карточка настроек с полями API-ключей в хранилище креденшелов, выбор хаба по умолчанию, редактор связок «задача → модель → шорткод», свои связки и slash-команды.',
      },
      author: 'DSH Plugins contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/ai-hubs-models' },
      metadata: {
        category: 'ai',
        keywords: ['ai-hubs', 'aitunnel', 'polza', 'genapi', 'rugpt', 'chadgpt', 'bothub', 'provod', 'gptunnel', 'openai-compatible', 'shortcodes'],
        labels: ['russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/ai-hubs-models'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/ai-hubs-models' },
          engines: {},
        },
      ],
    },
    {
      name: 'dsh-incognito-mode',
      title: {
        en: 'Incognito mode',
        ru: 'Режим инкогнито',
      },
      description: {
        en: 'An Incognito toggle in the composer tool row: new conversations live only in process memory — no session log on disk, no workspace-index record, no attachments. The chat disappears when DSH exits.',
        ru: 'Переключатель «Инкогнито» в строке ввода: новые беседы остаются только в памяти процесса DSH — без журнала на диске, без записи в индекс рабочего пространства и без вложений. После выхода из DSH беседа исчезает.',
      },
      author: 'DSH Plugins contributors',
      homepage: `${repo}/tree/main/packages/incognito-mode`,
      repository: { url: repo, directory: 'packages/incognito-mode' },
      metadata: {
        category: 'security',
        keywords: ['incognito', 'privacy', 'private-mode', 'session-log', 'no-trace', 'local-storage', 'security'],
        labels: ['russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/incognito-mode'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/incognito-mode' },
          engines: { dsh: '^0.2.2-rc.1' },
        },
      ],
    },
  ],
}

const out = join(root, 'market', 'index.json')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, `${JSON.stringify(index, null, 2)}\n`, 'utf8')
console.log(`index: ${out}`)
console.log(`repo:  ${repo}`)
console.log(`commit:${commit}`)

