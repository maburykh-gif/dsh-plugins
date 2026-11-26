/**
 * @dsh-plugins/provod-models — browser half.
 *
 * Adds one section to Settings → provod.ai: the key page link, the author's
 * referral link with a plain disclosure, a neutral documentation link and a
 * "?" hover hint. Nothing opens by itself, no popups, no timers, no requests —
 * the section is static markup and a normal anchor.
 */
window.__ModuleLoader__.load({
	id: "@dsh-plugins/provod-models",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");

		/** The author's referral link for provod.ai (see README for the disclosure). */
		const REFERRAL_URL = "https://app.provod.ai/register?ref=R9D3QVKD";
		/** Neutral documentation, for users who do not want the referral link. */
		const DOCS_URL = "https://provod.ai/ru/docs";

		const wrap = {
			display: "flex",
			flexDirection: "column",
			gap: "10px",
			padding: "16px",
			maxWidth: "640px",
			lineHeight: "1.5"
		};
		const heading = { fontSize: "15px", fontWeight: 600, margin: 0 };
		const paragraph = { margin: 0, fontSize: "13px", opacity: 0.85 };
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
		const note = { margin: 0, fontSize: "12px", opacity: 0.65 };
		const divider = { height: "1px", background: "currentColor", opacity: 0.15 };

		/**
		 * Settings card for provod.ai.
		 * @returns {import('react').ReactElement} the section body
		 */
		function ProvodSettings() {
			return react.createElement("div", { style: wrap },
				react.createElement("h2", { style: heading }, "provod.ai"),
				react.createElement("p", { style: paragraph },
					"Ключ создаётся в панели provod.ai и хранится в хранилище учётных данных профиля как PROVOD_API_KEY — в файлах плагина ключа нет."
				),
				react.createElement("div", { style: linkRow },
					react.createElement("a", {
						style: link,
						href: REFERRAL_URL,
						target: "_blank",
						rel: "noopener noreferrer"
					}, "Открыть панель provod.ai"),
					react.createElement("span", {
						style: question,
						title: "Если хотите помочь разработчику плагина — зарегистрируйтесь по этой ссылке. Для вас цена не меняется.",
						"aria-label": "Если хотите помочь разработчику плагина"
					}, "?")
				),
				react.createElement("p", { style: note },
					"Это реферальная ссылка автора плагина: вам цена та же, автор получает бонус от сервиса. Если ссылка не нужна — ",
					react.createElement("a", { style: link, href: DOCS_URL, target: "_blank", rel: "noopener noreferrer" }, "документация provod.ai"),
					"."
				),
				react.createElement("div", { style: divider }),
				react.createElement("p", { style: note },
					"Разделы «provod · тексты · provod · архитектор · provod · дизайн · provod · изображения · provod · видео» настраиваются на странице «Модели» и в селекторе. Разделы изображений и видео — каталог: чат DSH умеет только текстовые диалоги, генерация запускается скриптом."
				)
			);
		}

		/** Plugin name shown in diagnostics. */
		const name = "provod";
		/** The settings section lives in the client slot registry. */
		const inject = ["slots"];

		/**
		 * Register the provod.ai settings section.
		 *
		 * The slot type is declared by `@deepseek-ai/dsh-client-ui-settings`; the
		 * registration waits for it through `slots.inject` (same pattern as
		 * dshmarket). Registering eagerly throws when the slot is not there yet,
		 * and a throw during client boot blanks the whole window.
		 *
		 * @param {object} ctx client plugin context
		 */
		function apply(ctx) {
			try {
				ctx.slots.inject("settings.section", () => ctx.slots.register({
					name: "settings.section",
					id: "provod",
					order: 51,
					label: () => "provod.ai"
				}, () => react.createElement(ProvodSettings)));
			} catch (error) {
				// A settings card must never take the client down with it.
				console.error("[provod-models] settings card failed to mount:", error);
			}
		}

		exports.ProvodSettings = ProvodSettings;
		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		return module.exports;
	}
});
