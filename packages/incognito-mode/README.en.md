# Incognito mode for DeepSeek Harness

**Package:** `dsh-incognito-mode` · **Version:** 1.1.1 · **License:** MIT

An **Incognito** toggle in the composer tool row. While it is on, new conversations
live only in the DSH process memory: the session log is never written to disk, the
conversation id never reaches the workspace index, and attachments are refused. The
conversation is gone when DSH exits.

The plugin leaves existing conversations untouched and does not scrub anything that
was stored before it was switched on.

## At a glance

- Switch it on, start a new conversation, and nothing about it is persisted locally.
- The conversation still works normally: it appears in the sidebar and survives a
  page reload while the DSH process is running.
- Switch it off or quit DSH: the conversation disappears and cannot be resumed.

## Why

DSH keeps conversation history locally so chats can be resumed after a restart. For
sensitive work — internal documents, personal data, drafts — that persistence may be
unwanted. Incognito moves **new** conversations to process memory and keeps them out
of the local indexes.

## Where the toggle is

In the composer tool row, left of the input (`conversation.input.left` slot). The
pill shows:

- **"Incognito off"** — normal mode, conversations are persisted;
- **"Incognito on"** — new conversations are memory-only.

The toggle state is stored in the profile and survives a restart. Existing
conversations keep their current storage; flipping the toggle never restarts a
running reply.

## What stops being written

| Location | Normal conversation | Incognito conversation |
|---|---|---|
| `%USERPROFILE%\.dsh\sessions\…` | session log (JSONL + Zstandard) | no session directory |
| `%USERPROFILE%\.dsh\storages\session_projcache` | projection checkpoints: title, first prompt | checkpoints skipped |
| `%USERPROFILE%\.dsh\storages\workspace.json` | conversation id in the workspace | id never reaches the file |
| `%USERPROFILE%\.dsh\attachments` | attachments, images | saving is refused with an error |
| DSH process memory | — | the whole log until the toggle goes off or the process exits |

The sidebar still lists the conversation, it can be continued, and a page reload
keeps it open while the Host process lives.

## What happens when you switch it off

- The change applies immediately, without a restart and without interrupting an
  in-flight answer.
- In-memory logs are dropped. Because they were never written, there is nothing to
  clean up: the conversation disappears with them.
- Conversations created before the toggle was switched on are untouched.
- The toggle position is saved and restored after a DSH restart.

## Limits

1. **The model provider still receives the conversation.** Incognito controls local
   storage only. Prompts go to the configured API endpoint under that provider's
   retention policy. It does not disable profile network telemetry either.
2. **Only conversations created while the toggle is on are affected.** Earlier logs
   are neither retracted nor scrubbed.
3. **The workspace file is still touched.** Creating an incognito chat rewrites
   `workspace.json`; its content stays the same (no id, title or prompt), but its
   modification time moves.
4. **Ids left by earlier builds** are removed when the toggle goes off with that id
   still in memory, or pruned at the next ordinary workspace mutation.
5. **PII-guard audit.** If `dsh-ru-pii-guard` is installed it keeps its own audit
   metadata (category, rule, placeholder, HMAC fingerprint — not the values). This
   bundle does not intercept it.
6. **Attachments are unavailable** by design: silently storing an image would
   contradict the mode.
7. **Memory grows with the conversation** until the toggle goes off or the process
   exits.

## Requirements

- DeepSeek Harness **0.2.2-rc.1 or newer** (Desktop or a Web profile with the Web UI).
- No API keys, no external services, no extra dependencies.

## Installation

See `README-INSTALL.md` in the installation kit. In short:

1. **From the plugin catalog:** Plugins → Discover → find "Incognito mode" →
   Install → enable the bundle → refresh the page.
2. **From a folder:** unpack the archive, open Plugins → Add plugin, and select the
   `incognito-mode` folder that contains `package.json`.
3. **From a `.tgz`:** call `plugin_manager` `install_bundle` with the absolute path to
   `dsh-incognito-mode-1.1.1.tgz`.

## Verify it works

1. Turn Incognito on and start a new conversation.
2. Send a message; the conversation appears in the sidebar.
3. Reload the page; the conversation still opens.
4. Confirm that no new directory appeared under `%USERPROFILE%\.dsh\sessions`.
5. Confirm that the conversation id is absent from
   `%USERPROFILE%\.dsh\storages\workspace.json`.
6. Turn the toggle off: the conversation disappears. A DSH restart has the same
   effect.

## Configuration

The only setting is the toggle itself:

```yaml
plugins:
  incognito-mode:
    enabled: true   # volatile: applies immediately, no reload
```

Set it manually only for non-standard deployments where incognito should default to
on. The composer pill is the normal control.

## Removal

Plugins → "Incognito mode" card → Remove → confirm → refresh. Unsaved conversations
disappear with the DSH process. The plugin creates no files or directories of its
own.

## How it works

- **Host** (`index.js`) decorates the live `ctx.sessionPersistence` backend in place:
  sessions created while the toggle is on get an in-memory `SessionHandle` and never
  open a file. It also skips projection checkpoints, refuses attachments and filters
  the durable workspace projection; the live workspace entity keeps the id, so the
  sidebar still lists the chat.
- **Client** (`client.js`) registers the pill in `conversation.input.left` and reads
  and writes the volatile `enabled` field through `ctx.configForms`.

State and logs live in a process-wide registry, so a profile recomposition neither
loses an open conversation nor forgets hidden ids.

See `docs/DETAIL.ru.md` (Russian) and `docs/DETAIL.md` (English) for the full design
notes and verified behaviour.

## License

MIT. See [LICENSE](./LICENSE).
