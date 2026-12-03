# Incognito mode

An ON/OFF switch in the composer tool row. While it is on, conversations started
from that point keep their session log in the Host process's memory instead of
writing it into the DSH home directory.

## What the switch does

The Host half decorates the mounted session-persistence backend in place: the
agent loop resolves that backend on every session creation, so a session created
while the switch is on receives an in-memory `SessionHandle` and never opens a
file. Existing handles keep working, no plugin or backend is restarted, and the
switch can be flipped at any moment without interrupting a running reply.

Turning the switch off drops the in-memory logs. Because they were never
written, there is no directory to clean up: the conversation disappears with
them.

## The workspace index

A new conversation reaches a second durable place besides its log: the API
gateway attaches it to a workspace, which writes the session id into
`<DSH_HOME>/storages/workspace.json`. The Host half leaves `attachSession`
running — its header/cwd validation and its in-memory accounting are wanted —
and filters only the durable projection. The id stays on the live workspace
entity, so the sidebar keeps listing the chat and a page reload can still reopen
it while the Host process lives, while the file never learns the id. Turning the
switch off detaches those ids from the in-memory accounts too.

The browser half learns Workspace membership from the Workspace feed, which
projects durable `domain/changed` records — and those never carry an incognito
id. The Host half therefore re-publishes each Workspace change with the hidden
ids restored, marked as its own synthetic notification so its listener ignores
the echo. Without that correction the composer's workspace chip stays empty and
the composer refuses input for a freshly created incognito chat until the page
is reloaded.

The in-memory logs and the set of hidden ids live on a process-wide registry
rather than in module scope, so a plugin reload (profile recomposition) neither
loses an open conversation nor forgets which ids must stay out of the index.

## Verified behaviour

- A session created with the switch on writes no file under `<DSH_HOME>/sessions`.
- Such a session still lists, renders, and survives a page reload while the Host
  process lives, because the in-memory record is merged into `list`/`stat`/`open`.
- A freshly created incognito chat is usable immediately: the composer's
  workspace chip resolves and input is accepted without a page reload, because
  the Host re-publishes the Workspace change with the hidden id restored.
- Projection checkpoints are skipped for those sessions, so the derived cache
  under `<DSH_HOME>/storages` does not receive the title or the first prompt.
- The workspace record in `storages/workspace.json` never gains the incognito
  session id, while the sidebar still shows the chat.
- Attachment saves are refused with an explicit error instead of being written
  under `<DSH_HOME>/attachments`, which is content-addressed and out of reach of
  any per-session policy.
- The record disappears when the Host process exits, and the conversation cannot
  be resumed afterwards. This is the intended behaviour, not a defect.

## Limits you should know about

1. **The model provider still receives the conversation.** Incognito controls
   local storage only. The prompt is sent to the configured API endpoint and is
   subject to that provider's retention policy, which this plugin cannot change.
2. **The switch applies to conversations created while it is on.** A
   conversation that was already being written keeps its on-disk log; turning
   the switch on does not retract or scrub what was stored earlier.
3. **The workspace file is still touched.** Creating an incognito chat makes the
   domain write the workspace record; the content stays byte-for-byte the same
   (no session id, no title, no prompt) but the file's modification time moves.
4. **Ids written by earlier builds stay until pruned.** A session id that
   reached `workspace.json` before this build (or while the plugin was not
   loaded) is removed when the switch is turned off with that id still in
   memory, otherwise it is pruned by the registry at the next ordinary
   workspace mutation.
5. **The PII-guard plugin keeps its own audit metadata.** That plugin records
   category, rule, placeholder and an HMAC fingerprint of each masked value, not
   the values themselves; this bundle does not intercept it.
6. **Attachments are unavailable while the switch is on.** Refusing them is
   deliberate: silently storing an image on disk would contradict the mode.
7. **Memory grows with the conversation.** The log lives in RAM until the switch
   is turned off or the process exits.
