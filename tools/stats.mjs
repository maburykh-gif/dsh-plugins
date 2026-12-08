#!/usr/bin/env node
/**
 * Weekly statistics collector for the DSH plugins in this repository.
 *
 * Writes two append-only CSV files under `stats/`:
 *   - stats/npm-downloads.csv  — npm download counts (last week / last month)
 *   - stats/github-traffic.csv — repository traffic for the last 14 days
 *
 * Usage:
 *   node tools/stats.mjs
 *   node tools/stats.mjs --date 2026-12-01 --out-dir stats
 *
 * Environment:
 *   GITHUB_TOKEN / GH_TOKEN — optional token with push access to the repo,
 *   needed for /traffic endpoints. Without it, traffic columns stay empty and
 *   the rest of the snapshot is still written.
 *   GITHUB_REPOSITORY — owner/repo, defaults to maburykh-gif/dsh-plugins.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dirname, '..')
const index = JSON.parse(readFileSync(join(ROOT, 'market', 'index.json'), 'utf8'))
const packages = index.plugins.map((plugin) => ({
  name: plugin.name,
  version: plugin.versions && plugin.versions[0] ? plugin.versions[0].version : '',
}))

const args = process.argv.slice(2)
function arg(name, fallback) {
  const at = args.indexOf(`--${name}`)
  return at >= 0 ? args[at + 1] : fallback
}

const date = arg('date', new Date().toISOString().slice(0, 10))
const outDir = join(ROOT, arg('out-dir', 'stats'))
const repo = process.env.GITHUB_REPOSITORY || 'maburykh-gif/dsh-plugins'
const auth = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || process.env.GHTOK || ''

mkdirSync(outDir, { recursive: true })

async function fetchJson(url, headers = {}, attempts = 4) {
  let lastError
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(20000) })
      if (response.status === 404) return { status: 404 }
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return { status: response.status, data: await response.json() }
    } catch (error) {
      lastError = error
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, 2000 * attempt))
    }
  }
  return { status: 0, error: lastError instanceof Error ? lastError.message : String(lastError) }
}

/** Append rows to a CSV, replacing any rows of the same date so a re-run is idempotent. */
function mergeCsv(file, header, rows) {
  const path = join(outDir, file)
  const headerLine = header.join(',')
  const existing = existsSync(path)
    ? readFileSync(path, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trimEnd().split('\n')
    : []
  const lines = existing.length > 0 ? existing : [headerLine]
  if (lines[0] !== headerLine) throw new Error(`${file}: unexpected header ${JSON.stringify(lines[0])}`)
  const keyOf = (values) => `${values[0]},${values[1]}`
  const merged = new Map()
  for (const line of lines.slice(1)) {
    if (line.length === 0) continue
    const values = line.split(',')
    merged.set(keyOf(values), Object.fromEntries(header.map((key, at) => [key, values[at] ?? ''])))
  }
  for (const row of rows) {
    const key = keyOf([row.date, row[header[1]]])
    const previous = merged.get(key) || {}
    const next = { ...previous }
    for (const field of header) {
      const value = String(row[field] ?? '')
      if (value !== '' || previous[field] === undefined) next[field] = value
    }
    next.date = row.date
    next[header[1]] = String(row[header[1]] ?? '')
    merged.set(key, next)
  }
  const fresh = [...merged.values()].map((row) => header.map((key) => String(row[key] ?? '')).join(','))
  const all = [headerLine, ...fresh].sort((a, b) => {
    if (a === headerLine) return -1
    if (b === headerLine) return 1
    const [dateA, nameA] = a.split(',')
    const [dateB, nameB] = b.split(',')
    return dateA === dateB ? nameA.localeCompare(nameB) : dateA.localeCompare(dateB)
  })
  writeFileSync(path, `${all.join('\n')}\n`, 'utf8')
  return all.length - 1
}

// ---- npm downloads ---------------------------------------------------------
const npmRows = []
for (const pkg of packages) {
  const [week, month] = await Promise.all([
    fetchJson(`https://api.npmjs.org/downloads/point/last-week/${pkg.name}`),
    fetchJson(`https://api.npmjs.org/downloads/point/last-month/${pkg.name}`),
  ])
  if (!week.data || week.data.error) console.warn(`[npm] ${pkg.name}: нет данных за неделю (${week.error || week.data?.error || week.status})`)
  if (!month.data || month.data.error) console.warn(`[npm] ${pkg.name}: нет данных за месяц (${month.error || month.data?.error || month.status})`)
  await new Promise((resolve) => setTimeout(resolve, 250))
  npmRows.push({
    date,
    package: pkg.name,
    version: pkg.version,
    downloads_week: week.data && !week.data.error ? week.data.downloads : '',
    downloads_month: month.data && !month.data.error ? month.data.downloads : '',
  })
}
const npmTotal = mergeCsv('npm-downloads.csv', ['date', 'package', 'version', 'downloads_week', 'downloads_month'], npmRows)

// ---- GitHub traffic --------------------------------------------------------
const headers = { accept: 'application/vnd.github+json' }
if (auth) headers.authorization = `Bearer ${auth}`
const repoInfo = await fetchJson(`https://api.github.com/repos/${repo}`, headers)
const views = auth ? await fetchJson(`https://api.github.com/repos/${repo}/traffic/views`, headers) : { status: 0, error: 'нет токена' }
const clones = auth ? await fetchJson(`https://api.github.com/repos/${repo}/traffic/clones`, headers) : { status: 0, error: 'нет токена' }
if (repoInfo.status !== 200) console.warn(`[github] не удалось прочитать репозиторий: ${repoInfo.error || repoInfo.status}`)
if (views.status !== 200) console.warn(`[github] traffic/views недоступен (нужен токен с push): ${views.error || views.status}`)
if (clones.status !== 200) console.warn(`[github] traffic/clones недоступен (нужен токен с push): ${clones.error || clones.status}`)

const repoRow = {
  date,
  repo,
  stars: repoInfo.data ? repoInfo.data.stargazers_count : '',
  forks: repoInfo.data ? repoInfo.data.forks_count : '',
  watchers: repoInfo.data ? repoInfo.data.subscribers_count : '',
  views_14d: views.data ? views.data.count : '',
  views_unique_14d: views.data ? views.data.uniques : '',
  clones_14d: clones.data ? clones.data.count : '',
  clones_unique_14d: clones.data ? clones.data.uniques : '',
}
const trafficTotal = mergeCsv(
  'github-traffic.csv',
  ['date', 'repo', 'stars', 'forks', 'watchers', 'views_14d', 'views_unique_14d', 'clones_14d', 'clones_unique_14d'],
  [repoRow],
)

// ---- summary ---------------------------------------------------------------
const weekSum = npmRows.reduce((sum, row) => sum + (Number(row.downloads_week) || 0), 0)
const monthSum = npmRows.reduce((sum, row) => sum + (Number(row.downloads_month) || 0), 0)
console.log(`stats ${date}: ${packages.length} пакетов, npm week=${weekSum}, npm month=${monthSum}`)
console.log(`CSV: ${join(outDir, 'npm-downloads.csv')} (${npmTotal} строк), ${join(outDir, 'github-traffic.csv')} (${trafficTotal} строка)`)
if (repoInfo.data) console.log(`repo ${repo}: stars=${repoRow.stars} views=${repoRow.views_14d}/${repoRow.views_unique_14d} unique, clones=${repoRow.clones_14d}/${repoRow.clones_unique_14d} unique`)
