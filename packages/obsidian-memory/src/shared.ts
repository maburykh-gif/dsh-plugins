/**
 * Shared constants usable by both the Host bundle and the Client bundle.
 * The client reads the settings namespace through this barrel so it never
 * value-imports a Host-only package such as `@deepseek-ai/dsh-fs`.
 */

/** The settings namespace is the profile entry id of this plugin row (cordis.yml `id`). */
export const OBSIDIAN_MEMORY_NAMESPACE = 'dsh-obsidian-memory'

/** npm package name: the key of the `plugins.bundle.config` slot. */
export const PLUGIN_PACKAGE_NAME = 'dsh-obsidian-memory'

/** `plugins.row.config` slot key: `<package>#<row id>`. */
export const PLUGIN_ROW_CONFIG_KEY = `${PLUGIN_PACKAGE_NAME}#${OBSIDIAN_MEMORY_NAMESPACE}`

/** Fields edited on the detail page (a subset of the namespace schema). */
export interface ObsidianMemorySettings {
  /** Absolute path of an existing Obsidian vault. */
  vaultPath?: string
  /** Whether the on-demand search index is enabled. */
  searchEnabled?: boolean
  /** Index rebuild interval in ms (minimum 5000). */
  indexRefreshMs?: number
  /** Per-turn retrieval and injection of relevant vault memory. */
  brainRetrieval?: boolean
  /** Notes injected per turn (1..8). */
  brainRetrievalTopK?: number
  /** Injection character budget (400..8000). */
  brainRetrievalMaxChars?: number
  /** Second-stage rerank mode: heuristic | llm | off. */
  brainRerankMode?: string
  /** Comma-separated folders treated as distilled knowledge. */
  brainDistilledPrefixes?: string
}
