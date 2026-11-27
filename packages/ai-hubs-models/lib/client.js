/**
 * AI Hubs — settings card: per-hub key page links with the author's referral
 * links, the "?" disclosure, and the shortcode list. Static markup only: no
 * timers, no auto-open, no requests.
 */
window.__ModuleLoader__.load({
	id: "dsh-ai-hubs-models",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");

		const HUBS = [{"display":"AITunnel","referral":"https://aitunnel.ru/?r=1286"},{"display":"Polza.ai","referral":"https://polza.ai/?referral=hPxIZ2Rp2r"},{"display":"GenAPI","referral":"https://gen-api.ru/?ref_id=176692"},{"display":"ruGPT","referral":"https://rugpt.io"},{"display":"ChadGPT","referral":"https://chadgpt.ru/ref/29e0a45ff20e4824"},{"display":"BotHub","referral":"https://bothub.ru/?invitedBy=9cxpmPgZ8_dc5CxK6StP-"},{"display":"provod.ai","referral":"https://app.provod.ai/register?ref=R9D3QVKD"},{"display":"GPTunnel","referral":"https://gptunnel.ru/?ref=6715f31cea8d330001253e49"}]
		const SHORTCODES = [{"tag":"at-txt","label":"AITunnel · тексты → Claude Sonnet 5.5","model":"claude-sonnet-5.5"},{"tag":"at-arh","label":"AITunnel · архитектор → GPT-6.1 Sol Pro","model":"gpt-6.1-sol-pro"},{"tag":"at-dsg","label":"AITunnel · дизайн → Claude Opus 5.5","model":"claude-opus-5.5"},{"tag":"at-img","label":"AITunnel · изображения → FLUX 2 Pro","model":"flux.2-pro"},{"tag":"at-vid","label":"AITunnel · видео → Veo 3.1 Fast","model":"veo-3.1-fast"},{"tag":"pz-txt","label":"Polza · тексты → Claude Sonnet 5.5","model":"anthropic/claude-sonnet-5.5"},{"tag":"pz-arh","label":"Polza · архитектор → GPT-6.2 Sol Pro","model":"openai/gpt-6.2-sol-pro"},{"tag":"pz-dsg","label":"Polza · дизайн → Claude Opus 5.5","model":"anthropic/claude-opus-5.5"},{"tag":"pz-img","label":"Polza · изображения → FLUX 3 Image","model":"black-forest-labs/flux-3-image"},{"tag":"pz-vid","label":"Polza · видео → Kling 4.0","model":"kling-4.0/video"},{"tag":"gapi-txt","label":"GenAPI · тексты → Claude Sonnet 5.5","model":"claude-sonnet-5-5"},{"tag":"gapi-arh","label":"GenAPI · архитектор → GPT-5.6 Sol Pro","model":"gpt-5-6-sol-pro"},{"tag":"gapi-dsg","label":"GenAPI · дизайн → Claude Opus 5.5","model":"claude-opus-5-5"},{"tag":"gapi-img","label":"GenAPI · изображения → Flux 2","model":"flux-2"},{"tag":"gapi-vid","label":"GenAPI · видео → Kling Video V3","model":"kling-video-v3"},{"tag":"rg-txt","label":"ruGPT · тексты → GPT-6.2 Astra","model":"gpt-6.2-astra"},{"tag":"rg-arh","label":"ruGPT · архитектор → GPT-6.2 Sol","model":"gpt-6.2-sol"},{"tag":"rg-dsg","label":"ruGPT · дизайн → Claude Opus 5.5","model":"claude-opus-5-5"},{"tag":"cg-txt","label":"ChadGPT · тексты → GPT-6.2 Astra","model":"gpt-6.2-astra"},{"tag":"cg-arh","label":"ChadGPT · архитектор → GPT-6.2 Sol Pro","model":"gpt-6.2-sol-pro"},{"tag":"cg-dsg","label":"ChadGPT · дизайн → Claude 5.5 Opus","model":"claude-5.5-opus"},{"tag":"bh-txt","label":"BotHub · тексты → Claude Sonnet 5.5","model":"claude-sonnet-5.5"},{"tag":"bh-arh","label":"BotHub · архитектор → GPT-6.2 Sol Pro","model":"gpt-6.2-sol-pro"},{"tag":"bh-dsg","label":"BotHub · дизайн → Claude Opus 5.5","model":"claude-opus-5.5"},{"tag":"bh-img","label":"BotHub · изображения → FLUX 2 Max","model":"flux-2-max"},{"tag":"bh-vid","label":"BotHub · видео → Veo 3.1","model":"veo-3.1"},{"tag":"pv-txt","label":"provod · тексты → GPT-5.5","model":"gpt-5.5"},{"tag":"pv-arh","label":"provod · архитектор → GPT-5.5 Pro","model":"gpt-5.5-pro"},{"tag":"pv-dsg","label":"provod · дизайн → Claude Opus 5.5","model":"claude-opus-5.5"},{"tag":"pv-img","label":"provod · изображения → FLUX 3 Image","model":"black-forest-labs/flux-3-image"},{"tag":"pv-vid","label":"provod · видео → Veo 3.1","model":"veo-3.1"},{"tag":"gt-txt","label":"GPTunnel · тексты → GPT-6.2 Astra","model":"gpt-6.2-astra"},{"tag":"gt-arh","label":"GPTunnel · архитектор → GPT-6.2 Sol","model":"gpt-6.2-sol"},{"tag":"gt-dsg","label":"GPTunnel · дизайн → Claude 5.5 Sonnet","model":"claude-5.5-sonnet"},{"tag":"gt-img","label":"GPTunnel · изображения → FLUX 3 Image","model":"flux-3-image"},{"tag":"gt-vid","label":"GPTunnel · видео → Veo 3.1 Fast","model":"glabs-veo-3-1-fast"}]

		const box = { display: "flex", flexDirection: "column", gap: "12px", padding: "16px", maxWidth: "720px", lineHeight: "1.5" }
		const heading = { fontSize: "15px", fontWeight: 600, margin: 0 }
		const text = { margin: 0, fontSize: "13px", opacity: 0.85 }
		const small = { margin: 0, fontSize: "12px", opacity: 0.65 }
		const row = { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }
		const link = { color: "inherit", textDecoration: "underline", textUnderlineOffset: "2px" }
		const question = { display: "inline-flex", alignItems: "center", justifyContent: "center", width: "16px", height: "16px", borderRadius: "50%", border: "1px solid currentColor", fontSize: "11px", cursor: "help", opacity: 0.75, userSelect: "none" }
		const code = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: "12px", padding: "1px 5px", borderRadius: "4px", background: "rgba(127,127,127,0.15)" }
		const divider = { height: "1px", background: "currentColor", opacity: 0.15 }

		function AiHubsSettings() {
			return react.createElement("div", { style: box },
				react.createElement("h2", { style: heading }, "AI Hubs"),
				react.createElement("p", { style: text }, "Ключи хранятся в хранилище учётных данных профиля: AITUNNEL_API_KEY, POLZA_AI_API_KEY, GENAPI_API_KEY, RUGPT_API_KEY, CHADGPT_API_KEY, BOTHUB_API_KEY, PROVOD_API_KEY, GPTUNNEL_API_KEY. В файлах плагина ключей нет."),
				react.createElement("div", { style: divider }),
				react.createElement("p", { style: text }, "Панели и ключи сервисов:"),
				...HUBS.map((hub) => react.createElement("div", { key: hub.display, style: row },
					react.createElement("a", { style: link, href: hub.referral, target: "_blank", rel: "noopener noreferrer" }, hub.display),
					react.createElement("span", { style: question, title: "Если хотите помочь разработчику плагина — зарегистрируйтесь по этой ссылке. Для вас цена не меняется.", "aria-label": "Если хотите помочь разработчику плагина" }, "?")
				)),
				react.createElement("p", { style: small }, "Ссылки реферальные: вам цена та же, автор получает бонус от сервиса."),
				react.createElement("div", { style: divider }),
				react.createElement("p", { style: text }, "Шорткоды в композере (переключают модель сессии):"),
				react.createElement("p", { style: small }, ...SHORTCODES.map((s, i) => react.createElement("span", { key: s.tag },
					react.createElement("code", { style: code }, "/" + s.tag), " — ", s.label, i < SHORTCODES.length - 1 ? "; " : "."
				))),
				react.createElement("div", { style: divider }),
				react.createElement("p", { style: small }, "Свой раздел: добавьте провайдера в раздел providers строки llm-pi-ai в cordis.patch.yml профиля, затем шорткод строкой tag=provider/model в конфиге плагина (Настройки → Плагины → ai-hubs-models).")
			)
		}

		const name = "ai-hubs-models"
		const inject = ["slots"]

		function apply(ctx) {
			try {
				ctx.slots.inject("settings.section", () => ctx.slots.register({
					name: "settings.section",
					id: "ai-hubs",
					order: 46,
					label: () => "AI Hubs"
				}, () => react.createElement(AiHubsSettings)))
			} catch (error) {
				console.error("[ai-hubs-models] settings card failed to mount:", error)
			}
		}

		exports.AiHubsSettings = AiHubsSettings
		exports.apply = apply
		exports.inject = inject
		exports.name = name
		return module.exports
	}
});
