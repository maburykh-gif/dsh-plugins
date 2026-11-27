/**
 * dsh-aitunnel-models — browser half.
 *
 * A Settings → AITunnel card with three jobs:
 *   1. the AITunnel key page link, the author's referral link (disclosed) and docs;
 *   2. editable shortcodes for the built-in model sections;
 *   3. user-defined sections: pick any model of the hub, name it, give it a
 *      shortcode — the section is written into the llm-pi-ai settings layer as a
 *      normal OpenAI-compatible provider route, so it appears in the model picker.
 *
 * Nothing opens by itself, no popups, no timers, no background requests. The
 * only writes happen after an explicit button click.
 */
window.__ModuleLoader__.load({
	id: "dsh-aitunnel-models",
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
						position: "absolute", top: "100%", left: 0, marginTop: "6px",
						width: "340px", maxWidth: "70vw", zIndex: 1000,
						padding: "8px 10px", borderRadius: "8px",
						border: "1px solid color-mix(in srgb, currentColor 25%, transparent)",
						background: "var(--dsw-specific-menu, rgba(24,24,28,0.97))",
						color: "inherit", fontSize: "12px", lineHeight: 1.45,
						whiteSpace: "normal", boxShadow: "0 8px 28px rgba(0,0,0,0.28)",
					}
				}, props.text)
			);
		}

		const KEY_WARNING = "Ключ сохраняется в защищённом хранилище креденшелов профиля (DSH_HOME/.credentials.yaml), а не в cordis.patch.yml этого плагина, поэтому в контекст модели он не попадает. Но это файл на диске: при полном доступе к файловой системе агент теоретически может его прочитать — не вставляйте ключи в чат. Альтернативы: 1) переменная окружения HUB_API_KEY перед запуском DSH; 2) ввод на странице «Модели» (Настройки → Модели); 3) вручную в DSH_HOME/.credentials.yaml, раздел refs.";

		const HUB = "AITunnel";
		const SLUG = "aitunnel";
		const ENV = "AITUNNEL_API_KEY";
		const BASE_URL = "https://api.aitunnel.ru/v1/";
		const REFERRAL_URL = "https://aitunnel.ru/?r=1286";
		const DOCS_URL = "https://aitunnel.ru/docs";
		const KEY_URL = "https://aitunnel.ru/docs/keys";
		const SETTINGS_NS = "llm-pi-ai";
		const BUILTIN = [{"route": "aitunnel", "label": "AITunnel · тексты", "code": "text"}, {"route": "aitunnel-architect", "label": "AITunnel · архитектор", "code": "arh"}, {"route": "aitunnel-design", "label": "AITunnel · дизайн", "code": "design"}, {"route": "aitunnel-image", "label": "AITunnel · изображения", "code": "img"}, {"route": "aitunnel-video", "label": "AITunnel · видео", "code": "video"}];
		const MODELS = [
			{"id": "claude-sonnet-5.5", "name": "Claude Sonnet 5.5"},
			{"id": "claude-sonnet-5", "name": "Claude Sonnet 5"},
			{"id": "claude-sonnet-4.6", "name": "Claude Sonnet 4.6"},
			{"id": "claude-opus-5.5", "name": "Claude Opus 5.5"},
			{"id": "claude-haiku-4.5", "name": "Claude Haiku 4.5"},
			{"id": "gpt-6.1-terra", "name": "GPT-6.1 Terra"},
			{"id": "gpt-6.1-sol", "name": "GPT-6.1 Sol"},
			{"id": "gpt-6.1-sol-pro", "name": "GPT-6.1 Sol Pro"},
			{"id": "gpt-5.6-terra-pro", "name": "GPT-5.6 Terra Pro"},
			{"id": "gemini-3.8-flash", "name": "Gemini 3.8 Flash"},
			{"id": "gemini-3.1-pro-preview", "name": "Gemini 3.1 Pro"},
			{"id": "gemini-4-argon", "name": "Gemini 4 Argon"},
			{"id": "deepseek-v4-pro", "name": "DeepSeek V4 Pro"},
			{"id": "kimi-k3", "name": "Kimi K3"},
			{"id": "kimi-k3.1-pro", "name": "Kimi K3.1 Pro"},
			{"id": "qwen3.8-max", "name": "Qwen3.8 Max"},
			{"id": "grok-4.7", "name": "Grok 4.7"}
		];

		const wrap = {
			display: "flex",
			flexDirection: "column",
			gap: "12px",
			padding: "16px",
			maxWidth: "760px",
			lineHeight: "1.5"
		};
		const heading = { fontSize: "15px", fontWeight: 600, margin: 0 };
		const subheading = { fontSize: "13px", fontWeight: 600, margin: 0 };
		const paragraph = { margin: 0, fontSize: "13px", opacity: 0.85 };
		const note = { margin: 0, fontSize: "12px", opacity: 0.65 };
		const linkRow = { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" };
		const link = { color: "inherit", textDecoration: "underline", textUnderlineOffset: "2px" };
		const question = {
			display: "inline-flex",
			alignItems: "center",
			justifyContent: "center",
			width: "16px",
			height: "16px",
			borderRadius: "50%",
			border: "1px solid currentColor",
			fontSize: "11px",
			cursor: "help",
			opacity: 0.75,
			userSelect: "none"
		};
		const divider = { height: "1px", background: "currentColor", opacity: 0.15 };
		const row = { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" };
		const label = { fontSize: "12px", opacity: 0.75, minWidth: "150px" };
		const input = { fontSize: "12px", padding: "4px 8px", borderRadius: "6px", border: "1px solid currentColor", background: "transparent", color: "inherit" };
		const inputCode = { ...input, width: "90px" };
		const inputModel = { ...input, minWidth: "280px" };
		const button = { fontSize: "12px", padding: "5px 12px", borderRadius: "6px", border: "1px solid currentColor", background: "transparent", color: "inherit", cursor: "pointer" };
		const buttonDanger = { ...button, opacity: 0.8 };
		const error = { margin: 0, fontSize: "12px", color: "#e5484d" };
		const ok = { margin: 0, fontSize: "12px", color: "#30a46c" };
		const chip = { fontSize: "11px", opacity: 0.7, border: "1px solid currentColor", borderRadius: "999px", padding: "1px 8px" };

		/** Shortcode from a display name: the trailing [code], if any. */
		function shortcodeOf(displayName) {
			const match = /\[([^\]]{1,16})\]\s*$/.exec(typeof displayName === "string" ? displayName : "");
			return match === null ? "" : match[1];
		}

		/** A display name without its shortcode suffix. */
		function baseLabelOf(displayName, fallback) {
			const text = typeof displayName === "string" ? displayName : "";
			return text.replace(/\s*\[[^\]]{1,16}\]\s*$/, "") || fallback;
		}

		/** Compose the display name shown in the model picker. */
		function displayNameFor(baseLabel, code) {
			const trimmed = typeof code === "string" ? code.trim() : "";
			return trimmed.length === 0 ? baseLabel : baseLabel + " [" + trimmed + "]";
		}

		/** HTML-safe unique route id for a user section. */
		function routeIdFor(code, name, taken) {
			let stem = (code.length > 0 ? code : name)
				.toLowerCase()
				.replace(/[^a-z0-9_-]+/g, "-")
				.replace(/^-+|-+$/g, "");
			if (stem.length === 0) stem = "section";
			let route = SLUG + "-custom-" + stem;
			let suffix = 2;
			while (taken.indexOf(route) >= 0) {
				route = SLUG + "-custom-" + stem + "-" + suffix;
				suffix += 1;
			}
			return route;
		}

		/**
		 * The Settings section for AITunnel.
		 * @param {object} props carries the client context with the settings remote
		 * @returns {import('react').ReactElement} the section body
		 */
		function AitunnelSettings(props) {
			const ctx = props.ctx;
			const [view, setView] = react.useState(null);
			const [status, setStatus] = react.useState("loading");
			const [message, setMessage] = react.useState("");
			const [failure, setFailure] = react.useState("");
			const [busy, setBusy] = react.useState(false);
			const [codes, setCodes] = react.useState({});
			const [customs, setCustoms] = react.useState([]);
			const [draft, setDraft] = react.useState({ name: "", code: "", model: "", context: "", max: "", image: false });
			const [keyInfo, setKeyInfo] = react.useState({});
			const [keyDraft, setKeyDraft] = react.useState("");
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
					const namespace = namespaces.find((entry) => entry.ns === SETTINGS_NS);
					if (namespace === undefined) {
						setFailure("Настройки llm-pi-ai не найдены");
						setStatus("error");
						return;
					}
					const providers = namespace.value && namespace.value.providers ? namespace.value.providers : {};
					const nextCodes = {};
					for (const section of BUILTIN) {
						const live = providers[section.route] || {};
						const code = shortcodeOf(live.displayName) || section.code;
						nextCodes[section.route] = code;
					}
					const nextCustoms = [];
					for (const route of Object.keys(providers)) {
						if (route.indexOf(SLUG + "-custom-") !== 0) continue;
						const profile = providers[route] || {};
						const model = Array.isArray(profile.models) && profile.models.length > 0 ? profile.models[0] : {};
						nextCustoms.push({
							route: route,
							name: baseLabelOf(profile.displayName, route),
							code: shortcodeOf(profile.displayName),
							model: typeof model.id === "string" ? model.id : "",
							context: model.contextWindow,
							max: model.maxTokens
						});
					}
					setView(namespace);
					setCodes(nextCodes);
					setCustoms(nextCustoms);
					setStatus("ready");
					setFailure("");
				} catch (cause) {
					setFailure(String(cause));
					setStatus("error");
				}
			}, [ctx]);

			react.useEffect(() => { reload(); }, [reload]);

			const loadKey = react.useCallback(async () => {
				try {
					const response = await ctx.remote.credentials.describe([ENV]);
					if (response && response.ok === true) {
						setKeyInfo((response.value && response.value[ENV]) || {});
					} else {
						setKeyMessage("Ошибка: " + (response && response.error ? response.error.message : "не удалось получить статус ключа"));
					}
				} catch (cause) {
					setKeyMessage("Ошибка: " + String(cause));
				}
			}, [ctx]);

			react.useEffect(() => { loadKey(); }, [loadKey]);

			const saveKey = async () => {
				const value = keyDraft.trim();
				if (value.length === 0) return;
				setKeyBusy(true);
				setKeyMessage("");
				try {
					const response = await ctx.remote.credentials.set(ENV, value);
					if (response && response.ok === true) {
						setKeyDraft("");
						setKeyMessage("Ключ сохранён: " + ENV);
						await loadKey();
					} else {
						setKeyMessage("Ошибка: " + (response && response.error ? response.error.message : "не удалось сохранить"));
					}
				} catch (cause) {
					setKeyMessage("Ошибка: " + String(cause));
				} finally {
					setKeyBusy(false);
				}
			};

			const removeKey = async () => {
				setKeyBusy(true);
				setKeyMessage("");
				try {
					const response = await ctx.remote.credentials.unset(ENV);
					if (response && response.ok === true) {
						setKeyMessage("Ключ удалён: " + ENV);
						await loadKey();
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
					const response = await ctx.remote.settings.mutate(SETTINGS_NS, ops, view.revision);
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

			const saveShortcodes = async () => {
				if (view === null) return;
				const providers = view.value && view.value.providers ? view.value.providers : {};
				const ops = [];
				for (const section of BUILTIN) {
					const live = providers[section.route] || {};
					const baseLabel = baseLabelOf(live.displayName, section.label);
					const code = typeof codes[section.route] === "string" ? codes[section.route] : "";
					ops.push({ op: "set", path: ["providers", section.route, "displayName"], value: displayNameFor(baseLabel, code) });
				}
				await applyOps(ops, "Шорткоды сохранены");
			};

			const addCustom = async () => {
				if (view === null) return;
				const name = draft.name.trim();
				const code = draft.code.trim();
				const model = draft.model.trim();
				if (name.length === 0 || model.length === 0) {
					setFailure("Укажите название раздела и модель");
					return;
				}
				const providers = view.value && view.value.providers ? view.value.providers : {};
				const route = routeIdFor(code, name, Object.keys(providers));
				const entry = { id: model, name: model, input: draft.image ? ["text", "image"] : ["text"] };
				const context = parseInt(draft.context, 10);
				const maxTokens = parseInt(draft.max, 10);
				if (Number.isFinite(context) && context > 0) entry.contextWindow = context;
				if (Number.isFinite(maxTokens) && maxTokens > 0) entry.maxTokens = maxTokens;
				const profile = {
					displayName: displayNameFor(name, code),
					api: "openai-completions",
					baseURL: BASE_URL,
					apiKeyEnv: ENV,
					models: [entry]
				};
				await applyOps([{ op: "set", path: ["providers", route], value: profile }], "Раздел добавлен: " + displayNameFor(name, code));
				setDraft({ name: "", code: "", model: "", context: "", max: "", image: false });
			};

			const removeCustom = async (route) => {
				await applyOps([{ op: "unset", path: ["providers", route] }], "Раздел удалён");
			};

			const children = [
				react.createElement("h2", { style: heading }, HUB),
				react.createElement("p", { style: paragraph },
					"Ключ создаётся в панели " + HUB + " и хранится в хранилище учётных данных профиля как " + ENV + " — в файлах плагина ключа нет."
				),
				react.createElement("h3", { style: subheading }, "API-ключ " + HUB),
				react.createElement("div", { style: row },
					react.createElement("span", { style: chip }, ENV),
					react.createElement("input", {
						style: input,
						type: "password",
						autoComplete: "new-password",
						placeholder: keyInfo.configured ? (keyInfo.masked || "ключ сохранён") : "API-ключ",
						value: keyDraft,
						onChange: (event) => setKeyDraft(event.target.value),
						onKeyDown: (event) => { if (event.key === "Enter") saveKey(); },
					}),
					react.createElement("button", { style: button, disabled: keyBusy || keyDraft.trim().length === 0, onClick: saveKey }, "Сохранить"),
					keyInfo.configured && react.createElement("button", { style: buttonDanger, disabled: keyBusy, onClick: removeKey }, "Удалить"),
					react.createElement("span", { style: chip }, keyInfo.configured ? "задан" : "не задан"),
					react.createElement(Tooltip, { text: KEY_WARNING }, "?"),
					react.createElement("a", { style: link, href: KEY_URL, target: "_blank", rel: "noopener noreferrer" }, "где взять ключ")
				),
				keyMessage.length > 0 && react.createElement("p", { style: keyMessage.indexOf("Ошибка") === 0 ? error : ok }, keyMessage),
				react.createElement("div", { style: divider }),
				react.createElement("div", { style: linkRow },
					react.createElement("a", { style: link, href: REFERRAL_URL, target: "_blank", rel: "noopener noreferrer" }, "Открыть панель " + HUB),
					react.createElement(Tooltip, { text: "Реферальная ссылка автора: вам цена та же, автор получает бонус от сервиса." }, "?"),
					react.createElement("span", { style: chip }, "ключ: " + ENV)
				),
				react.createElement("p", { style: note },
					"Это реферальная ссылка автора плагина: вам цена та же, автор получает бонус от сервиса. Если ссылка не нужна — ",
					react.createElement("a", { style: link, href: DOCS_URL, target: "_blank", rel: "noopener noreferrer" }, "документация " + HUB),
					". Страница ключа: ",
					react.createElement("a", { style: link, href: KEY_URL, target: "_blank", rel: "noopener noreferrer" }, KEY_URL),
					"."
				),
				react.createElement("div", { style: divider }),
				react.createElement("h3", { style: subheading }, "Шорткоды разделов"),
				react.createElement("p", { style: note },
					"Короткая метка видна в селекторе моделей рядом с названием раздела (" + HUB + " · тексты [text]) и помогает быстро найти раздел поиском. Метки хранятся в настройках llm-pi-ai профиля."
				)
			];

			if (status === "loading") {
				children.push(react.createElement("p", { style: note }, "Загружаю разделы…"));
			} else if (status === "error") {
				children.push(react.createElement("p", { style: error }, failure));
				children.push(react.createElement("button", { style: button, onClick: reload, disabled: busy }, "Повторить"));
			} else {
				const rows = BUILTIN.map((section) => react.createElement("div", { style: row, key: section.route },
					react.createElement("span", { style: label }, section.label),
					react.createElement("input", {
						style: inputCode,
						value: typeof codes[section.route] === "string" ? codes[section.route] : "",
						placeholder: "шорткод",
						maxLength: 16,
						onChange: (event) => {
							const value = event.target.value;
							setCodes((current) => ({ ...current, [section.route]: value }));
						}
					}),
					react.createElement("span", { style: chip }, section.route)
				));
				children.push(...rows);
				children.push(react.createElement("button", { style: button, onClick: saveShortcodes, disabled: busy }, "Сохранить шорткоды"));
				children.push(react.createElement("div", { style: divider }));
				children.push(react.createElement("h3", { style: subheading }, "Свои разделы"));
				children.push(react.createElement("p", { style: note },
					"Создайте раздел под конкретную модель " + HUB + ": он появится отдельной группой в селекторе моделей и будет вызывать выбранную модель через " + BASE_URL + "."
				));
				if (customs.length === 0) {
					children.push(react.createElement("p", { style: note }, "Пока нет своих разделов."));
				}
				for (const item of customs) {
					children.push(react.createElement("div", { style: row, key: item.route },
						react.createElement("span", { style: label }, item.name + (item.code ? " [" + item.code + "]" : "")),
						react.createElement("span", { style: chip }, item.model),
						react.createElement("span", { style: chip }, item.route),
						react.createElement("button", { style: buttonDanger, onClick: () => removeCustom(item.route), disabled: busy }, "Удалить")
					));
				}
				const listId = SLUG + "-known-models";
				children.push(react.createElement("div", { style: row },
					react.createElement("input", {
						style: input,
						placeholder: "Название раздела",
						value: draft.name,
						onChange: (event) => setDraft((current) => ({ ...current, name: event.target.value }))
					}),
					react.createElement("input", {
						style: inputCode,
						placeholder: "шорткод",
						maxLength: 16,
						value: draft.code,
						onChange: (event) => setDraft((current) => ({ ...current, code: event.target.value }))
					}),
					react.createElement("input", {
						style: inputModel,
						placeholder: "модель (например, " + (MODELS[0] ? MODELS[0].id : "model-id") + ")",
						value: draft.model,
						list: listId,
						onChange: (event) => setDraft((current) => ({ ...current, model: event.target.value }))
					}),
					react.createElement("datalist", { id: listId },
						MODELS.map((model) => react.createElement("option", { key: model.id, value: model.id }, model.name))
					),
					react.createElement("input", {
						style: inputCode,
						placeholder: "контекст",
						value: draft.context,
						onChange: (event) => setDraft((current) => ({ ...current, context: event.target.value }))
					}),
					react.createElement("input", {
						style: inputCode,
						placeholder: "макс. ответ",
						value: draft.max,
						onChange: (event) => setDraft((current) => ({ ...current, max: event.target.value }))
					}),
					react.createElement("label", { style: note },
						react.createElement("input", {
							type: "checkbox",
							checked: draft.image,
							onChange: (event) => setDraft((current) => ({ ...current, image: event.target.checked }))
						}),
						" принимает картинки"
					),
					react.createElement("button", { style: button, onClick: addCustom, disabled: busy }, "Добавить раздел")
				));
				if (busy) children.push(react.createElement("p", { style: note }, "Сохраняю…"));
				if (failure) children.push(react.createElement("p", { style: error }, failure));
				if (message) children.push(react.createElement("p", { style: ok }, message));
			}

			return react.createElement("div", { style: wrap }, children);
		}

		/** Plugin name shown in diagnostics. */
		const name = "aitunnel-models";
		/** Settings slot plus the Host remote that reads and writes the provider list. */
		const inject = ["slots", "remote", "remote.settings", "remote.credentials"];

		/**
		 * Register the AITunnel settings section.
		 *
		 * @param {object} ctx client plugin context
		 */
		function apply(ctx) {
			try {
				ctx.slots.inject("settings.section", () => ctx.slots.register({
					name: "settings.section",
					id: "aitunnel",
					order: 45,
					label: () => HUB
				}, () => react.createElement(AitunnelSettings, { ctx: ctx })));
			} catch (cause) {
				// A settings card must never take the client down with it.
				console.error("[aitunnel-models] settings card failed to mount:", cause);
			}
		}

		exports.AitunnelSettings = AitunnelSettings;
		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		return module.exports;
	}
});
