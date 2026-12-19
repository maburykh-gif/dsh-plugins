#!/usr/bin/env node
/**
 * Weekly compatibility check: do the published plugins accept the newest DSH?
 *
 * Rules (from DSH's dsh-version reference):
 *   - when package.json declares `engines.dsh`, that range alone decides;
 *   - otherwise every `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` peerDependency range must match;
 *   - prereleases participate (matching is done with includePrerelease: true).
 *
 * Usage:
 *   node tools/check-dsh-compat.mjs
 *   node tools/check-dsh-compat.mjs --target 0.3.0-rc.4
 *   node tools/check-dsh-compat.mjs --issue     # create/update the GitHub issue on mismatch
 *
 * Exit code: 0 when every plugin is compatible, 1 otherwise.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import semver from 'semver'

const ROOT = join(import.meta.dirname, '..')
const args = process.argv.slice(2)
function arg(name, fallback) {
  const at = args.indexOf(`--${name}`)
  return at >= 0 ? args[at + 1] : fallback
}
const wantIssue = args.includes('--issue')
const repo = process.env.GITHUB_REPOSITORY || 'maburykh-gif/dsh-plugins'
const auth = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || process.env.GHTOK || ''

async function fetchJson(url, options = {}, attempts = 3) {
  let lastError
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await response.json()
    } catch (error) {
      lastError = error
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt))
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError))
}

/** Newest DSH version: prefers the npm `latest` tag, falls back to the highest published version. */
async function latestDshVersion() {
  try {
    const latest = await fetchJson('https://registry.npmjs.org/@deepseek-ai%2Fdsh/latest')
    if (latest && typeof latest.version === 'string') return latest.version
  } catch {}
  const doc = await fetchJson('https://registry.npmjs.org/@deepseek-ai%2Fdsh')
  const versions = Object.keys(doc.versions || {})
  const stable = versions.filter((v) => !semver.prerelease(v))
  const pool = stable.length > 0 ? stable : versions
  return pool.sort(semver.rcompare)[0]
}

function requirements(pkg) {
  const engines = pkg.engines && typeof pkg.engines.dsh === 'string' ? pkg.engines.dsh : ''
  if (engines.length > 0) return { mode: 'engines.dsh', ranges: [{ key: 'engines.dsh', range: engines }] }
  const peers = Object.entries(pkg.peerDependencies || {})
    .filter(([key]) => key === '@deepseek-ai/dsh' || key.startsWith('@deepseek-ai/dsh-'))
    .map(([key, range]) => ({ key, range: String(range) }))
  return { mode: 'peerDependencies', ranges: peers }
}

const target = arg('target', '') || (await latestDshVersion())
console.log(`Целевая версия DSH: ${target}`)
const index = JSON.parse(readFileSync(join(ROOT, 'market', 'index.json'), 'utf8'))
const rows = []
for (const plugin of index.plugins) {
  const source = plugin.versions && plugin.versions[0] && plugin.versions[0].source
  const path = source && source.path ? join(ROOT, source.path, 'package.json') : ''
  let pkg
  try {
    pkg = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    rows.push({ name: plugin.name, version: '?', mode: '-', requirement: 'package.json не найден', ok: false })
    continue
  }
  const req = requirements(pkg)
  let ok = true
  if (req.ranges.length === 0) ok = true
  else {
    for (const entry of req.ranges) {
      if (!semver.satisfies(target, entry.range, { includePrerelease: true })) { ok = false; break }
    }
  }
  rows.push({
    name: pkg.name,
    version: pkg.version,
    mode: req.mode,
    requirement: req.ranges.length > 0 ? req.ranges.map((entry) => entry.key === 'engines.dsh' ? entry.range : `${entry.key}: ${entry.range}`).join('; ') : 'нет требований — совместим с любой версией',
    ok,
  })
}

const bad = rows.filter((row) => !row.ok)
for (const row of rows) {
  console.log(`${row.ok ? 'OK ' : 'НЕТ'} ${row.name}@${row.version} | ${row.mode}: ${row.requirement}`)
}
console.log(`\nИтого: ${rows.length - bad.length}/${rows.length} совместимы с DSH ${target}.`)

// ---- GitHub issue ----------------------------------------------------------
async function github(path, options = {}) {
  if (!auth) throw new Error('GITHUB_TOKEN не задан — issue не создаётся')
  return fetchJson(`https://api.github.com${path}`, {
    ...options,
    headers: {
      authorization: `Bearer ${auth}`,
      accept: 'application/vnd.github+json',
      'content-type': 'application/json',
      ...(options.headers || {}),
    },
  })
}

if (wantIssue) {
  try {
    const prefix = '[compat]'
    const existingResponse = await github(`/repos/${repo}/issues?state=open&per_page=50`)
    const existing = existingResponse.find((issue) => typeof issue.title === 'string' && issue.title.startsWith(`${prefix} Требуется обновить плагины`))
    if (bad.length > 0) {
      const title = `${prefix} Требуется обновить плагины под DSH ${target}`
      const failedList = bad.map((row) => `- \`${row.name}@${row.version}\` — ${row.requirement}`).join('\n')
      const body = [
        `Плагины не совместимы с актуальной версией DSH **${target}**.`,
        '',
        'Не совместимы:',
        failedList,
        '',
        `Запуск проверки: https://github.com/${repo}/actions/workflows/compat.yml`,
        '',
        'Что делать: обновить `engines.dsh` (и при необходимости код под новую версию DSH), поднять версии, опубликовать в npm и обновить `market/index.json`.',
        '',
        `_Обновлено автоматически: ${new Date().toISOString()}_`,
      ].join('\n')
      if (existing) {
        await github(`/repos/${repo}/issues/${existing.number}`, { method: 'PATCH', body: JSON.stringify({ title, body }) })
        console.log(`\nОбновлён issue #${existing.number}: https://github.com/${repo}/issues/${existing.number}`)
      } else {
        const created = await github(`/repos/${repo}/issues`, { method: 'POST', body: JSON.stringify({ title, body }) })
        console.log(`\nСоздан issue #${created.number}: ${created.html_url}`)
      }
    } else if (existing) {
      await github(`/repos/${repo}/issues/${existing.number}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: `Все плагины совместимы с DSH ${target}. Issue можно закрыть.` }),
      })
      await github(`/repos/${repo}/issues/${existing.number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed' }) })
      console.log(`\nВсе совместимы — issue #${existing.number} закрыт.`)
    }
  } catch (error) {
    console.warn(`\n[issue] не удалось обработать issue: ${error instanceof Error ? error.message : String(error)}`)
  }
}

process.exitCode = bad.length > 0 ? 1 : 0
