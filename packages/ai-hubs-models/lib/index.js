/**
 * AI Hubs: shortcode commands that switch the current session to a hub section.
 *
 * The bundle declares every section as a provider on the shared `llm-pi-ai`
 * instance; this half only registers slash commands (no model message is
 * created). A user-defined section is added as a provider in the profile's
 * `llm-pi-ai` row; its shortcode goes into the `extra` config, one
 * `tag=provider/model` per line.
 *
 * @module dsh-ai-hubs-models
 */
import z from '@deepseek-ai/schemastery'

/** Plugin name; matches the row id in cordis.patch.yml. */
export const name = 'ai-hubs-models'

/** Slash commands live on the commands service. */
export const inject = ['commands']

/** User settings: extra shortcodes for user-defined sections. */
export const Config = z.object({
	extra: z.string().default('')
})

const SECTIONS = [
 {
  "tag": "pz-txt",
  "provider": "polza",
  "model": "anthropic/claude-haiku-5.5",
  "label": "Polza: тексты → Anthropic: Claude Haiku 5.5"
 },
 {
  "tag": "pz-arh",
  "provider": "polza-architect",
  "model": "anthropic/claude-sonnet-5.5",
  "label": "Polza: архитектор → Anthropic: Claude Sonnet 5.5"
 },
 {
  "tag": "pz-dsg",
  "provider": "polza-design",
  "model": "anthropic/claude-haiku-5.5",
  "label": "Polza: дизайн → Anthropic: Claude Haiku 5.5"
 },
 {
  "tag": "pz-img",
  "provider": "polza-image",
  "model": "openai/gpt-5.4-image-2",
  "label": "Polza: изображения → OpenAI: GPT-5.4 Image 2"
 },
 {
  "tag": "pz-vid",
  "provider": "polza-video",
  "model": "google/gemini-omni-1.2-flash",
  "label": "Polza: видео → Gemini Omni 1.2 Flash"
 },
 {
  "tag": "gapi-txt",
  "provider": "genapi",
  "model": "claude-fable-5.2",
  "label": "GenAPI: тексты → claude-fable-5.2"
 },
 {
  "tag": "gapi-arh",
  "provider": "genapi-architect",
  "model": "claude-sonnet-5-5",
  "label": "GenAPI: архитектор → claude-sonnet-5-5"
 },
 {
  "tag": "gapi-dsg",
  "provider": "genapi-design",
  "model": "claude-fable-5.2",
  "label": "GenAPI: дизайн → claude-fable-5.2"
 },
 {
  "tag": "gapi-img",
  "provider": "genapi-image",
  "model": "grok-imagine-image",
  "label": "GenAPI: изображения → grok-imagine-image"
 },
 {
  "tag": "cg-txt",
  "provider": "chadgpt",
  "model": "claude-5.5-opus",
  "label": "ChadGPT: тексты → claude-5.5-opus"
 },
 {
  "tag": "cg-arh",
  "provider": "chadgpt-architect",
  "model": "claude-5.5-opus",
  "label": "ChadGPT: архитектор → claude-5.5-opus"
 },
 {
  "tag": "cg-dsg",
  "provider": "chadgpt-design",
  "model": "claude-5.5-opus",
  "label": "ChadGPT: дизайн → claude-5.5-opus"
 },
 {
  "tag": "bh-txt",
  "provider": "bothub",
  "model": "claude-haiku-5.5",
  "label": "BotHub: тексты → claude-haiku-5.5"
 },
 {
  "tag": "bh-arh",
  "provider": "bothub-architect",
  "model": "claude-opus-5.5",
  "label": "BotHub: архитектор → claude-opus-5.5"
 },
 {
  "tag": "bh-dsg",
  "provider": "bothub-design",
  "model": "claude-haiku-5.5",
  "label": "BotHub: дизайн → claude-haiku-5.5"
 },
 {
  "tag": "bh-img",
  "provider": "bothub-image",
  "model": "gpt-image-2.6",
  "label": "BotHub: изображения → gpt-image-2.6"
 },
 {
  "tag": "bh-vid",
  "provider": "bothub-video",
  "model": "grok-imagine-video-1.5",
  "label": "BotHub: видео → grok-imagine-video-1.5"
 },
 {
  "tag": "pv-txt",
  "provider": "provod",
  "model": "claude-haiku-5.5",
  "label": "provod.ai: тексты → Claude Haiku 5.5"
 },
 {
  "tag": "pv-arh",
  "provider": "provod-architect",
  "model": "claude-opus-5.5",
  "label": "provod.ai: архитектор → Claude Opus 5.5"
 },
 {
  "tag": "pv-dsg",
  "provider": "provod-design",
  "model": "claude-haiku-5.5",
  "label": "provod.ai: дизайн → Claude Haiku 5.5"
 },
 {
  "tag": "gt-txt",
  "provider": "gptunnel",
  "model": "claude-opus-5.5",
  "label": "GPTunnel: тексты → Claude Opus-5.5"
 },
 {
  "tag": "gt-arh",
  "provider": "gptunnel-architect",
  "model": "claude-opus-5.5",
  "label": "GPTunnel: архитектор → Claude Opus-5.5"
 },
 {
  "tag": "gt-dsg",
  "provider": "gptunnel-design",
  "model": "claude-opus-5.5",
  "label": "GPTunnel: дизайн → Claude Opus-5.5"
 }
]

/**
 * Mount the plugin and register one command per section.
 * @param {commands: {register: Function}} ctx - plugin context
 * @param {extra?: string} [config] - resolved config
 */
export function apply(ctx, config) {
	const extra = typeof config?.extra === 'string' ? config.extra : ''
	const seen = new Set()
	const register = (tag, provider, model, label) => {
		const name = String(tag || '').toLowerCase()
		if (!/^[a-z][a-z0-9_-]{1,30}$/.test(name) || seen.has(name)) return
		seen.add(name)
		ctx.commands.register({
			name,
			description: `AI Hubs: ${label}`,
			handler: ({ agent }) => {
				if (agent?.model?.select === undefined) return { kind: 'error', text: 'agent недоступен' }
				agent.model.select({ provider, model })
				return { kind: 'success', text: `${label}` }
			}
		})
	}
	for (const section of SECTIONS) register(section.tag, section.provider, section.model, section.label)
	for (const line of extra.split(/\r?\n/)) {
		const match = /^([a-z][a-z0-9_-]{1,30})\s*=\s*([a-z0-9_-]+)\/([^\s#]+)\s*$/.exec(line.trim())
		if (match !== null) register(match[1], match[2], match[3], `свой раздел (${match[1]})`)
	}
}
