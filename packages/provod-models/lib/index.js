/**
 * @dsh-plugins/provod-models — host half.
 *
 * The bundle patch in `cordis.patch.yml` declares the provod.ai routes on the
 * shared `llm-pi-ai` plugin; this module exists so the bundle has a plugin row
 * that can carry the client half — a settings card with the key page, the
 * author's referral link, editable section shortcodes and a builder for
 * user-defined sections. It registers no services and changes no requests.
 */

/** Entry id of this plugin in the profile. */
export const name = 'provod-models'

/** No host services are needed: the client card is static. */
export const inject = []

/**
 * Mount the host half.
 * @param {import('@deepseek-ai/cordis').Context} _ctx profile context
 */
export function apply(_ctx) {}
