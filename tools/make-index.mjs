#!/usr/bin/env node
// make-index.mjs вЂ” СЃРѕР±РёСЂР°РµС‚ market/index.json (С„РѕСЂРјР°С‚ 1) РґР»СЏ С‡РµС‚С‹СЂС‘С… РїР»Р°РіРёРЅРѕРІ.
//
//   node tools/make-index.mjs --repo https://gitlab.com/group/repo --commit <40-hex>
//
// Р‘РµР· --commit Р±РµСЂС‘С‚ HEAD С‚РµРєСѓС‰РµРіРѕ СЂРµРїРѕР·РёС‚РѕСЂРёСЏ, Р±РµР· --repo РѕСЃС‚Р°РІР»СЏРµС‚ РїР»РµР№СЃС…РѕР»РґРµСЂ.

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
    console.error('РќРµ СѓРґР°Р»РѕСЃСЊ РїСЂРѕС‡РёС‚Р°С‚СЊ HEAD: СѓРєР°Р¶РёС‚Рµ --commit РІСЂСѓС‡РЅСѓСЋ.')
    process.exit(1)
  }
}
if (!/^[0-9a-f]{40}$/.test(commit)) {
  console.error(`РљРѕРјРјРёС‚ РґРѕР»Р¶РµРЅ Р±С‹С‚СЊ 40 hex-СЃРёРјРІРѕР»РѕРІ, РїРѕР»СѓС‡РµРЅРѕ: ${commit}`)
  process.exit(1)
}

const now = Math.floor(Date.now() / 1000)

const index = {
  format: 1,
  title: {
    en: 'DSH plugins: AI hubs, text.ru, RU PII guard and Russian pause',
    ru: 'РџР»Р°РіРёРЅС‹ DSH: AI-С…Р°Р±С‹, text.ru, Р·Р°С‰РёС‚Р° РџР”РЅ Рё РїР°СѓР·Р°',
  },
  description: {
    en: 'Bundles for DeepSeek Harness: model routes for eight AI hubs (AITunnel, Polza.ai, GenAPI, ruGPT, ChadGPT, BotHub, provod.ai, GPTunnel), text.ru uniqueness checks, a reversible Russian PII and secrets masking gateway, and a Russian-language pause gate for the composer.',
    ru: 'Р‘Р°РЅРґР»С‹ РґР»СЏ DeepSeek Harness: РјР°СЂС€СЂСѓС‚С‹ РјРѕРґРµР»РµР№ РґР»СЏ РІРѕСЃСЊРјРё AI-С…Р°Р±РѕРІ (AITunnel, Polza.ai, GenAPI, ruGPT, ChadGPT, BotHub, provod.ai, GPTunnel), РїСЂРѕРІРµСЂРєР° СѓРЅРёРєР°Р»СЊРЅРѕСЃС‚Рё С‡РµСЂРµР· text.ru, РѕР±СЂР°С‚РёРјРѕРµ РјР°СЃРєРёСЂРѕРІР°РЅРёРµ РџР”РЅ Р Р¤ Рё СЃРµРєСЂРµС‚РѕРІ Рё СЂСѓСЃСЃРєР°СЏ РїР°СѓР·Р° РІРѕ РІСЂРµРјСЏ РѕС‚РІРµС‚Р° Р°РіРµРЅС‚Р°.',
  },
  metadata: {
    categories: {
      ai: { title: { en: 'AI and models', ru: 'РР Рё РјРѕРґРµР»Рё' } },
      seo: { title: { en: 'SEO and content', ru: 'SEO Рё РєРѕРЅС‚РµРЅС‚' } },
      ui: { title: { en: 'Interface and usability', ru: 'РРЅС‚РµСЂС„РµР№СЃ Рё СѓРґРѕР±СЃС‚РІРѕ' } },
      performance: { title: { en: 'Performance', ru: 'РџСЂРѕРёР·РІРѕРґРёС‚РµР»СЊРЅРѕСЃС‚СЊ' } },
      security: { title: { en: 'Security and privacy', ru: 'Р‘РµР·РѕРїР°СЃРЅРѕСЃС‚СЊ Рё РїСЂРёРІР°С‚РЅРѕСЃС‚СЊ' } },
      knowledge: { title: { en: 'Memory and knowledge', ru: 'РџР°РјСЏС‚СЊ Рё Р·РЅР°РЅРёСЏ' } },
    },
    labels: {
      'needs-api-key': { title: { en: 'Needs an API key', ru: 'РќСѓР¶РµРЅ РєР»СЋС‡ API' } },
      russian: { title: { en: 'Russian-language', ru: 'Р”Р»СЏ СЂСѓСЃСЃРєРѕРіРѕ СЏР·С‹РєР°' } },
    },
    sortKeys: {},
  },
  plugins: [
    {
      name: 'dsh-aitunnel-models',
      title: {
        en: 'AITunnel model routes',
        ru: 'РњРѕРґРµР»Рё AITunnel',
      },
      description: {
        en: "Adds AITunnel's OpenAI-compatible gateway as five model sections: text, architecture, design, images and video. A settings card links to the AITunnel key page (author referral link, disclosed).",
        ru: 'РџРѕРґРєР»СЋС‡Р°РµС‚ С€Р»СЋР· AITunnel РїСЏС‚СЊСЋ СЂР°Р·РґРµР»Р°РјРё РјРѕРґРµР»РµР№: С‚РµРєСЃС‚С‹, Р°СЂС…РёС‚РµРєС‚СѓСЂР°, РґРёР·Р°Р№РЅ, РёР·РѕР±СЂР°Р¶РµРЅРёСЏ Рё РІРёРґРµРѕ. Р’ РЅР°СЃС‚СЂРѕР№РєР°С… вЂ” РєР°СЂС‚РѕС‡РєР° СЃРѕ СЃСЃС‹Р»РєРѕР№ РЅР° СЃС‚СЂР°РЅРёС†Сѓ РєР»СЋС‡Р° AITunnel (СЂРµС„РµСЂР°Р»СЊРЅР°СЏ СЃСЃС‹Р»РєР° Р°РІС‚РѕСЂР°, СЃ РїРѕРјРµС‚РєРѕР№).',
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
        ru: 'РџСЂРѕРІРµСЂРєР° СѓРЅРёРєР°Р»СЊРЅРѕСЃС‚Рё text.ru',
      },
      description: {
        en: 'Checks text uniqueness through the text.ru API and returns the score, matching sources and the fragments that need a rewrite.',
        ru: 'РџСЂРѕРІРµСЂСЏРµС‚ СѓРЅРёРєР°Р»СЊРЅРѕСЃС‚СЊ С‡РµСЂРµР· API text.ru Рё РІРѕР·РІСЂР°С‰Р°РµС‚ РїСЂРѕС†РµРЅС‚, РёСЃС‚РѕС‡РЅРёРєРё Рё С„СЂР°РіРјРµРЅС‚С‹, РєРѕС‚РѕСЂС‹Рµ РЅСѓР¶РЅРѕ РїРµСЂРµРїРёСЃР°С‚СЊ.',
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
        ru: 'РџР°СѓР·Р° СЃ СЂСѓСЃСЃРєРёРј РёРЅС‚РµСЂС„РµР№СЃРѕРј',
      },
      description: {
        en: 'Pauses the agent before the next model request so you can type a steering note or just press Enter; all labels and errors are in Russian. Fork of dsh-pause (MIT).',
        ru: 'РћСЃС‚Р°РЅР°РІР»РёРІР°РµС‚ Р°РіРµРЅС‚Р° РїРµСЂРµРґ СЃР»РµРґСѓСЋС‰РёРј Р·Р°РїСЂРѕСЃРѕРј Рє РјРѕРґРµР»Рё, С‡С‚РѕР±С‹ РјРѕР¶РЅРѕ Р±С‹Р»Рѕ РґРѕРїРёСЃР°С‚СЊ СЂРµРїР»РёРєСѓ РёР»Рё РїСЂРѕСЃС‚Рѕ РЅР°Р¶Р°С‚СЊ Enter; РІСЃРµ РЅР°РґРїРёСЃРё Рё РѕС€РёР±РєРё РїРѕ-СЂСѓСЃСЃРєРё. Р¤РѕСЂРє dsh-pause (MIT).',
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
        ru: "РњРѕРґРµР»Рё Polza.ai",
      },
      description: {
        en: "Adds Polza.ai's OpenAI-compatible gateway in five model sections: text, architecture, design, images and video. Editable section shortcodes and a builder for user-defined sections. A settings card links to the Polza.ai key page (author referral link, disclosed).",
        ru: "РџРѕРґРєР»СЋС‡Р°РµС‚ С€Р»СЋР· Polza.ai РїСЏС‚СЊСЋ СЂР°Р·РґРµР»Р°РјРё РјРѕРґРµР»РµР№: С‚РµРєСЃС‚С‹, Р°СЂС…РёС‚РµРєС‚СѓСЂР°, РґРёР·Р°Р№РЅ, РёР·РѕР±СЂР°Р¶РµРЅРёСЏ Рё РІРёРґРµРѕ. Р’ РЅР°СЃС‚СЂРѕР№РєР°С… вЂ” РєР°СЂС‚РѕС‡РєР° СЃРѕ СЃСЃС‹Р»РєРѕР№ РЅР° СЃС‚СЂР°РЅРёС†Сѓ РєР»СЋС‡Р° Polza.ai (СЂРµС„РµСЂР°Р»СЊРЅР°СЏ СЃСЃС‹Р»РєР° Р°РІС‚РѕСЂР°, СЃ РїРѕРјРµС‚РєРѕР№).",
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
        ru: "РњРѕРґРµР»Рё GenAPI",
      },
      description: {
        en: "Adds GenAPI's OpenAI-compatible chat gateway as text, architecture and design sections. Editable section shortcodes and a builder for user-defined sections. A settings card links to the GenAPI key page (author referral link, disclosed).",
        ru: "РџРѕРґРєР»СЋС‡Р°РµС‚ С‡Р°С‚-С€Р»СЋР· GenAPI СЂР°Р·РґРµР»Р°РјРё С‚РµРєСЃС‚С‹, Р°СЂС…РёС‚РµРєС‚СѓСЂР° Рё РґРёР·Р°Р№РЅ. Р’ РЅР°СЃС‚СЂРѕР№РєР°С… вЂ” РєР°СЂС‚РѕС‡РєР° СЃРѕ СЃСЃС‹Р»РєРѕР№ РЅР° СЃС‚СЂР°РЅРёС†Сѓ РєР»СЋС‡Р° GenAPI (СЂРµС„РµСЂР°Р»СЊРЅР°СЏ СЃСЃС‹Р»РєР° Р°РІС‚РѕСЂР°, СЃ РїРѕРјРµС‚РєРѕР№).",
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
        ru: "РњРѕРґРµР»Рё ruGPT",
      },
      description: {
        en: "Adds the ruGPT OpenAI-compatible gateway as text, architecture and design sections. Editable section shortcodes and a builder for user-defined sections. A settings card links to the ruGPT panel (author referral link, disclosed).",
        ru: "РџРѕРґРєР»СЋС‡Р°РµС‚ OpenAI-СЃРѕРІРјРµСЃС‚РёРјС‹Р№ С€Р»СЋР· ruGPT СЂР°Р·РґРµР»Р°РјРё С‚РµРєСЃС‚С‹, Р°СЂС…РёС‚РµРєС‚СѓСЂР° Рё РґРёР·Р°Р№РЅ. Р’ РЅР°СЃС‚СЂРѕР№РєР°С… вЂ” РєР°СЂС‚РѕС‡РєР° СЃРѕ СЃСЃС‹Р»РєРѕР№ РІ РїР°РЅРµР»СЊ ruGPT (СЂРµС„РµСЂР°Р»СЊРЅР°СЏ СЃСЃС‹Р»РєР° Р°РІС‚РѕСЂР°, СЃ РїРѕРјРµС‚РєРѕР№).",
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
        ru: "РњРѕРґРµР»Рё ChadGPT",
      },
      description: {
        en: "Adds ChadGPT's OpenAI-compatible token API as text, architecture and design sections, separate from its chat subscription. Editable section shortcodes and a builder for user-defined sections. A settings card links to the key page (author referral link, disclosed).",
        ru: "РџРѕРґРєР»СЋС‡Р°РµС‚ OpenAI-СЃРѕРІРјРµСЃС‚РёРјС‹Р№ С‚РѕРєРµРЅРЅС‹Р№ API ChadGPT СЂР°Р·РґРµР»Р°РјРё С‚РµРєСЃС‚С‹, Р°СЂС…РёС‚РµРєС‚СѓСЂР° Рё РґРёР·Р°Р№РЅ вЂ” РѕС‚РґРµР»СЊРЅРѕ РѕС‚ РїРѕРґРїРёСЃРєРё РЅР° С‡Р°С‚. Р’ РЅР°СЃС‚СЂРѕР№РєР°С… вЂ” РєР°СЂС‚РѕС‡РєР° СЃРѕ СЃСЃС‹Р»РєРѕР№ РЅР° СЃС‚СЂР°РЅРёС†Сѓ РєР»СЋС‡Р° (СЂРµС„РµСЂР°Р»СЊРЅР°СЏ СЃСЃС‹Р»РєР° Р°РІС‚РѕСЂР°, СЃ РїРѕРјРµС‚РєРѕР№).",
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
        ru: "РњРѕРґРµР»Рё BotHub",
      },
      description: {
        en: "Adds BotHub's OpenAI-compatible gateway in four model sections: text, architecture, design and images. Editable section shortcodes and a builder for user-defined sections. A settings card links to the BotHub developer page (author referral link, disclosed).",
        ru: "РџРѕРґРєР»СЋС‡Р°РµС‚ С€Р»СЋР· BotHub С‡РµС‚С‹СЂСЊРјСЏ СЂР°Р·РґРµР»Р°РјРё РјРѕРґРµР»РµР№: С‚РµРєСЃС‚С‹, Р°СЂС…РёС‚РµРєС‚СѓСЂР°, РґРёР·Р°Р№РЅ Рё РёР·РѕР±СЂР°Р¶РµРЅРёСЏ. Р’ РЅР°СЃС‚СЂРѕР№РєР°С… вЂ” РєР°СЂС‚РѕС‡РєР° СЃРѕ СЃСЃС‹Р»РєРѕР№ РЅР° СЃС‚СЂР°РЅРёС†Сѓ РґР»СЏ СЂР°Р·СЂР°Р±РѕС‚С‡РёРєРѕРІ BotHub (СЂРµС„РµСЂР°Р»СЊРЅР°СЏ СЃСЃС‹Р»РєР° Р°РІС‚РѕСЂР°, СЃ РїРѕРјРµС‚РєРѕР№).",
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
        ru: "РњРѕРґРµР»Рё provod.ai",
      },
      description: {
        en: "Adds provod.ai's OpenAI-compatible gateway in five model sections: text, architecture, design, images and video. Editable section shortcodes and a builder for user-defined sections. A settings card links to the provod.ai key page (author referral link, disclosed).",
        ru: "РџРѕРґРєР»СЋС‡Р°РµС‚ С€Р»СЋР· provod.ai РїСЏС‚СЊСЋ СЂР°Р·РґРµР»Р°РјРё РјРѕРґРµР»РµР№: С‚РµРєСЃС‚С‹, Р°СЂС…РёС‚РµРєС‚СѓСЂР°, РґРёР·Р°Р№РЅ, РёР·РѕР±СЂР°Р¶РµРЅРёСЏ Рё РІРёРґРµРѕ. Р’ РЅР°СЃС‚СЂРѕР№РєР°С… вЂ” РєР°СЂС‚РѕС‡РєР° СЃРѕ СЃСЃС‹Р»РєРѕР№ РЅР° СЃС‚СЂР°РЅРёС†Сѓ РєР»СЋС‡Р° provod.ai (СЂРµС„РµСЂР°Р»СЊРЅР°СЏ СЃСЃС‹Р»РєР° Р°РІС‚РѕСЂР°, СЃ РїРѕРјРµС‚РєРѕР№).",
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
        ru: "РњРѕРґРµР»Рё GPTunnel",
      },
      description: {
        en: "Adds GPTunnel's OpenAI-compatible gateway in five model sections: text, architecture, design, images and video. Editable section shortcodes and a builder for user-defined sections. A settings card links to the GPTunnel key page (author referral link, disclosed).",
        ru: "РџРѕРґРєР»СЋС‡Р°РµС‚ С€Р»СЋР· GPTunnel РїСЏС‚СЊСЋ СЂР°Р·РґРµР»Р°РјРё РјРѕРґРµР»РµР№: С‚РµРєСЃС‚С‹, Р°СЂС…РёС‚РµРєС‚СѓСЂР°, РґРёР·Р°Р№РЅ, РёР·РѕР±СЂР°Р¶РµРЅРёСЏ Рё РІРёРґРµРѕ. РЁРѕСЂС‚РєРѕРґС‹ СЂР°Р·РґРµР»РѕРІ Рё РєРѕРЅСЃС‚СЂСѓРєС‚РѕСЂ СЃРІРѕРёС… СЂР°Р·РґРµР»РѕРІ. Р’ РЅР°СЃС‚СЂРѕР№РєР°С… вЂ” РєР°СЂС‚РѕС‡РєР° СЃРѕ СЃСЃС‹Р»РєРѕР№ РЅР° СЃС‚СЂР°РЅРёС†Сѓ РєР»СЋС‡Р° GPTunnel (СЂРµС„РµСЂР°Р»СЊРЅР°СЏ СЃСЃС‹Р»РєР° Р°РІС‚РѕСЂР°, СЃ РїРѕРјРµС‚РєРѕР№).",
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
        ru: 'Р—Р°С‰РёС‚Р° РџР”РЅ: РѕР±СЂР°С‚РёРјРѕРµ РјР°СЃРєРёСЂРѕРІР°РЅРёРµ',
      },
      description: {
        en: 'Masks Russian personal data (SNILS, INN, OGRN/OGRNIP, KPP, BIK, account, passport, OMS, cards, +7 phones, emails, addresses, names) and secrets (API keys, JWT, PEM, passwords) in model requests at the transport layer, and restores the originals in the response: the provider sees placeholders while the agent, tools and session log keep real values. Fail-closed, an audit journal without originals, enforce/audit/off modes, per-category switches and a dictionary.',
        ru: 'РњР°СЃРєРёСЂСѓРµС‚ РџР”РЅ Р Р¤ (РЎРќРР›РЎ, РРќРќ, РћР“Р Рќ/РћР“Р РќРРџ, РљРџРџ, Р‘РРљ, СЂ/СЃ, РїР°СЃРїРѕСЂС‚, РћРњРЎ, РєР°СЂС‚С‹, С‚РµР»РµС„РѕРЅС‹ +7, email, Р°РґСЂРµСЃР°, Р¤РРћ) Рё СЃРµРєСЂРµС‚С‹ (API-РєР»СЋС‡Рё, JWT, PEM, РїР°СЂРѕР»Рё) РІ Р·Р°РїСЂРѕСЃР°С… Рє РјРѕРґРµР»Рё РЅР° СѓСЂРѕРІРЅРµ С‚СЂР°РЅСЃРїРѕСЂС‚Р° Рё РІРѕСЃСЃС‚Р°РЅР°РІР»РёРІР°РµС‚ РѕСЂРёРіРёРЅР°Р»С‹ РІ РѕС‚РІРµС‚Рµ: РїСЂРѕРІР°Р№РґРµСЂ РІРёРґРёС‚ РїР»РµР№СЃС…РѕР»РґРµСЂС‹, Р° Р°РіРµРЅС‚, РёРЅСЃС‚СЂСѓРјРµРЅС‚С‹ Рё Р¶СѓСЂРЅР°Р» СЃРµСЃСЃРёРё вЂ” РЅР°СЃС‚РѕСЏС‰РёРµ Р·РЅР°С‡РµРЅРёСЏ. Fail-closed, Р°СѓРґРёС‚ Р±РµР· РѕСЂРёРіРёРЅР°Р»РѕРІ, СЂРµР¶РёРјС‹ enforce/audit/off, РїРµСЂРµРєР»СЋС‡Р°С‚РµР»Рё РєР°С‚РµРіРѕСЂРёР№ Рё СЃРІРѕР№ СЃР»РѕРІР°СЂСЊ.',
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
        ru: 'РџР°РјСЏС‚СЊ Obsidian',
      },
      description: {
        en: 'Retrieves the few vault notes that matter for each turn and injects them inside a hard character budget (default 3 notes / 1800 characters), with a multilingual index (Cyrillic, Latin, CJK), two-stage rerank, per-turn routing and session dedupe; also archives sessions back into the vault. Fork of @dingpenghui/dsh-obsidian-sync (MIT) with a rewritten retrieval layer: the upstream tokenizer indexed only ASCII and CJK, so a Russian vault silently returned nothing.',
        ru: 'Р”РѕСЃС‚Р°С‘С‚ РёР· С…СЂР°РЅРёР»РёС‰Р° С‚Рµ РЅРµСЃРєРѕР»СЊРєРѕ Р·Р°РјРµС‚РѕРє, РєРѕС‚РѕСЂС‹Рµ РЅСѓР¶РЅС‹ РІ СЌС‚РѕРј С…РѕРґРµ, Рё РІСЃС‚Р°РІР»СЏРµС‚ РёС… РІ Р¶С‘СЃС‚РєРѕРј Р±СЋРґР¶РµС‚Рµ СЃРёРјРІРѕР»РѕРІ (РїРѕ СѓРјРѕР»С‡Р°РЅРёСЋ 3 Р·Р°РјРµС‚РєРё / 1800 СЃРёРјРІРѕР»РѕРІ): РјРЅРѕРіРѕСЏР·С‹С‡РЅС‹Р№ РёРЅРґРµРєСЃ (РєРёСЂРёР»Р»РёС†Р°, Р»Р°С‚РёРЅРёС†Р°, CJK), РґРІСѓС…СЃС‚СѓРїРµРЅС‡Р°С‚С‹Р№ СЂРµСЂР°РЅРє, СЂРѕСѓС‚РёРЅРі РїРѕ С‚РёРїСѓ С…РѕРґР° Рё РґРµРґСѓРї РїРѕ СЃРµСЃСЃРёРё; РїР»СЋСЃ Р°СЂС…РёРІР°С†РёСЏ СЃРµСЃСЃРёР№ РѕР±СЂР°С‚РЅРѕ РІ С…СЂР°РЅРёР»РёС‰Рµ. Р¤РѕСЂРє @dingpenghui/dsh-obsidian-sync (MIT) СЃ РїРµСЂРµРїРёСЃР°РЅРЅС‹Рј СЃР»РѕРµРј РїРѕРёСЃРєР°: РІ Р°РїСЃС‚СЂРёРјРµ С‚РѕРєРµРЅР°Р№Р·РµСЂ РёРЅРґРµРєСЃРёСЂРѕРІР°Р» С‚РѕР»СЊРєРѕ ASCII Рё CJK, РїРѕСЌС‚РѕРјСѓ СЂСѓСЃСЃРєРѕРµ С…СЂР°РЅРёР»РёС‰Рµ РЅРµ РЅР°С…РѕРґРёР»Рѕ РЅРёС‡РµРіРѕ.',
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
      name: 'dsh-tool-turbo',
      title: {
        en: 'Tool-turbo: reasoning effort per tool round',
        ru: 'Tool-turbo: усилие размышления под задачу',
      },
      description: {
        en: 'Port of dsh-tool-turbo: picks reasoningEffort for the current tool round, so cheap deterministic steps run at low effort and heavy ones at high effort, saving tokens without hand-switching models.',
        ru: 'Порт dsh-tool-turbo: подбирает reasoningEffort под текущий раунд инструментов — дешёвые детерминированные шаги идут на низком усилии, тяжёлые на высоком, экономя токены без ручного переключения моделей.',
      },
      author: 'Electricitysheep (upstream); порт — DSH Plugins contributors',
      homepage: repo,
      repository: { url: repo, directory: 'packages/tool-turbo' },
      metadata: {
        category: 'performance',
        keywords: ['tool', 'reasoning', 'effort', 'tokens', 'port'],
        labels: ['russian'],
        sortKeys: {},
      },
      versions: [
        {
          version: packageVersion('packages/tool-turbo'),
          publishTimestamp: now,
          source: { type: 'git', url: repo, commit, path: 'packages/tool-turbo' },
          engines: {},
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

