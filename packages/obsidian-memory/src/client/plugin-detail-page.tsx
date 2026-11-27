/**
 * dsh-obsidian-memory detail page: the screen opened from the plugin list.
 * Edits the vault path, index settings and the live-memory policy.
 * Styles are inline so the bundle needs no CSS-module pipeline.
 */
import type * as React from 'react'
import type { PropsLocale, PropsRuntime, InjectFace, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots'
import { SettingsForm, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ObsidianMemoryPageFace } from './plugin-detail-controller.ts'

/** Props bound by the renderer for the detail page. */
export type ObsidianMemoryDetailPageProps =
  & PropsRuntime<'plugins.bundle.config'>
  & PropsLocale<'settings.dsh-obsidian-memory'>
  & InjectFace<ObsidianMemoryPageFace>

const labelSecondary = 'var(--dsw-alias-label-secondary)'

const styles = {
  page: { display: 'flex', flexDirection: 'column', gap: '8px', paddingBottom: '16px' },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    padding: '16px 0',
    borderBottom: '1px solid var(--dsw-alias-border-l2)',
  },
  fieldText: { display: 'flex', flexDirection: 'column', gap: '4px' },
  title: {
    fontSize: '14px',
    fontWeight: 400,
    lineHeight: '22px',
    color: 'var(--dsw-alias-label-primary)',
  },
  subHint: { fontSize: '12px', fontWeight: 400, lineHeight: '18px', color: labelSecondary },
  hint: {
    fontSize: '12px',
    fontWeight: 400,
    lineHeight: '18px',
    color: 'var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary))',
    padding: '8px 0 0',
  },
  footer: {
    fontSize: '12px',
    fontWeight: 400,
    lineHeight: '18px',
    color: 'var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary))',
    padding: '8px 0 0',
    borderTop: '1px dashed var(--dsw-alias-border-l2)',
    marginTop: '8px',
  },
  input: {
    width: '100%',
    padding: '8px 12px',
    fontSize: '13px',
    fontFamily: 'inherit',
    border: '1px solid var(--dsw-alias-border-l2)',
    borderRadius: '6px',
    background: 'var(--dsw-alias-bg-l1)',
    color: 'var(--dsw-alias-label-primary)',
    outline: 'none',
  },
  inputSmall: {
    width: '160px',
    padding: '8px 12px',
    fontSize: '13px',
    fontFamily: 'inherit',
    border: '1px solid var(--dsw-alias-border-l2)',
    borderRadius: '6px',
    background: 'var(--dsw-alias-bg-l1)',
    color: 'var(--dsw-alias-label-primary)',
    outline: 'none',
  },
} satisfies Record<string, React.CSSProperties>

/** Locale-derived labels for SettingsForm. */
function formLabels(t: TranslateNS<'settings.dsh-obsidian-memory'>) {
  return {
    unavailable: t('form.unavailable'),
    readOnly: t('form.readOnly'),
    saveFailed: t('form.saveFailed'),
    save: t('form.save'),
    saving: t('form.saving'),
  }
}

/** Text row: label, hint, input. */
function TextRow(props: {
  label: string
  hint?: string
  value: string
  placeholder: string
  disabled: boolean
  small?: boolean
  onChange: (value: string) => void
}) {
  return (
    <div style={styles.field}>
      <div style={styles.fieldText}>
        <div style={styles.title}>{props.label}</div>
        {props.hint === undefined ? null : <div style={styles.subHint}>{props.hint}</div>}
      </div>
      <input
        type="text"
        style={props.small === true ? styles.inputSmall : styles.input}
        value={props.value}
        placeholder={props.placeholder}
        disabled={props.disabled}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => props.onChange(e.target.value)}
      />
    </div>
  )
}

/** Switch row: label, hint, switch. */
function SwitchRow(props: {
  label: string
  hint?: string
  checked: boolean
  disabled: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <div style={styles.field}>
      <div style={styles.fieldText}>
        <div style={styles.title}>{props.label}</div>
        {props.hint === undefined ? null : <div style={styles.subHint}>{props.hint}</div>}
      </div>
      <Switch
        checked={props.checked}
        disabled={props.disabled}
        label={props.label}
        onChange={(next: boolean) => props.onChange(next)}
      />
    </div>
  )
}

/**
 * Render the detail page: a one-line summary (`view: 'summary'`) or the
 * settings form (`view: 'page'`).
 *
 * @param props - View, locale strings, form snapshot and actions.
 * @returns Summary text or the settings form.
 */
export function ObsidianMemoryDetailPage(props: ObsidianMemoryDetailPageProps) {
  const { t } = props
  const state = props.useObsidianMemoryPage((snapshot) => snapshot)

  if (props.view === 'summary') return t('description')

  const disabled = !state.writable
  // Boolean fields: an empty draft means "no user override" -> fall back to the
  // host default, which is `true` for both switches.
  const boolOf = (text: string): boolean => (text !== '' ? text === 'true' : true)

  return (
    <SettingsForm labels={formLabels(t)} state={state} onSave={props.save} onDiscard={props.discard}>
      <div style={styles.page}>
        <div style={styles.hint}>{t('page.vaultPath.hint')}</div>
        <TextRow
          label={t('page.vaultPath.label')}
          value={state.vaultPath.text}
          placeholder="D:/My Vault"
          disabled={disabled}
          onChange={(value) => props.edit('vaultPath', value)}
        />
        <SwitchRow
          label={t('page.searchEnabled.label')}
          hint={t('page.searchEnabled.hint')}
          checked={boolOf(state.searchEnabled.text)}
          disabled={disabled}
          onChange={(next) => props.edit('searchEnabled', String(next))}
        />
        <TextRow
          label={t('page.indexRefreshMs.label')}
          hint={t('page.indexRefreshMs.hint')}
          value={state.indexRefreshMs.text}
          placeholder="60000"
          small
          disabled={disabled}
          onChange={(value) => props.edit('indexRefreshMs', value)}
        />
        <SwitchRow
          label={t('page.brainRetrieval.label')}
          hint={t('page.brainRetrieval.hint')}
          checked={boolOf(state.brainRetrieval.text)}
          disabled={disabled}
          onChange={(next) => props.edit('brainRetrieval', String(next))}
        />
        <TextRow
          label={t('page.topK.label')}
          hint={t('page.topK.hint')}
          value={state.brainRetrievalTopK.text}
          placeholder="3"
          small
          disabled={disabled}
          onChange={(value) => props.edit('brainRetrievalTopK', value)}
        />
        <TextRow
          label={t('page.maxChars.label')}
          hint={t('page.maxChars.hint')}
          value={state.brainRetrievalMaxChars.text}
          placeholder="1800"
          small
          disabled={disabled}
          onChange={(value) => props.edit('brainRetrievalMaxChars', value)}
        />
        <TextRow
          label={t('page.rerankMode.label')}
          hint={t('page.rerankMode.hint')}
          value={state.brainRerankMode.text}
          placeholder="heuristic"
          small
          disabled={disabled}
          onChange={(value) => props.edit('brainRerankMode', value)}
        />
        <TextRow
          label={t('page.distilledPrefixes.label')}
          hint={t('page.distilledPrefixes.hint')}
          value={state.brainDistilledPrefixes.text}
          placeholder="02-Projects,03-Areas,05-Resources"
          disabled={disabled}
          onChange={(value) => props.edit('brainDistilledPrefixes', value)}
        />
        <div style={styles.footer}>{t('page.gitHint')}</div>
      </div>
    </SettingsForm>
  )
}
