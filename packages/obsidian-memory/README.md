# dsh-obsidian-memory

Memory from an Obsidian vault for [DeepSeek Harness](https://github.com/deepseek-ai):
every user turn retrieves the few notes that matter, injects them inside a hard
character budget, and the same plugin archives sessions back into the vault.

The design goal is the opposite of "put the vault in the prompt": memory is a
retrieval problem with a budget, not a dumping problem.

> **Совместимость:** в DSH 0.2.2-rc.5 пакет `@deepseek-ai/dsh-client-ui-primitives` отсутствует, поэтому кастомная страница настроек плагина отключена. Хостовая часть (память, поиск, архивация) работает; `vaultPath` и остальные параметры задаются в `cordis.patch.yml` профиля (строка `dsh-obsidian-memory`).

## Why this exists

A naive Obsidian integration fails in two directions:

1. **Too much context** — feeding whole notes or "the last N sessions" burns
   tens of thousands of tokens per turn.
2. **No context at all** — the usual lexical index tokenizes `[a-z0-9]` and CJK
   only, so a Russian/Ukrainian/Greek vault silently returns zero hits while
   the UI claims memory is enabled.

This plugin fixes both: a tokenizer that covers any letter script, a
two-stage retrieval (score → rerank), a routing gate that skips turns that
cannot use memory, and counters that show what was actually injected.

## What it does

- **Per-turn memory injection.** Before each user turn the most relevant vault
  notes are retrieved and injected as a user message. Budget: `topK` notes
  (default 3) and `brainRetrievalMaxChars` characters (default 1800, hard cap
  8000). Nothing relevant → nothing injected.
- **Two-stage retrieval.** Stage 1 scores every note with IDF-weighted token
  hits (tier weight, title bonus, query coverage). Stage 2 reranks the top
  candidates using coverage, tier, recency, pinned pages, and a penalty for
  notes already injected this session. `brainRerankMode: llm` additionally lets
  the configured small model order the candidates; any failure falls back to
  the deterministic ranking.
- **Routing.** Continuation ("ok", "continue") and code-only turns skip the
  lookup; a question always wins. Session-wide dedupe stops the same note from
  occupying the budget turn after turn.
- **Long-term preferences.** One page (`brainPreferencePath`) is injected as a
  separate small block, so "who the user is" does not compete with task hits.
- **On-demand tools.** `obsidian_search`, `obsidian_brief`, `obsidian_read_note`
  cost no tokens unless called; `obsidian_brain` shows the policy and counters.
- **Session archiving.** `obsidian_sync_session` writes an idempotent note into
  `04-Archive/` (key: date + short session id) and appends the entry to the
  dated section of the index note.
- **Optional distillation.** `brainAutoUpdate: true` uses a small model at turn
  end to write the turn's conclusion into the vault (off by default).

## Install

From the DSH plugin manager (a local directory or a packed tarball):

```bash
dsh plugin --profile <profile> add ./dsh-obsidian-memory
```

Or install the bundle directory through **Plugins → Add plugin**, then open the
plugin's page and set `vaultPath`.

Requires DSH `>=0.2.0-rc.1 <0.3.0-0`. The plugin declares DSH packages as
*peer* dependencies only: a second copy of `@deepseek-ai/dsh-tools` in the
profile breaks tool dispatch (the scheduler symbol is module-local).

## Configuration

| Key | Default | Meaning |
| --- | --- | --- |
| `vaultPath` | `E:/dsh-workspace/obsidian-vault` | Absolute path of the vault |
| `searchEnabled` | `true` | Register the on-demand search tools |
| `indexRefreshMs` | `60000` | Incremental index rebuild interval (min 5000) |
| `brainRetrieval` | `true` | Per-turn retrieval + injection |
| `brainRetrievalTopK` | `3` | Max notes per injection (1..8) |
| `brainRetrievalMaxChars` | `1800` | Injection character cap (400..8000) |
| `brainRetrievalMinScore` | `2.5` | Relevance threshold |
| `brainRetrievalTimeoutMs` | `1500` | Index/read wait budget |
| `brainRerankMode` | `heuristic` | `heuristic` \| `llm` \| `off` |
| `brainRouteSkip` | `true` | Skip continuation/code-only turns |
| `brainSessionDedupe` | `true` | Down-weight notes already injected |
| `brainDistilledPrefixes` | PARA + localized names | Folders with x2 weight |
| `brainPreferencePath` | `03-Areas/preferences.md` | Long-term constraints page |
| `brainInstructionLocale` | `en` | `en` \| `ru` injection instruction |
| `brainAutoUpdate` | `false` | Per-turn distillation (extra model call) |
| `brainReviewRituals` | `false` | Inherited 22:00/22:30 vault rituals (write + optional git push) |

Set `brainDistilledPrefixes` to your real folder names. With the default
English/Russian PARA names, a vault whose folders are called something else
still works, but every note lands in the `stream` tier and loses the x2 weight.

## Cost model

Per turn, worst case: `brainRetrievalMaxChars` characters of notes plus a
~400-character preferences block plus a fixed instruction. At the defaults that
is under 1 % of a 128k window; an irrelevant turn costs zero because the
threshold and the routing gate return nothing. `obsidian_brain` reports
`injectedChars`, `injectedNotes`, `skippedByRoute`, `skippedNoHit` and `used`
(the answer mentioned an injected title — a heuristic, not proof).

## Limitations

- Retrieval is lexical, not semantic. Synonyms with different stems are missed;
  `brainRerankMode: llm` only helps to order what the lexical stage already
  found.
- The stemmer is deliberately crude (suffix stripping), not a full morphological
  analyser.
- Archiving assumes the vault's `04-Archive/` layout and its index note name;
  adjust the code for a different convention.
- Writing into a vault outside the workspace needs `danger-full-access`
  permission for that write.
- The client bundle provides the settings page only; no visual vault browser.

## License

MIT. Derived from `@dingpenghui/dsh-obsidian-sync` — see [NOTICE](./NOTICE).
