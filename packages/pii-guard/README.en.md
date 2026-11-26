# dsh-ru-pii-guard

A DeepSeek Harness plugin for reversible masking: **the model provider sees
placeholders, while the agent, tools and session log keep the real values**.

The plugin intercepts outgoing LLM HTTP requests at the transport layer
(`undici.Dispatcher`), finds Russian personal data and common secrets in the
text, replaces them with deterministic tokens like `[[SNILS_ab12cd34]]`, and
restores the originals in the model response. The provider — and everything
between you and it — never receives the PII, while your session, tools and
history work with the real values.

This is not a log scrubber or a proxy: restoration happens inside the response
body, before the agent sees it.

## Why

- Sending real SNILS/INN/passport/card numbers and API keys to an external LLM is
  an avoidable leak channel. Masking on the wire closes exactly that channel.
- Reversibility matters: the agent must be able to read the model response and
  continue working with real values, not with `[[INN_...]]`.
- Placeholders are deterministic (HMAC over value and category), so the model and
  the prompt cache see stable tokens, and re-masking never corrupts the text.

## Installation

Requirements: DSH `>= 0.2.2-rc.1 < 0.4.0`, Node.js 20.19+/24.

1. **Web UI**: Settings → Plugins → install the `dsh-ru-pii-guard` bundle
   (from the npm registry or a local package directory).
2. **CLI**: `dsh plugin add dsh-ru-pii-guard`.
3. **Locally from sources**: in the package root, call `plugin_manager` with
   `action: install_bundle` and `target: <absolute package directory>`. For
   development you can also add a row to the profile's `cordis.patch.yml`:

```yaml
- insert:
    - id: ru-pii-guard
      name: dsh-ru-pii-guard
      config: { enabled: true }
```

After installation the plugin row shows its shield icon and description; the key
and the audit journal are created on the first activation.

Removal: disable the plugin in Settings or remove the bundle (`plugin_manager` →
`remove_bundle`). The dispatcher layer is uninstalled automatically on
dispose/reload.

## What a masked request looks like

Before (sent to the model):

```json
{
  "messages": [
    { "role": "user", "content": "Check the contract with Ivanov I.I., INN 7707083893, phone +7 999 123-45-67. Key sk-proj-abc..." }
  ]
}
```

After (what the provider sees):

```json
{
  "messages": [
    { "role": "user", "content": "Check the contract with [[FIO_a1b2c3d4]], INN [[INN_e5f6a7b8]], phone [[PHONE_0c1d2e3f]]. Key [[APIKEY_4f5a6b7c]]" }
  ]
}
```

The model answers using `[[INN_e5f6a7b8]]`; the plugin substitutes
`7707083893` back before the response reaches the body, tools and session log.

## What is masked

Russian identifiers (checksums/format are validated, not guessed):

| Category | Example | Rule |
|---|---|---|
| `SNILS` | `123-456-789 00` | SNILS checksum |
| `INN` | `7707083893`, `770708389301` | 10/12-digit checksums |
| `OGRN` / `OGRNIP` | 13 / 15 digits | check digit |
| `KPP` | `770701001` | format + "КПП" context |
| `BIK` | `044525225` | `04` prefix + context |
| `ACCOUNT` | 20-digit settlement account | validated against a nearby BIK, else context |
| `PASSPORT` | 4-digit series + 6-digit number | "passport/series/number" context, dates rejected |
| `OMS` | 16-digit medical policy | context |
| `CARD` | 13–19 digits | Luhn + real IIN prefixes |
| `PHONE` | `+7 999 123-45-67`, `8 (999) ...` | normalized, dates rejected |
| `EMAIL` | `user@example.ru` | format |
| `BIRTHDATE` | `12.03.1985`, `1985-03-12` | valid date 1900–2015 + "date of birth" context |
| `ADDRESS` | postal code + street/house | conservative patterns |
| `FIO` | `Иванов Иван Иванович` | Cyrillic, 2–3 capitalized words (heuristic, false positives possible) |
| `TERM` | your `dictionary` entries | literal, longest match |

Secrets:

- provider API keys and tokens (OpenAI, Anthropic, GitHub, GitLab, AWS, Google,
  Slack, Stripe, Telegram, HuggingFace, OpenRouter, npm, PyPI, etc.);
- JWTs (`eyJ...`), `Bearer <token>`;
- PEM private keys (`-----BEGIN ... PRIVATE KEY-----`), including truncated ones;
- passwords: `password=`, `пароль:`, URL credentials `scheme://user:pass@host`,
  `PGPASSWORD=`, and similar;
- generic `api_key=`, `secret=`, `token=` with values at least `minSecretLength`;
- cookies (**off by default**: `Cookie`/`Set-Cookie` are noisy and often break
  provider requests when masked).

## Configuration

All keys are optional; these are the defaults (`src/config.mjs`):

```yaml
- insert:
    - id: ru-pii-guard
      name: dsh-ru-pii-guard
      config:
        enabled: true            # master switch
        mode: enforce            # enforce | audit | off
        failClosed: true         # a masking failure blocks the request
        minSecretLength: 8
        promptHint: true         # system note: "do not rewrite placeholders"
        restore: true            # restore originals in the response
        dir: ''                  # empty -> <DSH_HOME>/pii-guard
        pii:
          snils: true
          inn: true
          ogrn: true
          ogrnip: true
          kpp: true
          bik: true
          account: true
          passport: true
          oms: true
          phone: true
          email: true
          card: true
          birthdate: true
          address: true
          fio: true
        secrets:
          apiKeys: true
          tokens: true
          passwords: true
          privateKeys: true
          secrets: true          # generic api_key=/secret=/token=
          cookies: false
        allowlist:
          values: []             # never mask these values
          patterns: []           # JS regex sources, e.g. '/^test-\\d+$/i'
        dictionary: []           # your own terms -> category TERM
        excludeHosts: []         # hosts left untouched (e.g. a local relay)
        audit:
          enabled: true
          retentionDays: 90      # 0 = keep forever
          dir: ''                # empty -> <plugin data dir>/audit
```

To change a single field, restate the row's complete `config` (a patch row replaces
it entirely) or use the built-in DSH `configEditor`. The HMAC key can be supplied by
the `PII_GUARD_KEY` environment variable (64 hex characters or base64 of 32 bytes);
it takes precedence over the key file.

`mode: audit` counts matches and writes the journal, but sends the original request and
leaves the response untouched — an observation mode before enabling masking. `mode: off`
fully disables the plugin, like `enabled: false`.

### Agent tools

When the `tools` service is available, the plugin registers:

- `pii_guard_status` — mode, key fingerprint, enabled categories, audit counters and
  paths. Never returns originals.
- `pii_guard_preview` — shows how a given text would be masked (masked fragment plus
  placeholders/counters) without sending it to the model.

## Limitations

- **Text only**, in JSON bodies of model requests. Images, scans, PDFs and
  attachments are neither OCRed nor masked.
- `thinking` / `redacted_thinking` blocks and their signatures are not masked: the
  provider verifies the reasoning block signature, and rewriting its text would break
  the request. Images and documents (base64) are left untouched as well.
- Not covered: direct `node:http`/`node:https` connections that bypass the undici
  dispatcher, worker threads, subprocesses, other applications, and requests made
  outside the DSH process. Covered: every provider going through `fetch()`
  (including plugin adapters), title/compaction requests and `dsh_session_log`
  exports.
- The DSH session log still stores **originals** — that is its purpose. The plugin
  protects against external leakage, not against compromise of the machine itself:
  disk encryption, access control and backups remain your responsibility.
- The model may rewrite a placeholder (spaces, brackets, typos). Restoration is
  tolerant: near-miss tokens are repaired, unrecognized ones are left as-is and
  counted.
- `failClosed: true` means a masking error blocks the request. If availability
  matters more to you than a potential leak, set it to `false` deliberately.
- Changing the key makes old placeholders in history unrestorable: rotate the key
  on a session/day boundary, not in the middle of a long conversation.
- `minSecretLength` can only raise the threshold: the secret detectors never look for
  values shorter than 8 characters (they are too easy to brute-force), and a value
  below 8 in the config is ignored.
- The plugin is **not a legal compliance tool for Russian Federal Law 152-FZ**
  and does not replace risk assessment, a data-processing agreement with the
  provider, or organizational measures. The operator decides whether the
  processing and transfer are lawful.

## Security

- **Fail-closed** by default: a masking failure aborts the request (`handler.onError`)
  instead of sending the original.
- **Audit without originals**: the journal `<data>/audit/YYYY-MM-DD.jsonl` stores only
  `ts`, `direction`, `host`, `model`, `category`, `placeholder`, `rule`,
  `valueFp` (HMAC of the value) and `occurrences`. No raw value, no source text, no
  nested objects — even if the transport layer passes them by mistake.
- **Key**: 32 random bytes in `<data>/pii-guard.key` with `0600` permissions
  (best-effort on Windows); `PII_GUARD_KEY` overrides the file. The key is never
  logged; only a fingerprint is exposed.
- **Network**: the plugin makes no network requests of its own and never sends the
  key or the journal anywhere.
- **Permissions**: the data directory is created with `0700`, audit files with
  `0600` (best-effort).
- **Retention**: old journal files are deleted according to `audit.retentionDays`.

## FAQ

**What does the provider see?**
Only masked text and placeholders. Real values stay inside the DSH process: session
log, tools, UI.

**Does it survive a restart?**
The placeholder → original mapping is never written to disk; it is rebuilt from the
original on every request. As long as the key is the same, tokens are stable. After a
key change, old placeholders in the model history cannot be restored — expected.

**Where is the data?**
`<DSH_HOME>/pii-guard/pii-guard.key` and `<DSH_HOME>/pii-guard/audit/*.jsonl` (or the
paths from `dir` / `audit.dir`). Deleting the key makes old tokens unrestorable.

**How do I disable it?**
`enabled: false` (or `mode: off`) in the plugin row config; you can also disable the
bundle in Settings or remove it. Disabling uninstalls the dispatcher — requests go
through unchanged, unmasked.

**Why do requests fail after enabling it?**
Most likely `failClosed: true` plus a masking failure, or the key failed to load (an
invalid `PII_GUARD_KEY`). Look for `ru-pii-guard:` lines in the DSH logs and fix the
config or the key.

**Can the audit journal recover an original?**
No. `valueFp` is an HMAC fingerprint: it correlates equal values across requests but
cannot restore them. The original remains in the DSH session log.

**How do I rotate the key?**
Delete the key file while the plugin is disabled (or call `rotateKey(dir)` from
`src/keys.mjs`) and restart DSH. With `PII_GUARD_KEY` set, change the environment
variable instead — the file is not used in that case.

## Development and tests

```powershell
node test/run-all.mjs    # from the package root; node --test is unavailable in the DSH sandbox
```

Layout: `index.mjs` (host half), `src/config.mjs`, `src/keys.mjs`, `src/audit.mjs`;
core: `src/engine.mjs`, `src/stream.mjs`, `src/dispatcher.mjs`; detectors:
`src/detect/ru.mjs`, `src/detect/secrets.mjs`.

## License

MIT, Copyright (c) 2026 maburykh-gif. See [LICENSE](LICENSE).

---

Built by [SEO Fortuna](https://seofortuna.ru) — an SEO and AI automation agency; the other DSH plugins live here too.
