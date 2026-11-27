import test from 'node:test'
import assert from 'node:assert/strict'

import {
  hardTokenCount,
  isSoftToken,
  rankHits,
  renderInjectText,
  routeSkipReason,
  scoreNote,
  searchBrain,
  stemWord,
  tokenize,
} from '../lib/core.js'

/** Build an indexed note from a path and body. */
function note(path, body) {
  return {
    path,
    displayPath: path,
    tokens: tokenize(path + '\n' + body),
    title: path.split('/').pop().replace(/\.md$/, ''),
    snippet: body,
    size: body.length,
  }
}

test('tokenize indexes Cyrillic instead of dropping it', () => {
  const tokens = tokenize('Перегрузка контекста память')
  assert.ok(tokens.size > 0)
  assert.ok([...tokens].some(token => token.startsWith('перегруз')))
  assert.ok(![...tokens].every(token => isSoftToken(token)))
})

test('light stemmer collapses Russian inflection', () => {
  const forms = ['контекста', 'контексте', 'контекстов', 'контекст']
  const stems = new Set(forms.map(stemWord))
  assert.equal(stems.size, 1)
})

test('long ASCII words add soft trigrams, short ones do not', () => {
  const long = tokenize('obsidian')
  assert.ok([...long].some(isSoftToken))
  const short = tokenize('dsh')
  assert.equal(hardTokenCount(short), 1)
  assert.equal([...short].filter(isSoftToken).length, 0)
})

test('a Russian query finds a Russian note (regression)', () => {
  const notes = [
    note('04-Archive/2026-11-11-context.md', 'Перегрузка контекста: маршрутизация памяти и бюджет символов.'),
    note('Проекты/site.md', 'Наполнение сайта клиники контентом, Bitrix, 97 страниц услуг.'),
  ]
  const hits = searchBrain(notes, tokenize('перегрузка контекста память'), 5, 0.5)
  assert.equal(hits.length, 1)
  assert.match(hits[0].path, /context/)
})

test('soft trigrams alone do not beat a whole-word match', () => {
  const wordNote = note('a.md', 'memory management')
  const noiseNote = note('b.md', 'нагрузки на сервер')
  const hits = searchBrain([wordNote, noiseNote], tokenize('memory'), 5, 0.01)
  assert.equal(hits[0].path, 'a.md')
})

test('coverage bonus prefers the note that covers the whole query', () => {
  const narrow = note('narrow.md', 'маршрутизация памяти')
  const broad = note('broad.md', 'маршрутизация памяти бюджет контекст перегрузка')
  const query = tokenize('перегрузка контекста маршрутизация')
  const df = new Map()
  const scoreNarrow = scoreNote(narrow, query, df, { totalDocuments: 2 })
  const scoreBroad = scoreNote(broad, query, df, { totalDocuments: 2 })
  assert.ok(scoreBroad.coverage > scoreNarrow.coverage)
  assert.ok(scoreBroad.score > scoreNarrow.score)
})

test('reranker prefers fresh stream notes and penalizes already injected ones', () => {
  const now = Date.parse('2026-11-27T00:00:00Z')
  const hits = [
    { path: '04-Archive/2026-11-26-a.md', title: 'a', score: 10, coverage: 0.5, matched: [], tier: 'stream', snippet: 'x' },
    { path: '04-Archive/2025-01-01-b.md', title: 'b', score: 10, coverage: 0.5, matched: [], tier: 'stream', snippet: 'x' },
  ]
  const ranked = rankHits(hits, { now, previousPaths: new Set(['04-Archive/2026-11-26-a.md']) })
  assert.equal(ranked[0].path, '04-Archive/2025-01-01-b.md')
  assert.ok(ranked[0].ranked > ranked[1].ranked)
})

test('routing skips continuations and code-only turns but never a question', () => {
  assert.equal(routeSkipReason('да'), 'short-continuation')
  assert.equal(routeSkipReason('продолжай'), 'short-continuation')
  assert.equal(routeSkipReason('npm install && git push\ngit status'), 'code-only')
  assert.equal(routeSkipReason('Почему память не находится?'), undefined)
  assert.equal(routeSkipReason('ok'), 'short-continuation')
})

test('injection respects the character budget', () => {
  const hits = [
    {
      path: '02-Projects/long.md',
      title: 'long',
      score: 9,
      coverage: 1,
      matched: ['память'],
      tier: 'distilled',
      snippet: 'очень длинный текст '.repeat(200),
      ranked: 9,
    },
  ]
  const text = renderInjectText('память', hits, { maxChars: 900 })
  assert.ok(text.length <= 900, `expected <= 900, got ${text.length}`)
  assert.match(text, /Obsidian memory/)
})
