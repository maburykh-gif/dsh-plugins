/**
 * @dsh-plugins/aitunnel-models — host half.
 *
 * The bundle patch in `cordis.patch.yml` declares the AITunnel routes on
 * `llm-pi-ai`; this module only exists so the bundle has a plugin row that can
 * carry the client half — a settings card with the key page and the author's
 * referral link. It registers no services and changes no requests.
 */

/** Entry id of this plugin in the profile. */
export const name = 'aitunnel-models'

/** No host services are needed: the client card is static. */
export const inject = []

/**
 * Mount the host half.
 * @param {import('@deepseek-ai/cordis').Context} _ctx profile context
 */
export function apply(_ctx) {}
