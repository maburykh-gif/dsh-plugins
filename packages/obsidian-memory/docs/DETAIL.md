# Obsidian memory — what it does

## Retrieval

Every user turn runs a lookup against the vault index:

1. **Tokenize** the turn's text. Any letter script is indexed: Latin, Cyrillic,
   Greek, Armenian, Hebrew, Arabic and CJK (bigrams). Words are lower-cased,
   English/Russian stopwords are dropped, and a light suffix stemmer collapses
   inflected forms (`контекста` / `контексте` / `контекстов` → one stem).
   Long ASCII words additionally emit *soft* trigrams marked with `~`, which
   absorb typos at a 0.25 weight so they never outvote a whole-word hit.
2. **Score** every note: `tierWeight x idf x tokenWeight`, plus a bonus when a
   query word is in the file name, plus a quadratic bonus for query coverage
   (how much of the query the note covers). Notes below the threshold are not
   hits.
3. **Rerank** the top candidates. Signals: lexical score, coverage, distilled
   tier, recency for dated stream notes, pinned pages, a penalty for notes
   already injected this session, and a penalty for very large notes.
   `brainRerankMode: llm` asks the configured small model to order the same
   candidates; a timeout, an unconfigured route or an unparsable answer falls
   back to the deterministic ranking.
4. **Render** at most `brainRetrievalTopK` notes inside
   `brainRetrievalMaxChars`. The preferences page is injected as a separate
   block of at most 400 characters. An empty result injects nothing.

## Routing

Retrieval is skipped when it cannot help: pure continuations (`ok`,
`continue`, `давай`), turns that are mostly shell/code with almost no natural
language, and messages shorter than three words without a question. Any
question mark or question word disables the skip. `brainRouteSkip: false`
turns the gate off.

## Budget

The character cap is the contract. At the defaults (`topK: 3`,
`maxChars: 1800`) a turn costs at most ~1800 characters of notes, plus ~400 for
preferences, plus a short instruction block. Nothing is injected when no note
passes the threshold.

## Tools

- `obsidian_search` — keyword search over the index.
- `obsidian_brief` — 3 distilled pages relevant to the task, 3 latest archive
  notes, and the preferences page; a cheap way to load context once per task.
- `obsidian_read_note` — one note with parsed frontmatter.
- `obsidian_brain` — the effective policy and the process counters
  (`injected`, `injectedChars`, `injectedNotes`, `skippedNoHit`,
  `skippedByRoute`, `used`, `errors`).
- `obsidian_sync_session` — archive this session into `04-Archive/` and link it
  from the archive index note; idempotent by date + short session id.

## Limitations

- Lexical retrieval: pure synonyms with different stems are missed, and `llm`
  rerank only reorders what stage 1 found.
- The stemmer is suffix stripping, not morphology.
- Archiving follows one convention (`04-Archive/<date>-<shortId>-<title>.md`
  plus an index note); a different vault layout needs code changes.
- Injected memory is a user-role message with `source.kind = 'obsidian-brain'`;
  it is excluded from turn detection and from distillation, but it is visible
  in the transcript.
