/**
 * dsh-textru-unique — browser half.
 *
 * Карточка «Настройки → text.ru»: поле API-ключа, который сохраняется в
 * защищённое хранилище креденшелов профиля (DSH_HOME/.credentials.yaml),
 * а не в конфиг плагина. Хост читает ключ из того же хранилища по имени
 * TEXT_RU_KEY (или из переменной окружения с этим именем).
 */
window.__ModuleLoader__.load({
	id: "dsh-textru-unique",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");

		const ENV = "TEXT_RU_KEY";
		const KEY_URL = "https://text.ru/api/";

		const wrap = { display: "flex", flexDirection: "column", gap: "12px", padding: "16px", maxWidth: "760px", lineHeight: 1.5 };
		const heading = { fontSize: "15px", fontWeight: 600, margin: 0 };
		const paragraph = { margin: 0, fontSize: "13px", opacity: 0.85 };
		const note = { margin: 0, fontSize: "12px", opacity: 0.65 };
		const row = { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" };
		const label = { fontSize: "12px", opacity: 0.75, minWidth: "120px" };
		const input = { fontSize: "12px", padding: "4px 8px", borderRadius: "6px", border: "1px solid currentColor", background: "transparent", color: "inherit", minWidth: "260px" };
		const chip = { fontSize: "11px", opacity: 0.7, border: "1px solid currentColor", borderRadius: "999px", padding: "1px 8px" };
		const button = { fontSize: "12px", padding: "5px 12px", borderRadius: "6px", border: "1px solid currentColor", background: "transparent", color: "inherit", cursor: "pointer" };
		const buttonDanger = { ...button, opacity: 0.8 };
		const error = { margin: 0, fontSize: "12px", color: "#e5484d" };
		const ok = { margin: 0, fontSize: "12px", color: "#30a46c" };
		const divider = { height: "1px", background: "currentColor", opacity: 0.15 };
		const link = { color: "inherit", textDecoration: "underline", textUnderlineOffset: "2px" };

		const KEY_WARNING = "Ключ сохраняется в защищённом хранилище креденшелов профиля (DSH_HOME/.credentials.yaml), а не в cordis.patch.yml этого плагина, поэтому в контекст модели он не попадает. Но это файл на диске: при полном доступе к файловой системе агент теоретически может его прочитать — не вставляйте ключи в чат. Альтернативы: 1) переменная окружения " + ENV + " перед запуском DSH; 2) вручную в DSH_HOME/.credentials.yaml, раздел refs; 3) имя переменной можно изменить полем apiKeyEnv в конфиге плагина.";

		/** Кастомная подсказка: title в webview не всплывает. */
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

		async function callRemote(rpcCall) {
			return rpcCall;
		}

		function TextruSettings(props) {
			const ctx = props.ctx;
			const [info, setInfo] = react.useState({});
			const [draft, setDraft] = react.useState("");
			const [busy, setBusy] = react.useState(false);
			const [message, setMessage] = react.useState("");
			const [failure, setFailure] = react.useState("");

			const load = react.useCallback(async () => {
				try {
					const response = await ctx.remote.credentials.describe([ENV]);
					if (response && response.ok === true) {
						setInfo((response.value && response.value[ENV]) || {});
						setFailure("");
					} else {
						setFailure(response && response.error ? response.error.message : "не удалось получить статус ключа");
					}
				} catch (cause) {
					setFailure(String(cause));
				}
			}, [ctx]);

			react.useEffect(() => { load(); }, [load]);

			const save = async () => {
				const value = draft.trim();
				if (value.length === 0) return;
				setBusy(true);
				setMessage("");
				setFailure("");
				try {
					const response = await ctx.remote.credentials.set(ENV, value);
					if (response && response.ok === true) {
						setDraft("");
						setMessage("Ключ сохранён: " + ENV);
						await load();
					} else {
						setFailure(response && response.error ? response.error.message : "не удалось сохранить");
					}
				} catch (cause) {
					setFailure(String(cause));
				} finally {
					setBusy(false);
				}
			};

			const remove = async () => {
				setBusy(true);
				setMessage("");
				setFailure("");
				try {
					const response = await ctx.remote.credentials.unset(ENV);
					if (response && response.ok === true) {
						setMessage("Ключ удалён: " + ENV);
						await load();
					} else {
						setFailure(response && response.error ? response.error.message : "не удалось удалить");
					}
				} catch (cause) {
					setFailure(String(cause));
				} finally {
					setBusy(false);
				}
			};

			const configured = info.configured === true;
			return react.createElement("div", { style: wrap },
				react.createElement("h2", { style: heading }, "text.ru: проверка уникальности"),
				react.createElement("p", { style: paragraph },
					"Ключ text.ru нужен для инструментов textru_unique и textru_balance. Он хранится в хранилище креденшелов профиля, а не в конфиге плагина."
				),
				react.createElement("h3", { style: heading, fontSize: "13px" }, "API-ключ"),
				react.createElement("div", { style: row },
					react.createElement("span", { style: label }, "Ключ text.ru"),
					react.createElement("span", { style: chip }, ENV),
					react.createElement("input", {
						style: input,
						type: "password",
						autoComplete: "new-password",
						placeholder: configured ? (info.masked || "ключ сохранён") : "API-ключ text.ru",
						value: draft,
						onChange: (event) => setDraft(event.target.value),
						onKeyDown: (event) => { if (event.key === "Enter") save(); },
					}),
					react.createElement("button", { style: button, disabled: busy || draft.trim().length === 0, onClick: save }, "Сохранить"),
					configured && react.createElement("button", { style: buttonDanger, disabled: busy, onClick: remove }, "Удалить"),
					react.createElement("span", { style: chip }, configured ? "задан" : "не задан"),
					react.createElement(Tooltip, { text: KEY_WARNING }, "?"),
					react.createElement("a", { style: link, href: KEY_URL, target: "_blank", rel: "noopener noreferrer" }, "где взять ключ")
				),
				message.length > 0 && react.createElement("p", { style: ok }, message),
				failure.length > 0 && react.createElement("p", { style: error }, failure),
				react.createElement("div", { style: divider }),
				react.createElement("p", { style: note },
					"Альтернатива: переменная окружения " + ENV + " перед запуском DSH, либо вручную в DSH_HOME/.credentials.yaml (раздел refs). По умолчанию хост читает имя " + ENV + "; изменить имя можно полем apiKeyEnv в конфиге плагина."
				)
			);
		}

		const name = "textru-unique";
		const inject = ["slots", "remote", "remote.credentials"];

		function apply(ctx) {
			try {
				ctx.slots.inject("settings.section", () => ctx.slots.register({
					name: "settings.section",
					id: "textru-unique",
					order: 47,
					label: () => "text.ru",
					inject: () => ({ ctx })
				}, TextruSettings));
			} catch (cause) {
				console.error("[textru-unique] не удалось смонтировать карточку:", cause);
			}
		}

		exports.TextruSettings = TextruSettings;
		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		return module.exports;
	}
});
