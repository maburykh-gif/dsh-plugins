/**
 * Dry-run the retrieval pipeline against a real vault, without DSH.
 *
 *   node scripts/verify-retrieval.mjs "D:/path/to/vault" "перегрузка контекста"
 *
 * Builds the index with the plugin's own tokenizer/scorer/reranker, prints the
 * hits and the rendered injection block, and reports its character cost. This
 * is how the "Russian vault returns nothing" regression was verified fixed.
 */
import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'

import { rankHits, renderInjectText, searchBrain, tokenize } from '../src/brain-core.ts'

const [vault, ...queryParts] = process.argv.slice(2)
if (vault === undefined || queryParts.length === 0) {
  console.error('usage: node scripts/verify-retrieval.mjs <vault> <query...>')
  process.exit(2)
}
const query = queryParts.join(' ')
const SKIP = new Set(['.obsidian', '.git', 'node_modules'])

/** Collect every Markdown note under the vault. */
async function walk(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...await walk(full))
    else if (entry.name.endsWith('.md')) out.push(full)
  }
  return out
}

const files = await walk(vault)
const notes = []
for (const file of files) {
  const body = await readFile(file, 'utf8')
  const path = relative(vault, file).replace(/\\/g, '/')
  notes.push({
    path,
    displayPath: file,
    tokens: tokenize(path + '\n' + body),
    title: path.split('/').pop().replace(/\.md$/, ''),
    snippet: body,
    size: body.length,
  })
}

const started = Date.now()
const lexical = searchBrain(notes, tokenize(query), notes.length, 2.5)
const ranked = rankHits(lexical).slice(0, 3)
const text = renderInjectText(query, ranked, { maxChars: 1800 })

console.log(`vault: ${vault}`)
console.log(`notes: ${notes.length}, indexed tokens: ${new Set(notes.flatMap(n => [...n.tokens])).size}`)
console.log(`query: "${query}" -> ${tokenize(query).size} tokens`)
console.log(`lexical hits: ${lexical.length}, took ${Date.now() - started} ms`)
for (const hit of ranked) {
  console.log(`  ${hit.ranked.toFixed(2).padStart(7)}  [${hit.tier}]  ${hit.path}  (coverage ${hit.coverage.toFixed(2)})`)
}
console.log(`\ninjection: ${text.length} chars\n`)
console.log(text)
