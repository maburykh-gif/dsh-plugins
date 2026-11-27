// src/shared.ts
/**
* Shared constants usable by both the Host bundle and the Client bundle.
* The client reads the settings namespace through this barrel so it never
* value-imports a Host-only package such as `@deepseek-ai/dsh-fs`.
*/
/** The settings namespace is the profile entry id of this plugin row (cordis.yml `id`). */
const OBSIDIAN_MEMORY_NAMESPACE = "dsh-obsidian-memory";
/** npm package name: the key of the `plugins.bundle.config` slot. */
const PLUGIN_PACKAGE_NAME = "dsh-obsidian-memory";
/** `plugins.row.config` slot key: `<package>#<row id>`. */
const PLUGIN_ROW_CONFIG_KEY = `${PLUGIN_PACKAGE_NAME}#${OBSIDIAN_MEMORY_NAMESPACE}`;
export { PLUGIN_PACKAGE_NAME as n, PLUGIN_ROW_CONFIG_KEY as r, OBSIDIAN_MEMORY_NAMESPACE as t };
