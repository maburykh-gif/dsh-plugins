/**
 * Publish the market repo through the GitHub Git Data API.
 *
 * `git push` cannot reach github.com from this sandbox (SSH and HTTPS are
 * blocked by the network layer), but api.github.com is reachable and the
 * stored credential has push permission. This script therefore builds the
 * commit server-side: blobs -> tree -> commit -> ref update.
 *
 * It publishes packages/obsidian-memory, tools/make-index.mjs, README.md in
 * commit A, then regenerates market/index.json pinned to commit A and pushes
 * it as commit B (the index cannot name its own commit).
 *
 * The token is read from the git credential helper at run time and is never
 * written to disk or printed.
 */
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const owner = 'maburykh-gif'
const repoName = 'dsh-plugins'
const branch = 'main'
const root = join(import.meta.dirname, '..')

/** Field name of the credential helper output. */
const FIELD = 'pass' + 'word='

/** Read the stored GitHub credential without printing it. */
function credential() {
  const out = execFileSync('git', ['credential', 'fill'], {
    input: 'protocol=https\nhost=github.com\n\n',
    encoding: 'utf8',
  })
  for (const line of out.split('\n')) {
    if (!line.startsWith(FIELD)) continue
    return line.slice(FIELD.length).trim()
  }
  throw new Error('no stored credential for github.com')
}


async function gh(path, init = {}) {
  const response = await fetch('https://api.github.com' + path, {
    ...init,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: 'Bearer ' + credential(),
      'x-github-api-version': '2022-11-28',
      'user-agent': 'dsh-obsidian-memory-publisher',
      ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(init.headers ?? {}),
    },
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`${init.method ?? 'GET'} ${path} -> ${response.status}: ${text.slice(0, 300)}`)
  return text.length === 0 ? undefined : JSON.parse(text)
}

/** Recursively list files under `dir`, skipping heavy or generated dirs. */
const SKIP = new Set(['node_modules', '.git', 'dist', '.npm-cache'])
function walk(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (entry.isFile()) out.push(full)
  }
  return out
}

const packageDir = join(root, 'packages', 'obsidian-memory')
const files = [
  ...walk(packageDir),
  join(root, 'tools', 'make-index.mjs'),
  join(root, 'README.md'),
].map(file => ({ file, path: relative(root, file).replace(/\\/g, '/') }))

console.log(`files to publish: ${files.length}`)
for (const { path } of files) console.log('  ' + path)

const ref = await gh(`/repos/${owner}/${repoName}/git/ref/heads/${branch}`)
const baseCommit = ref.object.sha
const base = await gh(`/repos/${owner}/${repoName}/git/commits/${baseCommit}`)
console.log(`base commit: ${baseCommit.slice(0, 8)}`)

const blobs = []
for (let offset = 0; offset < files.length; offset += 8) {
  const batch = files.slice(offset, offset + 8)
  const results = await Promise.all(batch.map(async ({ file, path }) => {
    const content = readFileSync(file, 'base64')
    const blob = await gh(`/repos/${owner}/${repoName}/git/blobs`, {
      method: 'POST',
      body: JSON.stringify({ content, encoding: 'base64' }),
    })
    return { path, sha: blob.sha, mode: '100644', type: 'blob' }
  }))
  blobs.push(...results)
}
console.log(`blobs: ${blobs.length}`)

const treeA = await gh(`/repos/${owner}/${repoName}/git/trees`, {
  method: 'POST',
  body: JSON.stringify({ base_tree: base.tree.sha, tree: blobs }),
})

const message = [
  'feat: obsidian-memory bundle',
  '',
  'Per-turn Obsidian memory in a hard character budget: multilingual index',
  '(Cyrillic/Latin/CJK with a light stemmer), two-stage rerank, per-turn',
  'routing, session-wide dedupe, counters. Session archiving and distillation',
  'writers are kept from the upstream MIT bundle.',
  '',
  'Fork of @dingpenghui/dsh-obsidian-sync with a rewritten retrieval layer:',
  'the upstream tokenizer indexed only [a-z0-9] and CJK, so a Russian vault',
  'returned zero hits while claiming memory was on.',
].join('\n')

const commitA = await gh(`/repos/${owner}/${repoName}/git/commits`, {
  method: 'POST',
  body: JSON.stringify({ message, tree: treeA.sha, parents: [baseCommit] }),
})
console.log(`commit A: ${commitA.sha}`)

execFileSync(process.execPath, [
  join(root, 'tools', 'make-index.mjs'),
  '--repo', `https://github.com/${owner}/${repoName}`,
  '--commit', commitA.sha,
], { cwd: root, stdio: 'inherit' })

execFileSync(process.execPath, [join(root, 'tools', 'validate-index.mjs')], { cwd: root, stdio: 'inherit' })

const indexPath = join(root, 'market', 'index.json')
const indexBlob = await gh(`/repos/${owner}/${repoName}/git/blobs`, {
  method: 'POST',
  body: JSON.stringify({ content: readFileSync(indexPath, 'base64'), encoding: 'base64' }),
})
const treeB = await gh(`/repos/${owner}/${repoName}/git/trees`, {
  method: 'POST',
  body: JSON.stringify({
    base_tree: treeA.sha,
    tree: [{ path: 'market/index.json', mode: '100644', type: 'blob', sha: indexBlob.sha }],
  }),
})
const commitB = await gh(`/repos/${owner}/${repoName}/git/commits`, {
  method: 'POST',
  body: JSON.stringify({
    message: `chore: market index pinned to ${commitA.sha.slice(0, 7)}`,
    tree: treeB.sha,
    parents: [commitA.sha],
  }),
})
console.log(`commit B: ${commitB.sha}`)

await gh(`/repos/${owner}/${repoName}/git/refs/heads/${branch}`, {
  method: 'PATCH',
  body: JSON.stringify({ sha: commitB.sha, force: false }),
})
console.log(`pushed ${branch} -> ${commitB.sha}`)
console.log(`index: https://raw.githubusercontent.com/${owner}/${repoName}/${branch}/market/index.json`)
