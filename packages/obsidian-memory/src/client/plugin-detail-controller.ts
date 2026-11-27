/**
 * Staged form for the dsh-obsidian-memory detail page: bridges the host
 * settings namespace to the save controls in `plugins.bundle.config` /
 * `plugins.row.config` (same model as ui-settings-shell's ShellCardController).
 */
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import {
  SettingsFormModel,
  type SettingsFieldState,
  type SettingsFormActions,
  type SettingsFormScope,
  type SettingsFormShell,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { ObsidianMemorySettings } from '../shared.ts'

/** Form state rendered by the detail page. */
export interface ObsidianMemoryPageState extends SettingsFormShell {
  vaultPath: SettingsFieldState
  searchEnabled: SettingsFieldState
  indexRefreshMs: SettingsFieldState
  brainRetrieval: SettingsFieldState
  brainRetrievalTopK: SettingsFieldState
  brainRetrievalMaxChars: SettingsFieldState
  brainRerankMode: SettingsFieldState
  brainDistilledPrefixes: SettingsFieldState
}

/** Face injected into the detail page component. */
export interface ObsidianMemoryPageFace extends SettingsFormActions {
  hooks: {
    /** Page snapshot, bound by the renderer as useObsidianMemoryPage. */
    obsidianMemoryPage: SnapshotStore<ObsidianMemoryPageState>
  }
}

/** A string field: trimmed value, empty means "reset to default". */
function textFieldSpec(field: keyof ObsidianMemorySettings) {
  return {
    field,
    format: (value: unknown) => (typeof value === 'string' ? value : ''),
    parse: (text: string) => {
      const trimmed = text.trim()
      if (trimmed === '') return { kind: 'clear' as const }
      return { kind: 'set' as const, value: trimmed }
    },
  }
}

/** A positive integer field (`indexRefreshMs`, `brainRetrievalTopK`, ...). */
function numberFieldSpec(field: keyof ObsidianMemorySettings, min: number) {
  return {
    field,
    format: (value: unknown) => (typeof value === 'number' ? String(value) : ''),
    parse: (text: string) => {
      const trimmed = text.trim()
      if (trimmed === '') return { kind: 'clear' as const }
      const n = Number(trimmed)
      if (!Number.isFinite(n) || n < min || !Number.isInteger(n)) return undefined
      return { kind: 'set' as const, value: n }
    },
  }
}

/**
 * A boolean field rendered as a Switch: `format` maps the boolean to
 * 'true'/'false' text (the page compares `text === 'true'`), `parse` maps it
 * back. Empty text resets to the default.
 */
function boolFieldSpec(field: keyof ObsidianMemorySettings) {
  return {
    field,
    format: (value: unknown) => (typeof value === 'boolean' ? String(value) : ''),
    parse: (text: string) => {
      const trimmed = text.trim().toLowerCase()
      if (trimmed === 'true') return { kind: 'set' as const, value: true }
      if (trimmed === 'false') return { kind: 'set' as const, value: false }
      if (trimmed === '') return { kind: 'clear' as const }
      return undefined
    },
  }
}

/** Adapter from the namespace `ConfigForm` to the staged form scope. */
function asFormScope(scope: ConfigForm<ObsidianMemorySettings>): SettingsFormScope<ObsidianMemorySettings> {
  return {
    getSnapshot: () => {
      const s = scope.getSnapshot()
      return {
        status: s.status,
        value: s.value,
        base: s.base,
        user: s.user,
        writable: s.writable,
        revision: s.revision,
      }
    },
    subscribe: (listener) => scope.subscribe(listener),
    mutate: (ops, expectedRevision) => scope.mutate(ops as never, expectedRevision),
  }
}

/** Detail-page form controller. */
export class ObsidianMemoryPageController {
  private readonly form: SettingsFormModel<ObsidianMemorySettings>
  private readonly store: SnapshotStore<ObsidianMemoryPageState>

  /** @param scope - Shared config form of the settings namespace. */
  constructor(scope: ConfigForm<ObsidianMemorySettings>) {
    this.form = new SettingsFormModel(asFormScope(scope), [
      textFieldSpec('vaultPath'),
      boolFieldSpec('searchEnabled'),
      numberFieldSpec('indexRefreshMs', 5000),
      boolFieldSpec('brainRetrieval'),
      numberFieldSpec('brainRetrievalTopK', 1),
      numberFieldSpec('brainRetrievalMaxChars', 400),
      textFieldSpec('brainRerankMode'),
      textFieldSpec('brainDistilledPrefixes'),
    ])
    this.store = this.form.bind(() => this.projection())
  }

  private projection(): ObsidianMemoryPageState {
    return {
      ...this.form.shell(),
      vaultPath: this.form.field('vaultPath'),
      searchEnabled: this.form.field('searchEnabled'),
      indexRefreshMs: this.form.field('indexRefreshMs'),
      brainRetrieval: this.form.field('brainRetrieval'),
      brainRetrievalTopK: this.form.field('brainRetrievalTopK'),
      brainRetrievalMaxChars: this.form.field('brainRetrievalMaxChars'),
      brainRerankMode: this.form.field('brainRerankMode'),
      brainDistilledPrefixes: this.form.field('brainDistilledPrefixes'),
    }
  }

  /** Build the face injected into the detail page slot. */
  inject(): ObsidianMemoryPageFace {
    return { hooks: { obsidianMemoryPage: this.store }, ...this.form.actions() }
  }

  /** Release form subscriptions. */
  dispose(): void {
    this.form.dispose()
  }
}
