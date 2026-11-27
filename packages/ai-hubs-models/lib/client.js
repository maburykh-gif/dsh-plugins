/**
 * dsh-ai-hubs-models — browser half.
 *
 * Settings → AI Hubs card:
 *   1. one default hub (single checkbox) used for new bindings and preselects;
 *   2. binding editor for every built-in section: task → model → shortcode;
 *      saving writes displayName and models into the llm-pi-ai settings layer;
 *   3. user-defined bindings: pick a hub, a model, a task name and a shortcode;
 *      the binding becomes a normal OpenAI-compatible provider route;
 *   4. hub key-page links with the author's referral links (disclosed).
 *
 * Nothing opens by itself, no timers, no background requests. The only writes
 * happen after an explicit button click.
 */
window.__ModuleLoader__.load({
	id: "dsh-ai-hubs-models",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");

		/** Кастомная подсказка при наведении/фокусе: title в webview не срабатывает. */
		function Tooltip(props) {
			const [open, setOpen] = react.useState(false);
			return react.createElement("span", {
				style: { position: "relative", display: "inline-flex" },
				onMouseEnter: () => setOpen(true),
				onMouseLeave: () => setOpen(false),
				onFocus: () => setOpen(true),
				onBlur: () => setOpen(false),
				tabIndex: 0,
				"aria-label": props.text,
			},
				props.children,
				open && react.createElement("span", {
					role: "tooltip",
					style: {
						position: "absolute",
						top: "100%",
						left: 0,
						marginTop: "6px",
						width: "340px",
						maxWidth: "70vw",
						zIndex: 1000,
						padding: "8px 10px",
						borderRadius: "8px",
						border: "1px solid color-mix(in srgb, currentColor 25%, transparent)",
						background: "var(--dsw-specific-menu, rgba(24,24,28,0.97))",
						color: "inherit",
						fontSize: "12px",
						lineHeight: 1.45,
						whiteSpace: "normal",
						boxShadow: "0 8px 28px rgba(0,0,0,0.28)",
					}
				}, props.text)
			);
		}

		const KEY_WARNING = "Ключ сохраняется в защищённом хранилище креденшелов профиля (DSH_HOME/.credentials.yaml), а не в cordis.patch.yml этого плагина, поэтому в контекст модели он не попадает. Но это файл на диске: при полном доступе к файловой системе агент теоретически может его прочитать — не вставляйте ключи в чат. Альтернативы: 1) переменная окружения HUB_API_KEY перед запуском DSH; 2) ввод на странице «Модели» (Настройки → Модели); 3) вручную в DSH_HOME/.credentials.yaml, раздел refs.";

		const HUBS = [{"id":"at","display":"AITunnel","referral":"https://aitunnel.ru/?r=1286","sections":[{"provider":"aitunnel","task":"тексты","label":"AITunnel · тексты","code":"text","env":"AITUNNEL_API_KEY","baseURL":"https://api.aitunnel.ru/v1/","api":"openai-completions","models":[{"id":"claude-sonnet-5.5","name":"Claude Sonnet 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"claude-sonnet-5","name":"Claude Sonnet 5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"claude-sonnet-4.6","name":"Claude Sonnet 4.6","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"claude-sonnet-4.5","name":"Claude Sonnet 4.5","contextWindow":1000000,"maxTokens":64000,"input":["text","image"]},{"id":"claude-opus-5.5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gpt-6.1-terra","name":"GPT-6.1 Terra","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-3.8-flash","name":"Gemini 3.8 Flash","contextWindow":1000000,"maxTokens":65536,"input":["text","image"]},{"id":"deepseek-v4-pro","name":"DeepSeek V4 Pro","contextWindow":256000,"maxTokens":64000,"input":["text"]}]},{"provider":"aitunnel-architect","task":"архитектор","label":"AITunnel · архитектор","code":"arh","env":"AITUNNEL_API_KEY","baseURL":"https://api.aitunnel.ru/v1/","api":"openai-completions","models":[{"id":"gpt-6.1-sol-pro","name":"GPT-6.1 Sol Pro","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"claude-opus-5.5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-4-argon","name":"Gemini 4 Argon","contextWindow":1000000,"maxTokens":65536,"input":["text","image"]}]},{"provider":"aitunnel-design","task":"дизайн","label":"AITunnel · дизайн","code":"design","env":"AITUNNEL_API_KEY","baseURL":"https://api.aitunnel.ru/v1/","api":"openai-completions","models":[{"id":"claude-opus-5.5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gpt-6.1-sol","name":"GPT-6.1 Sol","contextWindow":400000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-3.1-pro-preview","name":"Gemini 3.1 Pro","contextWindow":1000000,"maxTokens":65536,"input":["text","image"]}]},{"provider":"aitunnel-image","task":"изображения","label":"AITunnel · изображения","code":"img","env":"AITUNNEL_API_KEY","baseURL":"https://api.aitunnel.ru/v1/","api":"openai-completions","models":[{"id":"flux.2-pro","name":"FLUX 2 Pro","input":["text"]},{"id":"gpt-image-2.5-sunburst","name":"GPT-Image 2.5 Sunburst","input":["text"]},{"id":"seedream-5-0-pro","name":"Seedream 5 Pro","input":["text"]}]},{"provider":"aitunnel-video","task":"видео","label":"AITunnel · видео","code":"video","env":"AITUNNEL_API_KEY","baseURL":"https://api.aitunnel.ru/v1/","api":"openai-completions","models":[{"id":"veo-3.1-fast","name":"Veo 3.1 Fast","input":["text"]},{"id":"veo-3.1","name":"Veo 3.1","input":["text"]},{"id":"kling-v3.0-pro","name":"Kling 3.0 Pro","input":["text"]}]}]},{"id":"pz","display":"Polza.ai","referral":"https://polza.ai/?referral=hPxIZ2Rp2r","sections":[{"provider":"polza-text","task":"тексты","label":"Polza · тексты","code":"text","env":"POLZA_AI_API_KEY","baseURL":"https://polza.ai/api/v1/","api":"openai-completions","models":[{"id":"anthropic/claude-sonnet-5.5","name":"Claude Sonnet 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"openai/gpt-6.2-astra","name":"GPT-6.2 Astra","contextWindow":1050000,"maxTokens":128000,"input":["text","image"]},{"id":"google/gemini-4-neon","name":"Gemini 4 Neon","contextWindow":1048576,"maxTokens":131072,"input":["text","image"]},{"id":"deepseek/deepseek-v4-pro","name":"DeepSeek V4 Pro","contextWindow":1048576,"maxTokens":131072,"input":["text"]},{"id":"qwen/qwen4-max","name":"Qwen4 Max","contextWindow":1000000,"maxTokens":131072,"input":["text","image"]},{"id":"moonshotai/kimi-k3","name":"Kimi K3","contextWindow":1048576,"maxTokens":131072,"input":["text","image"]},{"id":"x-ai/grok-4.7","name":"Grok 4.7","contextWindow":500000,"maxTokens":131072,"input":["text","image"]}]},{"provider":"polza-architect","task":"архитектор","label":"Polza · архитектор","code":"arh","env":"POLZA_AI_API_KEY","baseURL":"https://polza.ai/api/v1/","api":"openai-completions","models":[{"id":"openai/gpt-6.2-sol-pro","name":"GPT-6.2 Sol Pro","contextWindow":1050000,"maxTokens":128000,"input":["text","image"]},{"id":"anthropic/claude-opus-5.5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"google/gemini-4-carbon","name":"Gemini 4 Carbon","contextWindow":1048576,"maxTokens":131072,"input":["text","image"]},{"id":"deepseek/deepseek-v4-pro","name":"DeepSeek V4 Pro","contextWindow":1048576,"maxTokens":131072,"input":["text"]},{"id":"z-ai/glm-5.3","name":"GLM 5.3","contextWindow":1048576,"maxTokens":131072,"input":["text"]}]},{"provider":"polza-design","task":"дизайн","label":"Polza · дизайн","code":"design","env":"POLZA_AI_API_KEY","baseURL":"https://polza.ai/api/v1/","api":"openai-completions","models":[{"id":"anthropic/claude-opus-5.5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"openai/gpt-6.2-sol","name":"GPT-6.2 Sol","contextWindow":1050000,"maxTokens":128000,"input":["text","image"]},{"id":"google/gemini-4-neon","name":"Gemini 4 Neon","contextWindow":1048576,"maxTokens":131072,"input":["text","image"]},{"id":"qwen/qwen3.8-max","name":"Qwen3.8 Max","contextWindow":1000000,"maxTokens":131072,"input":["text","image"]},{"id":"x-ai/grok-4.7","name":"Grok 4.7","contextWindow":500000,"maxTokens":131072,"input":["text","image"]}]},{"provider":"polza-image","task":"изображения","label":"Polza · изображения","code":"img","env":"POLZA_AI_API_KEY","baseURL":"https://polza.ai/api/v1/","api":"openai-completions","models":[{"id":"black-forest-labs/flux-3-image","name":"FLUX 3 Image","input":["text"]},{"id":"openai/gpt-image-2.6-sunburst","name":"GPT Image 2.6 Sunburst","input":["text"]},{"id":"google/gemini-nano-banana-2.1","name":"Nano Banana 2.1","input":["text"]},{"id":"bytedance/seedream-5-5","name":"Seedream 5.5","input":["text"]},{"id":"qwen/image-3-pro","name":"Qwen Image 3 Pro","input":["text"]}]},{"provider":"polza-video","task":"видео","label":"Polza · видео","code":"video","env":"POLZA_AI_API_KEY","baseURL":"https://polza.ai/api/v1/","api":"openai-completions","models":[{"id":"kling-4.0/video","name":"Kling 4.0","input":["text"]},{"id":"google/gemini-omni-1.2-flash","name":"Gemini Omni 1.2 Flash","input":["text"]},{"id":"kling-4.0/flash-video","name":"Kling 4.0 Flash","input":["text"]},{"id":"bytedance/seedance-2-5","name":"Seedance 2.5","input":["text"]},{"id":"alibaba/wan-3.0","name":"Wan 3.0","input":["text"]}]}]},{"id":"gapi","display":"GenAPI","referral":"https://gen-api.ru/?ref_id=176692","sections":[{"provider":"genapi-text","task":"тексты","label":"GenAPI · тексты","code":"text","env":"GENAPI_API_KEY","baseURL":"https://proxy.gen-api.ru/v1/","api":"openai-completions","models":[{"id":"claude-sonnet-5-5","name":"Claude Sonnet 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gpt-5-6-luna","name":"GPT-5.6 Luna","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-3-8-flash","name":"Gemini 3.8 Flash","contextWindow":1000000,"maxTokens":65000,"input":["text","image"]},{"id":"deepseek-v4-flash","name":"DeepSeek V4 Flash","contextWindow":1000000,"maxTokens":131072,"input":["text"]},{"id":"qwen-3-8-max","name":"Qwen 3.8 Max","contextWindow":1000000,"maxTokens":65536,"input":["text","image"]},{"id":"grok-4-7","name":"Grok 4.7","contextWindow":500000,"maxTokens":131072,"input":["text","image"]},{"id":"kimi-k3","name":"Kimi K3","contextWindow":1000000,"maxTokens":131072,"input":["text","image"]}]},{"provider":"genapi-architect","task":"архитектор","label":"GenAPI · архитектор","code":"arh","env":"GENAPI_API_KEY","baseURL":"https://proxy.gen-api.ru/v1/","api":"openai-completions","models":[{"id":"gpt-5-6-sol-pro","name":"GPT-5.6 Sol Pro","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"claude-opus-5-5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"deepseek-v4-pro","name":"DeepSeek V4 Pro","contextWindow":1000000,"maxTokens":131072,"input":["text"]},{"id":"gpt-5.4","name":"GPT-5.4","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-3-1-pro","name":"Gemini 3.1 Pro","contextWindow":1000000,"maxTokens":65536,"input":["text","image"]}]},{"provider":"genapi-design","task":"дизайн","label":"GenAPI · дизайн","code":"design","env":"GENAPI_API_KEY","baseURL":"https://proxy.gen-api.ru/v1/","api":"openai-completions","models":[{"id":"claude-opus-5-5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-3-8-flash","name":"Gemini 3.8 Flash","contextWindow":1000000,"maxTokens":65000,"input":["text","image"]},{"id":"qwen-3-8-max","name":"Qwen 3.8 Max","contextWindow":1000000,"maxTokens":65536,"input":["text","image"]},{"id":"gpt-5.4","name":"GPT-5.4","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"grok-4-7","name":"Grok 4.7","contextWindow":500000,"maxTokens":131072,"input":["text","image"]}]},{"provider":"genapi-image","task":"изображения","label":"GenAPI · изображения","code":"img","env":"GENAPI_API_KEY","baseURL":"https://proxy.gen-api.ru/v1/","api":"openai-completions","models":[{"id":"flux-2","name":"Flux 2","input":["text"]},{"id":"nano-banana-2","name":"Nano Banana 2","input":["text"]},{"id":"qwen-image-3","name":"Qwen Image 3","input":["text"]},{"id":"seedream-v4-5","name":"Seedream 4.5","input":["text"]},{"id":"imagen-4","name":"Imagen 4","input":["text"]}]},{"provider":"genapi-video","task":"видео","label":"GenAPI · видео","code":"video","env":"GENAPI_API_KEY","baseURL":"https://proxy.gen-api.ru/v1/","api":"openai-completions","models":[{"id":"kling-video-v3","name":"Kling Video V3","input":["text"]},{"id":"seedance-2-5","name":"Seedance 2.5","input":["text"]},{"id":"runway-gen4","name":"Runway Gen-4","input":["text"]},{"id":"minimax-h3-max","name":"MiniMax H3 Max","input":["text"]},{"id":"luma-dream-machine-ray-2","name":"Luma Dream Machine Ray 2","input":["text"]}]}]},{"id":"rg","display":"ruGPT","referral":"https://rugpt.io","sections":[{"provider":"rugpt-text","task":"тексты","label":"ruGPT · тексты","code":"text","env":"RUGPT_API_KEY","baseURL":"https://rugpt.io/api/openai/v1/","api":"openai-completions","models":[{"id":"gpt-6.2-astra","name":"GPT-6.2 Astra","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gpt-6.2-sol","name":"GPT-6.2 Sol","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"claude-sonnet-5-5","name":"Claude Sonnet 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-3.6-flash","name":"Gemini 3.6 Flash","contextWindow":1048576,"maxTokens":65536,"input":["text","image"]},{"id":"qwen3.8-max","name":"Qwen3.8 Max","contextWindow":1000000,"maxTokens":131072,"input":["text","image"]},{"id":"grok-4.7","name":"Grok 4.7","contextWindow":500000,"maxTokens":131072,"input":["text","image"]},{"id":"deepseek-chat","name":"DeepSeek Chat","contextWindow":128000,"maxTokens":16384,"input":["text"]}]},{"provider":"rugpt-architect","task":"архитектор","label":"ruGPT · архитектор","code":"arh","env":"RUGPT_API_KEY","baseURL":"https://rugpt.io/api/openai/v1/","api":"openai-completions","models":[{"id":"gpt-6.2-sol","name":"GPT-6.2 Sol","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gpt-6.1-terra","name":"GPT-6.1 Terra","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"claude-opus-5-5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"deepseek-reasoner","name":"DeepSeek Reasoner","contextWindow":128000,"maxTokens":32768,"input":["text"]}]},{"provider":"rugpt-design","task":"дизайн","label":"ruGPT · дизайн","code":"design","env":"RUGPT_API_KEY","baseURL":"https://rugpt.io/api/openai/v1/","api":"openai-completions","models":[{"id":"claude-opus-5-5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-4-carbon","name":"Gemini 4 Carbon","contextWindow":1048576,"maxTokens":65536,"input":["text","image"]},{"id":"qwen3.8-max","name":"Qwen3.8 Max","contextWindow":1000000,"maxTokens":131072,"input":["text","image"]},{"id":"gemini-3.1-pro","name":"Gemini 3.1 Pro","contextWindow":1048576,"maxTokens":65536,"input":["text","image"]},{"id":"grok-4.7","name":"Grok 4.7","contextWindow":500000,"maxTokens":131072,"input":["text","image"]}]}]},{"id":"cg","display":"ChadGPT","referral":"https://chadgpt.ru/ref/29e0a45ff20e4824","sections":[{"provider":"chadgpt-text","task":"тексты","label":"ChadGPT · тексты","code":"text","env":"CHADGPT_API_KEY","baseURL":"https://chadgpt.ru/api/v1/","api":"openai-completions","models":[{"id":"gpt-6.2-astra","name":"GPT-6.2 Astra","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gpt-6.2-sol","name":"GPT-6.2 Sol","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"claude-5.5-sonnet","name":"Claude 5.5 Sonnet","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-4-neon","name":"Gemini 4 Neon","contextWindow":1048576,"maxTokens":65536,"input":["text","image"]},{"id":"deepseek-v4-pro","name":"DeepSeek V4 Pro","contextWindow":1000000,"maxTokens":131072,"input":["text"]},{"id":"qwen3.8-max","name":"Qwen3.8 Max","contextWindow":1000000,"maxTokens":131072,"input":["text","image"]},{"id":"grok-4.7","name":"Grok 4.7","contextWindow":500000,"maxTokens":131072,"input":["text","image"]},{"id":"kimi-k3","name":"Kimi K3","contextWindow":1000000,"maxTokens":131072,"input":["text","image"]}]},{"provider":"chadgpt-architect","task":"архитектор","label":"ChadGPT · архитектор","code":"arh","env":"CHADGPT_API_KEY","baseURL":"https://chadgpt.ru/api/v1/","api":"openai-completions","models":[{"id":"gpt-6.2-sol-pro","name":"GPT-6.2 Sol Pro","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"claude-5.5-opus","name":"Claude 5.5 Opus","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-4-carbon","name":"Gemini 4 Carbon","contextWindow":1048576,"maxTokens":65536,"input":["text","image"]},{"id":"deepseek-v4-pro","name":"DeepSeek V4 Pro","contextWindow":1000000,"maxTokens":131072,"input":["text"]},{"id":"glm-5.3-flash","name":"GLM 5.3 Flash","contextWindow":1000000,"maxTokens":131072,"input":["text"]}]},{"provider":"chadgpt-design","task":"дизайн","label":"ChadGPT · дизайн","code":"design","env":"CHADGPT_API_KEY","baseURL":"https://chadgpt.ru/api/v1/","api":"openai-completions","models":[{"id":"claude-5.5-opus","name":"Claude 5.5 Opus","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gpt-6.2-sol","name":"GPT-6.2 Sol","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-4-neon","name":"Gemini 4 Neon","contextWindow":1048576,"maxTokens":65536,"input":["text","image"]},{"id":"qwen3.8-max","name":"Qwen3.8 Max","contextWindow":1000000,"maxTokens":131072,"input":["text","image"]},{"id":"grok-4.7","name":"Grok 4.7","contextWindow":500000,"maxTokens":131072,"input":["text","image"]}]}]},{"id":"bh","display":"BotHub","referral":"https://bothub.ru/?invitedBy=9cxpmPgZ8_dc5CxK6StP-","sections":[{"provider":"bothub-text","task":"тексты","label":"BotHub · тексты","code":"text","env":"BOTHUB_API_KEY","baseURL":"https://openai.bothub.chat/v1/","api":"openai-completions","models":[{"id":"claude-sonnet-5.5","name":"Claude Sonnet 5.5","contextWindow":1000000,"maxTokens":131072,"input":["text","image"]},{"id":"gpt-6.2-astra","name":"GPT-6.2 Astra","contextWindow":1050000,"maxTokens":131072,"input":["text","image"]},{"id":"gemini-4-neon","name":"Gemini 4 Neon","contextWindow":1048576,"maxTokens":131072,"input":["text","image"]},{"id":"deepseek-v4-pro","name":"DeepSeek V4 Pro","contextWindow":1048576,"maxTokens":131072,"input":["text"]},{"id":"grok-4.7","name":"Grok 4.7","contextWindow":500000,"maxTokens":131072,"input":["text","image"]},{"id":"gpt-5.6-luna","name":"GPT-5.6 Luna","contextWindow":1050000,"maxTokens":131072,"input":["text","image"]}]},{"provider":"bothub-architect","task":"архитектор","label":"BotHub · архитектор","code":"arh","env":"BOTHUB_API_KEY","baseURL":"https://openai.bothub.chat/v1/","api":"openai-completions","models":[{"id":"gpt-6.2-sol-pro","name":"GPT-6.2 Sol Pro","contextWindow":1050000,"maxTokens":131072,"input":["text","image"]},{"id":"claude-opus-5.5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":131072,"input":["text","image"]},{"id":"gemini-4-carbon","name":"Gemini 4 Carbon","contextWindow":1048576,"maxTokens":131072,"input":["text","image"]},{"id":"deepseek-v4-pro","name":"DeepSeek V4 Pro","contextWindow":1048576,"maxTokens":131072,"input":["text"]},{"id":"gpt-5.4-pro","name":"GPT-5.4 Pro","contextWindow":1050000,"maxTokens":131072,"input":["text","image"]}]},{"provider":"bothub-design","task":"дизайн","label":"BotHub · дизайн","code":"design","env":"BOTHUB_API_KEY","baseURL":"https://openai.bothub.chat/v1/","api":"openai-completions","models":[{"id":"claude-opus-5.5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":131072,"input":["text","image"]},{"id":"gpt-6.2-sol","name":"GPT-6.2 Sol","contextWindow":1050000,"maxTokens":131072,"input":["text","image"]},{"id":"gemini-4-neon","name":"Gemini 4 Neon","contextWindow":1048576,"maxTokens":131072,"input":["text","image"]},{"id":"grok-4.7","name":"Grok 4.7","contextWindow":500000,"maxTokens":131072,"input":["text","image"]}]},{"provider":"bothub-image","task":"изображения","label":"BotHub · изображения","code":"img","env":"BOTHUB_API_KEY","baseURL":"https://openai.bothub.chat/v1/","api":"openai-completions","models":[{"id":"flux-2-max","name":"FLUX 2 Max","input":["text"]},{"id":"gpt-image-2.6","name":"GPT Image 2.6","input":["text"]},{"id":"gemini-nano-banana-2.1","name":"Nano Banana 2.1","input":["text"]},{"id":"qwen-image-3-pro","name":"Qwen Image 3 Pro","input":["text"]},{"id":"seedream-5-0-pro","name":"Seedream 5.0 Pro","input":["text"]}]},{"provider":"bothub-video","task":"видео","label":"BotHub · видео","code":"video","env":"BOTHUB_API_KEY","baseURL":"https://openai.bothub.chat/v1/","api":"openai-completions","models":[{"id":"veo-3.1","name":"Veo 3.1","input":["text"]},{"id":"veo-3.1-fast","name":"Veo 3.1 Fast","input":["text"]},{"id":"kling-v3-video","name":"Kling V3 Video","input":["text"]},{"id":"seedance-2.5","name":"Seedance 2.5","input":["text"]},{"id":"wan-3.0","name":"Wan 3.0","input":["text"]},{"id":"grok-imagine-video-1.5","name":"Grok Imagine Video 1.5","input":["text"]}]}]},{"id":"pv","display":"provod.ai","referral":"https://app.provod.ai/register?ref=R9D3QVKD","sections":[{"provider":"provod-text","task":"тексты","label":"provod · тексты","code":"text","env":"PROVOD_API_KEY","baseURL":"https://api.provod.ai/v1/","api":"openai-completions","models":[{"id":"gpt-5.5","name":"GPT-5.5","contextWindow":1050000,"maxTokens":128000,"input":["text","image"]},{"id":"claude-sonnet-5.5","name":"Claude Sonnet 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-4-neon","name":"Gemini 4 Neon","contextWindow":1048576,"maxTokens":131072,"input":["text","image"]},{"id":"deepseek-v4.1-flash","name":"DeepSeek V4.1 Flash","contextWindow":1048576,"maxTokens":131072,"input":["text","image"]},{"id":"qwen4-max","name":"Qwen4 Max","contextWindow":1000000,"maxTokens":131072,"input":["text","image"]},{"id":"grok-4.7","name":"Grok 4.7","contextWindow":500000,"maxTokens":131072,"input":["text","image"]}]},{"provider":"provod-architect","task":"архитектор","label":"provod · архитектор","code":"arh","env":"PROVOD_API_KEY","baseURL":"https://api.provod.ai/v1/","api":"openai-completions","models":[{"id":"gpt-5.5-pro","name":"GPT-5.5 Pro","contextWindow":1050000,"maxTokens":128000,"input":["text","image"]},{"id":"claude-opus-5.5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-4-carbon","name":"Gemini 4 Carbon","contextWindow":1048576,"maxTokens":131072,"input":["text","image"]},{"id":"deepseek-v4-pro","name":"DeepSeek V4 Pro","contextWindow":1048576,"maxTokens":131072,"input":["text"]},{"id":"glm-5.3","name":"GLM 5.3","contextWindow":1048576,"maxTokens":131072,"input":["text"]}]},{"provider":"provod-design","task":"дизайн","label":"provod · дизайн","code":"design","env":"PROVOD_API_KEY","baseURL":"https://api.provod.ai/v1/","api":"openai-completions","models":[{"id":"claude-opus-5.5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gpt-5.5","name":"GPT-5.5","contextWindow":1050000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-4-neon","name":"Gemini 4 Neon","contextWindow":1048576,"maxTokens":131072,"input":["text","image"]},{"id":"qwen4-max","name":"Qwen4 Max","contextWindow":1000000,"maxTokens":131072,"input":["text","image"]}]},{"provider":"provod-image","task":"изображения","label":"provod · изображения","code":"img","env":"PROVOD_API_KEY","baseURL":"https://api.provod.ai/v1/","api":"openai-completions","models":[{"id":"black-forest-labs/flux-3-image","name":"FLUX 3 Image","input":["text"]},{"id":"gpt-image-2.5-sunburst","name":"GPT Image 2.5 Sunburst","input":["text"]},{"id":"gpt-image-2.5-flare","name":"GPT Image 2.5 Flare","input":["text"]},{"id":"gemini-3.1-flash-image","name":"Nano Banana 2","input":["text"]},{"id":"qwen/qwen-image-3-pro","name":"Qwen Image 3 Pro","input":["text"]}]},{"provider":"provod-video","task":"видео","label":"provod · видео","code":"video","env":"PROVOD_API_KEY","baseURL":"https://api.provod.ai/v1/","api":"openai-completions","models":[{"id":"veo-3.1","name":"Veo 3.1","input":["text"]},{"id":"veo-3.1-fast","name":"Veo 3.1 Fast","input":["text"]},{"id":"kling-v3.0-pro","name":"Kling Video 3.0 Pro","input":["text"]},{"id":"seedance-2.5","name":"Seedance 2.5","input":["text"]},{"id":"wan-3.0","name":"Wan 3.0","input":["text"]}]}]},{"id":"gt","display":"GPTunnel","referral":"https://gptunnel.ru/?ref=6715f31cea8d330001253e49","sections":[{"provider":"gptunnel-text","task":"тексты","label":"GPTunnel · тексты","code":"text","env":"GPTUNNEL_API_KEY","baseURL":"https://gptunnel.ru/v1/","api":"openai-completions","models":[{"id":"gpt-6.2-astra","name":"GPT-6.2 Astra","contextWindow":1050000,"maxTokens":128000,"input":["text","image"]},{"id":"claude-5.5-sonnet","name":"Claude 5.5 Sonnet","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-3.8-flash","name":"Gemini 3.8 Flash","contextWindow":1048576,"maxTokens":65536,"input":["text","image"]},{"id":"deepseek-v4-flash","name":"DeepSeek V4 Flash","contextWindow":1048576,"maxTokens":131072,"input":["text"]},{"id":"qwen3.8-max","name":"Qwen3.8 Max","contextWindow":1000000,"maxTokens":64000,"input":["text","image"]},{"id":"grok-4.7","name":"Grok 4.7","contextWindow":500000,"maxTokens":131072,"input":["text","image"]},{"id":"kimi-k3","name":"Kimi K3","contextWindow":1048576,"maxTokens":131072,"input":["text"]}]},{"provider":"gptunnel-architect","task":"архитектор","label":"GPTunnel · архитектор","code":"arh","env":"GPTUNNEL_API_KEY","baseURL":"https://gptunnel.ru/v1/","api":"openai-completions","models":[{"id":"gpt-6.2-sol","name":"GPT-6.2 Sol","contextWindow":1050000,"maxTokens":128000,"input":["text","image"]},{"id":"claude-opus-5.5","name":"Claude Opus 5.5","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gemini-4-carbon","name":"Gemini 4 Carbon","contextWindow":1048576,"maxTokens":32768,"input":["text","image"]},{"id":"deepseek-v4-pro","name":"DeepSeek V4 Pro","contextWindow":1048576,"maxTokens":131072,"input":["text"]},{"id":"glm-5.3","name":"GLM 5.3","contextWindow":1048576,"maxTokens":131072,"input":["text"]}]},{"provider":"gptunnel-design","task":"дизайн","label":"GPTunnel · дизайн","code":"design","env":"GPTUNNEL_API_KEY","baseURL":"https://gptunnel.ru/v1/","api":"openai-completions","models":[{"id":"claude-5.5-sonnet","name":"Claude 5.5 Sonnet","contextWindow":1000000,"maxTokens":128000,"input":["text","image"]},{"id":"gpt-4o","name":"GPT-4o","contextWindow":128000,"maxTokens":4096,"input":["text","image"]},{"id":"gemini-3.8-flash","name":"Gemini 3.8 Flash","contextWindow":1048576,"maxTokens":65536,"input":["text","image"]},{"id":"deepseek-v4-flash-vision","name":"DeepSeek V4 Flash Vision","contextWindow":1048576,"maxTokens":131072,"input":["text","image"]},{"id":"qwen3.8-max","name":"Qwen3.8 Max","contextWindow":1000000,"maxTokens":64000,"input":["text","image"]},{"id":"grok-4.7","name":"Grok 4.7","contextWindow":500000,"maxTokens":131072,"input":["text","image"]}]},{"provider":"gptunnel-image","task":"изображения","label":"GPTunnel · изображения","code":"img","env":"GPTUNNEL_API_KEY","baseURL":"https://gptunnel.ru/v1/","api":"openai-completions","models":[{"id":"flux-3-image","name":"FLUX 3 Image","input":["text"]},{"id":"gpt-image-2.6-sunburst","name":"GPT Image 2.6 Sunburst","input":["text"]},{"id":"google-imagen-4","name":"Google Imagen 4","input":["text"]},{"id":"nano-banana-2-1","name":"Nano Banana 2.1","input":["text"]},{"id":"seedream-5.5","name":"Seedream 5.5","input":["text"]}]},{"provider":"gptunnel-video","task":"видео","label":"GPTunnel · видео","code":"video","env":"GPTUNNEL_API_KEY","baseURL":"https://gptunnel.ru/v1/","api":"openai-completions","models":[{"id":"glabs-veo-3-1-fast","name":"Veo 3.1 Fast","input":["text"]},{"id":"kling-v2-1-master","name":"Kling 2.1 Master","input":["text"]},{"id":"seedance-2-5","name":"Seedance 2.5","input":["text"]},{"id":"wan-3.0","name":"Wan 3.0","input":["text"]},{"id":"gemini-omni-1.2-flash","name":"Gemini Omni 1.2 Flash","input":["text"]}]}]}];
		const DEFAULT_KEY = "ai-hubs-default-hub";

		const wrap = { display: "flex", flexDirection: "column", gap: "12px", padding: "16px", maxWidth: "900px", lineHeight: "1.5" };
		const heading = { fontSize: "15px", fontWeight: 600, margin: 0 };
		const subheading = { fontSize: "13px", fontWeight: 600, margin: 0 };
		const paragraph = { margin: 0, fontSize: "13px", opacity: 0.85 };
		const note = { margin: 0, fontSize: "12px", opacity: 0.65 };
		const linkRow = { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" };
		const link = { color: "inherit", textDecoration: "underline", textUnderlineOffset: "2px" };
		const question = { display: "inline-flex", alignItems: "center", justifyContent: "center", width: "16px", height: "16px", borderRadius: "50%", border: "1px solid currentColor", fontSize: "11px", cursor: "help", opacity: 0.75, userSelect: "none" };
		const divider = { height: "1px", background: "currentColor", opacity: 0.15 };
		const row = { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" };
		const label = { fontSize: "12px", opacity: 0.75, minWidth: "170px" };
		const input = { fontSize: "12px", padding: "4px 8px", borderRadius: "6px", border: "1px solid currentColor", background: "transparent", color: "inherit" };
		const inputCode = { ...input, width: "90px" };
		const select = { ...input, minWidth: "220px" };
		const button = { fontSize: "12px", padding: "5px 12px", borderRadius: "6px", border: "1px solid currentColor", background: "transparent", color: "inherit", cursor: "pointer" };
		const buttonDanger = { ...button, opacity: 0.8 };
		const error = { margin: 0, fontSize: "12px", color: "#e5484d" };
		const ok = { margin: 0, fontSize: "12px", color: "#30a46c" };
		const chip = { fontSize: "11px", opacity: 0.7, border: "1px solid currentColor", borderRadius: "999px", padding: "1px 8px" };

		function shortcodeOf(displayName) {
			const match = /\[([^\]]{1,16})\]\s*$/.exec(typeof displayName === "string" ? displayName : "");
			return match === null ? "" : match[1];
		}
		function baseLabelOf(displayName, fallback) {
			const text = typeof displayName === "string" ? displayName : "";
			return text.replace(/\s*\[[^\]]{1,16}\]\s*$/, "") || fallback;
		}
		function displayNameFor(baseLabel, code) {
			const trimmed = typeof code === "string" ? code.trim() : "";
			return trimmed.length === 0 ? baseLabel : baseLabel + " [" + trimmed + "]";
		}
		function routeIdFor(hubId, code, name, taken) {
			let stem = (code.length > 0 ? code : name).toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
			if (stem.length === 0) stem = "binding";
			let route = hubId + "-custom-" + stem;
			let suffix = 2;
			while (taken.indexOf(route) >= 0) { route = hubId + "-custom-" + stem + "-" + suffix; suffix += 1; }
			return route;
		}
		function readDefaultHub() {
			try { const value = window.localStorage.getItem(DEFAULT_KEY); return value || HUBS[0].id; } catch { return HUBS[0].id; }
		}
		function writeDefaultHub(id) {
			try { window.localStorage.setItem(DEFAULT_KEY, id); } catch { /* ignore */ }
		}
		function modelEntryOf(hub, modelId) {
			for (const section of hub.sections) {
				for (const model of section.models) if (model.id === modelId) return model;
			}
			return { id: modelId, name: modelId, input: ["text"] };
		}
		function allModelsOf(hub) {
			const seen = new Map();
			for (const section of hub.sections) for (const model of section.models) if (!seen.has(model.id)) seen.set(model.id, model);
			return [...seen.values()];
		}

		function AiHubsSettings(props) {
			const ctx = props.ctx;
			const [view, setView] = react.useState(null);
			const [status, setStatus] = react.useState("loading");
			const [message, setMessage] = react.useState("");
			const [failure, setFailure] = react.useState("");
			const [busy, setBusy] = react.useState(false);
			const [defaultHub, setDefaultHub] = react.useState(() => readDefaultHub());
			const [codes, setCodes] = react.useState({});
			const [models, setModels] = react.useState({});
			const [customs, setCustoms] = react.useState([]);
			const [draft, setDraft] = react.useState({ hub: readDefaultHub(), name: "", code: "", model: "", context: "", max: "", image: false });
			const [keys, setKeys] = react.useState({});
			const [keyDrafts, setKeyDrafts] = react.useState({});
			const [keyBusy, setKeyBusy] = react.useState(false);
			const [keyMessage, setKeyMessage] = react.useState("");

			const reload = react.useCallback(async () => {
				try {
					const described = await ctx.remote.settings.describe();
					if (!described || described.ok !== true) {
						setFailure(described && described.error ? described.error.message : "Настройки недоступны");
						setStatus("error");
						return;
					}
					const namespaces = described.value && Array.isArray(described.value.namespaces) ? described.value.namespaces : [];
					const namespace = namespaces.find((entry) => entry.ns === "llm-pi-ai");
					if (namespace === undefined) {
						setFailure("Настройки llm-pi-ai не найдены");
						setStatus("error");
						return;
					}
					const providers = namespace.value && namespace.value.providers ? namespace.value.providers : {};
					const nextCodes = {};
					const nextModels = {};
					for (const hub of HUBS) {
						for (const section of hub.sections) {
							const live = providers[section.provider] || {};
							nextCodes[section.provider] = shortcodeOf(live.displayName) || section.code;
							const liveModels = Array.isArray(live.models) ? live.models : [];
							nextModels[section.provider] = liveModels.length > 0 ? liveModels[0].id : (section.models[0] ? section.models[0].id : "");
						}
					}
					const nextCustoms = [];
					for (const route of Object.keys(providers)) {
						const hub = HUBS.find((h) => route.indexOf(h.id + "-custom-") === 0);
						if (hub === undefined) continue;
						const profile = providers[route] || {};
						const model = Array.isArray(profile.models) && profile.models.length > 0 ? profile.models[0] : {};
						nextCustoms.push({
							route,
							hub: hub.id,
							name: baseLabelOf(profile.displayName, route),
							code: shortcodeOf(profile.displayName),
							model: typeof model.id === "string" ? model.id : "",
						});
					}
					setView(namespace);
					setCodes(nextCodes);
					setModels(nextModels);
					setCustoms(nextCustoms);
					setStatus("ready");
					setFailure("");
				} catch (cause) {
					setFailure(String(cause));
					setStatus("error");
				}
			}, [ctx]);

			react.useEffect(() => { reload(); }, [reload]);

			const loadKeys = react.useCallback(async () => {
				const envs = HUBS.map((hub) => (hub.sections[0] ? hub.sections[0].env : "")).filter((env) => env.length > 0);
				try {
					const response = await ctx.remote.credentials.describe(envs);
					if (response && response.ok === true) setKeys(response.value || {});
					else setKeyMessage("Ошибка: " + (response && response.error ? response.error.message : "не удалось получить статус ключей"));
				} catch (cause) {
					setKeyMessage("Ошибка: " + String(cause));
				}
			}, [ctx]);

			react.useEffect(() => { loadKeys(); }, [loadKeys]);

			const saveKey = async (env) => {
				const value = (keyDrafts[env] || "").trim();
				if (value.length === 0) return;
				setKeyBusy(true);
				setKeyMessage("");
				try {
					const response = await ctx.remote.credentials.set(env, value);
					if (response && response.ok === true) {
						setKeyDrafts((current) => ({ ...current, [env]: "" }));
						setKeyMessage("Ключ сохранён: " + env);
						await loadKeys();
					} else {
						setKeyMessage("Ошибка: " + (response && response.error ? response.error.message : "не удалось сохранить"));
					}
				} catch (cause) {
					setKeyMessage("Ошибка: " + String(cause));
				} finally {
					setKeyBusy(false);
				}
			};

			const removeKey = async (env) => {
				setKeyBusy(true);
				setKeyMessage("");
				try {
					const response = await ctx.remote.credentials.unset(env);
					if (response && response.ok === true) {
						setKeyMessage("Ключ удалён: " + env);
						await loadKeys();
					} else {
						setKeyMessage("Ошибка: " + (response && response.error ? response.error.message : "не удалось удалить"));
					}
				} catch (cause) {
					setKeyMessage("Ошибка: " + String(cause));
				} finally {
					setKeyBusy(false);
				}
			};

			const applyOps = async (ops, successMessage) => {
				if (view === null) return;
				setBusy(true);
				setFailure("");
				setMessage("");
				try {
					const response = await ctx.remote.settings.mutate("llm-pi-ai", ops, view.revision);
					if (!response || response.ok !== true) {
						setFailure(response && response.error ? response.error.message : "Не удалось сохранить");
					} else {
						setMessage(successMessage);
						await reload();
					}
				} catch (cause) {
					setFailure(String(cause));
				} finally {
					setBusy(false);
				}
			};

			const saveBindings = async () => {
				if (view === null) return;
				const providers = view.value && view.value.providers ? view.value.providers : {};
				const ops = [];
				for (const hub of HUBS) {
					for (const section of hub.sections) {
						const live = providers[section.provider] || {};
						const baseLabel = baseLabelOf(live.displayName, section.label);
						const code = typeof codes[section.provider] === "string" ? codes[section.provider] : "";
						const modelId = typeof models[section.provider] === "string" && models[section.provider] !== ""
							? models[section.provider]
							: (section.models[0] ? section.models[0].id : "");
						const model = modelEntryOf(hub, modelId);
						const profile = {
							displayName: displayNameFor(baseLabel, code),
							api: section.api || "openai-completions",
							baseURL: section.baseURL,
							apiKeyEnv: section.env,
							models: [model],
						};
						if (section.headers !== undefined) profile.headers = section.headers;
						ops.push({ op: "set", path: ["providers", section.provider], value: profile });
					}
				}
				await applyOps(ops, "Связки сохранены");
			};

			const addCustom = async () => {
				if (view === null) return;
				const name = draft.name.trim();
				const code = draft.code.trim();
				const modelId = draft.model.trim();
				const hub = HUBS.find((h) => h.id === draft.hub) || HUBS[0];
				if (name.length === 0 || modelId.length === 0) {
					setFailure("Укажите название связки и модель");
					return;
				}
				const providers = view.value && view.value.providers ? view.value.providers : {};
				const route = routeIdFor(hub.id, code, name, Object.keys(providers));
				const model = modelEntryOf(hub, modelId);
				const entry = { id: model.id, name: model.name, input: draft.image ? ["text", "image"] : (model.input || ["text"]) };
				const context = parseInt(draft.context, 10);
				const maxTokens = parseInt(draft.max, 10);
				if (Number.isFinite(context) && context > 0) entry.contextWindow = context;
				if (Number.isFinite(maxTokens) && maxTokens > 0) entry.maxTokens = maxTokens;
				const profile = {
					displayName: displayNameFor(name, code),
					api: "openai-completions",
					baseURL: hub.sections[0] ? hub.sections[0].baseURL : "",
					apiKeyEnv: hub.sections[0] ? hub.sections[0].env : "",
					models: [entry],
				};
				await applyOps([{ op: "set", path: ["providers", route], value: profile }], "Связка добавлена: " + displayNameFor(name, code));
				setDraft({ hub: draft.hub, name: "", code: "", model: "", context: "", max: "", image: false });
			};

			const removeCustom = async (route) => {
				await applyOps([{ op: "unset", path: ["providers", route] }], "Связка удалена");
			};

			const children = [
				react.createElement("h2", { style: heading }, "AI Hubs"),
				react.createElement("p", { style: paragraph },
					"Один бандл для восьми OpenAI-совместимых хабов. Ключи хранятся в хранилище учётных данных профиля; в файлах плагина ключей нет."
				),
				react.createElement("h3", { style: subheading }, "Хаб по умолчанию"),
				react.createElement("p", { style: note },
					"Отметьте хаб, который подставляется по умолчанию в конструкторе связок и показывается первым. Выбор хранится в этом браузере."
				),
			];

			for (const hub of HUBS) {
				children.push(react.createElement("div", { style: row, key: "hub-" + hub.id },
					react.createElement("label", { style: label },
						react.createElement("input", {
							type: "checkbox",
							checked: defaultHub === hub.id,
							onChange: () => { setDefaultHub(hub.id); writeDefaultHub(hub.id); setDraft((current) => ({ ...current, hub: hub.id, model: "" })); },
						}),
						" " + hub.display
					),
					react.createElement("span", { style: chip }, hub.sections[0] ? hub.sections[0].env : ""),
					react.createElement("a", { style: link, href: hub.referral, target: "_blank", rel: "noopener noreferrer" }, "панель"),
					react.createElement(Tooltip, { text: "Реферальная ссылка автора: вам цена та же, автор получает бонус от сервиса." }, "?")
				));
			}


			const keyList = [
				react.createElement("h3", { style: subheading }, "API-ключи хабов"),
				react.createElement("p", { style: note },
					"Ключ пишется в защищённое хранилище креденшелов профиля (DSH_HOME/.credentials.yaml), а не в конфиг плагина, поэтому модель не получает его в контексте. Подсказка «?» рядом с полем объясняет риски и альтернативные способы передачи."
				),
			];
			for (const hub of HUBS) {
				const env = hub.sections[0] ? hub.sections[0].env : "";
				const info = keys[env] || {};
				const configured = info.configured === true;
				const value = keyDrafts[env] || "";
				keyList.push(react.createElement("div", { style: row, key: "key-" + hub.id },
					react.createElement("span", { style: label }, hub.display),
					react.createElement("span", { style: chip }, env),
					react.createElement("input", {
						style: input,
						type: "password",
						autoComplete: "new-password",
						placeholder: configured ? (info.masked || "ключ сохранён") : "API-ключ",
						value,
						onChange: (event) => setKeyDrafts((current) => ({ ...current, [env]: event.target.value })),
						onKeyDown: (event) => { if (event.key === "Enter") saveKey(env); },
					}),
					react.createElement("button", { style: button, disabled: keyBusy || value.trim().length === 0, onClick: () => saveKey(env) }, "Сохранить"),
					configured && react.createElement("button", { style: buttonDanger, disabled: keyBusy, onClick: () => removeKey(env) }, "Удалить"),
					react.createElement("span", { style: chip }, configured ? "задан" : "не задан"),
					react.createElement(Tooltip, { text: KEY_WARNING }, "?"),
					react.createElement("a", { style: link, href: hub.referral, target: "_blank", rel: "noopener noreferrer" }, "где взять ключ")
				));
			}
			if (keyMessage.length > 0) keyList.push(react.createElement("p", { style: keyMessage.indexOf("Ошибка") === 0 ? error : ok }, keyMessage));
			children.push(...keyList);
			children.push(react.createElement("div", { style: divider }));
			children.push(react.createElement("p", { style: note }, "Ссылки на панели реферальные: цена для вас та же, автор получает бонус от сервиса."));
			children.push(react.createElement("div", { style: divider }));
			children.push(react.createElement("h3", { style: subheading }, "Связки разделов: задача → нейросеть → шорткод"));
			children.push(react.createElement("p", { style: note },
				"Для каждого раздела выберите модель из каталога хаба и короткую метку. Метка видна в селекторе моделей как [метка]; сохранение пишет displayName и models в слой настроек llm-pi-ai."
			));

			if (status === "loading") {
				children.push(react.createElement("p", { style: note }, "Загружаю настройки…"));
			} else if (status === "error") {
				children.push(react.createElement("p", { style: error }, failure));
				children.push(react.createElement("button", { style: button, onClick: reload, disabled: busy }, "Повторить"));
			} else {
				for (const hub of HUBS) {
					children.push(react.createElement("h4", { style: subheading, key: "h-" + hub.id }, hub.display));
					for (const section of hub.sections) {
						const optionModels = section.models;
						children.push(react.createElement("div", { style: row, key: section.provider },
							react.createElement("span", { style: label }, section.task + " · " + section.label),
							react.createElement("select", {
								style: select,
								value: typeof models[section.provider] === "string" ? models[section.provider] : "",
								onChange: (event) => {
									const value = event.target.value;
									setModels((current) => ({ ...current, [section.provider]: value }));
								},
							}, optionModels.map((model) => react.createElement("option", { key: model.id, value: model.id }, model.name))),
							react.createElement("input", {
								style: inputCode,
								value: typeof codes[section.provider] === "string" ? codes[section.provider] : "",
								placeholder: "шорткод",
								maxLength: 16,
								onChange: (event) => {
									const value = event.target.value;
									setCodes((current) => ({ ...current, [section.provider]: value }));
								},
							}),
							react.createElement("span", { style: chip }, section.provider)
						));
					}
				}
				children.push(react.createElement("button", { style: button, onClick: saveBindings, disabled: busy }, "Сохранить связки"));
				children.push(react.createElement("div", { style: divider }));
				children.push(react.createElement("h3", { style: subheading }, "Свои связки"));
				children.push(react.createElement("p", { style: note },
					"Создайте связку под любую модель любого хаба: она появится отдельной группой в селекторе моделей и будет вызывать выбранную модель через API этого хаба."
				));
				if (customs.length === 0) {
					children.push(react.createElement("p", { style: note }, "Пока нет своих связок."));
				}
				for (const item of customs) {
					children.push(react.createElement("div", { style: row, key: item.route },
						react.createElement("span", { style: label }, item.name + (item.code ? " [" + item.code + "]" : "")),
						react.createElement("span", { style: chip }, item.model),
						react.createElement("span", { style: chip }, item.route),
						react.createElement("button", { style: buttonDanger, onClick: () => removeCustom(item.route), disabled: busy }, "Удалить")
					));
				}
				const draftHub = HUBS.find((h) => h.id === draft.hub) || HUBS[0];
				const draftModels = allModelsOf(draftHub);
				children.push(react.createElement("div", { style: row },
					react.createElement("select", {
						style: select,
						value: draft.hub,
						onChange: (event) => {
							const value = event.target.value;
							setDraft((current) => ({ ...current, hub: value, model: "" }));
						},
					}, HUBS.map((hub) => react.createElement("option", { key: hub.id, value: hub.id }, hub.display))),
					react.createElement("input", {
						style: input,
						placeholder: "Название связки",
						value: draft.name,
						onChange: (event) => setDraft((current) => ({ ...current, name: event.target.value })),
					}),
					react.createElement("input", {
						style: inputCode,
						placeholder: "шорткод",
						maxLength: 16,
						value: draft.code,
						onChange: (event) => setDraft((current) => ({ ...current, code: event.target.value })),
					}),
					react.createElement("select", {
						style: select,
						value: draft.model,
						onChange: (event) => {
							const value = event.target.value;
							setDraft((current) => ({ ...current, model: value }));
						},
					}, [react.createElement("option", { key: "", value: "" }, "— модель —"), ...draftModels.map((model) => react.createElement("option", { key: model.id, value: model.id }, model.name + " (" + model.id + ")"))]),
					react.createElement("input", {
						style: inputCode,
						placeholder: "контекст",
						value: draft.context,
						onChange: (event) => setDraft((current) => ({ ...current, context: event.target.value })),
					}),
					react.createElement("input", {
						style: inputCode,
						placeholder: "макс. ответ",
						value: draft.max,
						onChange: (event) => setDraft((current) => ({ ...current, max: event.target.value })),
					}),
					react.createElement("label", { style: note },
						react.createElement("input", {
							type: "checkbox",
							checked: draft.image,
							onChange: (event) => setDraft((current) => ({ ...current, image: event.target.checked })),
						}),
						" принимает картинки"
					),
					react.createElement("button", { style: button, onClick: addCustom, disabled: busy }, "Добавить связку")
				));
				if (busy) children.push(react.createElement("p", { style: note }, "Сохраняю…"));
				if (failure) children.push(react.createElement("p", { style: error }, failure));
				if (message) children.push(react.createElement("p", { style: ok }, message));
			}

			return react.createElement("div", { style: wrap }, children);
		}

		const name = "ai-hubs-models";
		const inject = ["slots", "remote", "remote.settings", "remote.credentials"];

		function apply(ctx) {
			try {
				ctx.slots.inject("settings.section", () => ctx.slots.register({
					name: "settings.section",
					id: "ai-hubs",
					order: 46,
					label: () => "AI Hubs",
				}, () => react.createElement(AiHubsSettings, { ctx: ctx })));
			} catch (cause) {
				console.error("[ai-hubs-models] settings card failed to mount:", cause);
			}
		}

		exports.AiHubsSettings = AiHubsSettings;
		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		return module.exports;
	}
});
