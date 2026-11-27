import { n as PLUGIN_PACKAGE_NAME, r as PLUGIN_ROW_CONFIG_KEY, t as OBSIDIAN_MEMORY_NAMESPACE } from "./shared-DB-g9l0z.js";
import { SettingsForm, SettingsFormModel, Switch } from "@deepseek-ai/dsh-client-ui-primitives";
import { jsx, jsxs } from "react/jsx-runtime";
// src/client/plugin-detail-controller.ts
/** A string field: trimmed value, empty means "reset to default". */
function textFieldSpec(field) {
	return {
		field,
		format: (value) => typeof value === "string" ? value : "",
		parse: (text) => {
			const trimmed = text.trim();
			if (trimmed === "") return { kind: "clear" };
			return {
				kind: "set",
				value: trimmed
			};
		}
	};
}
/** A positive integer field (`indexRefreshMs`, `brainRetrievalTopK`, ...). */
function numberFieldSpec(field, min) {
	return {
		field,
		format: (value) => typeof value === "number" ? String(value) : "",
		parse: (text) => {
			const trimmed = text.trim();
			if (trimmed === "") return { kind: "clear" };
			const n = Number(trimmed);
			if (!Number.isFinite(n) || n < min || !Number.isInteger(n)) return void 0;
			return {
				kind: "set",
				value: n
			};
		}
	};
}
/**
* A boolean field rendered as a Switch: `format` maps the boolean to
* 'true'/'false' text (the page compares `text === 'true'`), `parse` maps it
* back. Empty text resets to the default.
*/
function boolFieldSpec(field) {
	return {
		field,
		format: (value) => typeof value === "boolean" ? String(value) : "",
		parse: (text) => {
			const trimmed = text.trim().toLowerCase();
			if (trimmed === "true") return {
				kind: "set",
				value: true
			};
			if (trimmed === "false") return {
				kind: "set",
				value: false
			};
			if (trimmed === "") return { kind: "clear" };
		}
	};
}
/** Adapter from the namespace `ConfigForm` to the staged form scope. */
function asFormScope(scope) {
	return {
		getSnapshot: () => {
			const s = scope.getSnapshot();
			return {
				status: s.status,
				value: s.value,
				base: s.base,
				user: s.user,
				writable: s.writable,
				revision: s.revision
			};
		},
		subscribe: (listener) => scope.subscribe(listener),
		mutate: (ops, expectedRevision) => scope.mutate(ops, expectedRevision)
	};
}
/** Detail-page form controller. */
var ObsidianMemoryPageController = class {
	form;
	store;
	/** @param scope - Shared config form of the settings namespace. */
	constructor(scope) {
		this.form = new SettingsFormModel(asFormScope(scope), [
			textFieldSpec("vaultPath"),
			boolFieldSpec("searchEnabled"),
			numberFieldSpec("indexRefreshMs", 5e3),
			boolFieldSpec("brainRetrieval"),
			numberFieldSpec("brainRetrievalTopK", 1),
			numberFieldSpec("brainRetrievalMaxChars", 400),
			textFieldSpec("brainRerankMode"),
			textFieldSpec("brainDistilledPrefixes")
		]);
		this.store = this.form.bind(() => this.projection());
	}
	projection() {
		return {
			...this.form.shell(),
			vaultPath: this.form.field("vaultPath"),
			searchEnabled: this.form.field("searchEnabled"),
			indexRefreshMs: this.form.field("indexRefreshMs"),
			brainRetrieval: this.form.field("brainRetrieval"),
			brainRetrievalTopK: this.form.field("brainRetrievalTopK"),
			brainRetrievalMaxChars: this.form.field("brainRetrievalMaxChars"),
			brainRerankMode: this.form.field("brainRerankMode"),
			brainDistilledPrefixes: this.form.field("brainDistilledPrefixes")
		};
	}
	/** Build the face injected into the detail page slot. */
	inject() {
		return {
			hooks: { obsidianMemoryPage: this.store },
			...this.form.actions()
		};
	}
	/** Release form subscriptions. */
	dispose() {
		this.form.dispose();
	}
};
// src/client/plugin-detail-page.tsx
const styles = {
	page: {
		display: "flex",
		flexDirection: "column",
		gap: "8px",
		paddingBottom: "16px"
	},
	field: {
		display: "flex",
		flexDirection: "column",
		gap: "8px",
		padding: "16px 0",
		borderBottom: "1px solid var(--dsw-alias-border-l2)"
	},
	fieldText: {
		display: "flex",
		flexDirection: "column",
		gap: "4px"
	},
	title: {
		fontSize: "14px",
		fontWeight: 400,
		lineHeight: "22px",
		color: "var(--dsw-alias-label-primary)"
	},
	subHint: {
		fontSize: "12px",
		fontWeight: 400,
		lineHeight: "18px",
		color: "var(--dsw-alias-label-secondary)"
	},
	hint: {
		fontSize: "12px",
		fontWeight: 400,
		lineHeight: "18px",
		color: "var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary))",
		padding: "8px 0 0"
	},
	footer: {
		fontSize: "12px",
		fontWeight: 400,
		lineHeight: "18px",
		color: "var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary))",
		padding: "8px 0 0",
		borderTop: "1px dashed var(--dsw-alias-border-l2)",
		marginTop: "8px"
	},
	input: {
		width: "100%",
		padding: "8px 12px",
		fontSize: "13px",
		fontFamily: "inherit",
		border: "1px solid var(--dsw-alias-border-l2)",
		borderRadius: "6px",
		background: "var(--dsw-alias-bg-l1)",
		color: "var(--dsw-alias-label-primary)",
		outline: "none"
	},
	inputSmall: {
		width: "160px",
		padding: "8px 12px",
		fontSize: "13px",
		fontFamily: "inherit",
		border: "1px solid var(--dsw-alias-border-l2)",
		borderRadius: "6px",
		background: "var(--dsw-alias-bg-l1)",
		color: "var(--dsw-alias-label-primary)",
		outline: "none"
	}
};
/** Locale-derived labels for SettingsForm. */
function formLabels(t) {
	return {
		unavailable: t("form.unavailable"),
		readOnly: t("form.readOnly"),
		saveFailed: t("form.saveFailed"),
		save: t("form.save"),
		saving: t("form.saving")
	};
}
/** Text row: label, hint, input. */
function TextRow(props) {
	return /* @__PURE__ */ jsxs("div", {
		style: styles.field,
		children: [/* @__PURE__ */ jsxs("div", {
			style: styles.fieldText,
			children: [/* @__PURE__ */ jsx("div", {
				style: styles.title,
				children: props.label
			}), props.hint === void 0 ? null : /* @__PURE__ */ jsx("div", {
				style: styles.subHint,
				children: props.hint
			})]
		}), /* @__PURE__ */ jsx("input", {
			type: "text",
			style: props.small === true ? styles.inputSmall : styles.input,
			value: props.value,
			placeholder: props.placeholder,
			disabled: props.disabled,
			onChange: (e) => props.onChange(e.target.value)
		})]
	});
}
/** Switch row: label, hint, switch. */
function SwitchRow(props) {
	return /* @__PURE__ */ jsxs("div", {
		style: styles.field,
		children: [/* @__PURE__ */ jsxs("div", {
			style: styles.fieldText,
			children: [/* @__PURE__ */ jsx("div", {
				style: styles.title,
				children: props.label
			}), props.hint === void 0 ? null : /* @__PURE__ */ jsx("div", {
				style: styles.subHint,
				children: props.hint
			})]
		}), /* @__PURE__ */ jsx(Switch, {
			checked: props.checked,
			disabled: props.disabled,
			label: props.label,
			onChange: (next) => props.onChange(next)
		})]
	});
}
/**
* Render the detail page: a one-line summary (`view: 'summary'`) or the
* settings form (`view: 'page'`).
*
* @param props - View, locale strings, form snapshot and actions.
* @returns Summary text or the settings form.
*/
function ObsidianMemoryDetailPage(props) {
	const { t } = props;
	const state = props.useObsidianMemoryPage((snapshot) => snapshot);
	if (props.view === "summary") return t("description");
	const disabled = !state.writable;
	const boolOf = (text) => text !== "" ? text === "true" : true;
	return /* @__PURE__ */ jsx(SettingsForm, {
		labels: formLabels(t),
		state,
		onSave: props.save,
		onDiscard: props.discard,
		children: /* @__PURE__ */ jsxs("div", {
			style: styles.page,
			children: [
				/* @__PURE__ */ jsx("div", {
					style: styles.hint,
					children: t("page.vaultPath.hint")
				}),
				/* @__PURE__ */ jsx(TextRow, {
					label: t("page.vaultPath.label"),
					value: state.vaultPath.text,
					placeholder: "D:/My Vault",
					disabled,
					onChange: (value) => props.edit("vaultPath", value)
				}),
				/* @__PURE__ */ jsx(SwitchRow, {
					label: t("page.searchEnabled.label"),
					hint: t("page.searchEnabled.hint"),
					checked: boolOf(state.searchEnabled.text),
					disabled,
					onChange: (next) => props.edit("searchEnabled", String(next))
				}),
				/* @__PURE__ */ jsx(TextRow, {
					label: t("page.indexRefreshMs.label"),
					hint: t("page.indexRefreshMs.hint"),
					value: state.indexRefreshMs.text,
					placeholder: "60000",
					small: true,
					disabled,
					onChange: (value) => props.edit("indexRefreshMs", value)
				}),
				/* @__PURE__ */ jsx(SwitchRow, {
					label: t("page.brainRetrieval.label"),
					hint: t("page.brainRetrieval.hint"),
					checked: boolOf(state.brainRetrieval.text),
					disabled,
					onChange: (next) => props.edit("brainRetrieval", String(next))
				}),
				/* @__PURE__ */ jsx(TextRow, {
					label: t("page.topK.label"),
					hint: t("page.topK.hint"),
					value: state.brainRetrievalTopK.text,
					placeholder: "3",
					small: true,
					disabled,
					onChange: (value) => props.edit("brainRetrievalTopK", value)
				}),
				/* @__PURE__ */ jsx(TextRow, {
					label: t("page.maxChars.label"),
					hint: t("page.maxChars.hint"),
					value: state.brainRetrievalMaxChars.text,
					placeholder: "1800",
					small: true,
					disabled,
					onChange: (value) => props.edit("brainRetrievalMaxChars", value)
				}),
				/* @__PURE__ */ jsx(TextRow, {
					label: t("page.rerankMode.label"),
					hint: t("page.rerankMode.hint"),
					value: state.brainRerankMode.text,
					placeholder: "heuristic",
					small: true,
					disabled,
					onChange: (value) => props.edit("brainRerankMode", value)
				}),
				/* @__PURE__ */ jsx(TextRow, {
					label: t("page.distilledPrefixes.label"),
					hint: t("page.distilledPrefixes.hint"),
					value: state.brainDistilledPrefixes.text,
					placeholder: "02-Projects,03-Areas,05-Resources",
					disabled,
					onChange: (value) => props.edit("brainDistilledPrefixes", value)
				}),
				/* @__PURE__ */ jsx("div", {
					style: styles.footer,
					children: t("page.gitHint")
				})
			]
		})
	});
}
// src/locales/index.ts
/** Localization dictionaries (plugin detail page + settings form). */
const zh = {
	"title": "Obsidian 记忆库",
	"description": "每轮自动检索 vault 记忆并注入上下文，同时把会话归档回 vault。",
	"page.vaultPath.label": "Obsidian vault 路径",
	"page.vaultPath.hint": "指向已存在的 Obsidian vault 目录。路径错误时搜索与归档全部失败。",
	"page.searchEnabled.label": "启用按需搜索索引",
	"page.searchEnabled.hint": "开启后注册 obsidian_search / obsidian_brief；关闭后仅保留 read_note 与 sync_session。",
	"page.indexRefreshMs.label": "索引重建间隔（毫秒）",
	"page.indexRefreshMs.hint": "增量重建与外部变更感知间隔，下限 5000ms，默认 60000ms。",
	"page.brainRetrieval.label": "每轮自动注入记忆",
	"page.brainRetrieval.hint": "每个用户轮次开始前检索最相关的 vault 笔记并注入，受条数与字数上限约束。",
	"page.topK.label": "每次注入条数上限",
	"page.topK.hint": "1..8，默认 3。真正能装下几条由字数上限决定。",
	"page.maxChars.label": "注入字数上限",
	"page.maxChars.hint": "400..8000，默认 1800。这是每轮上下文成本的硬上限。",
	"page.rerankMode.label": "重排模式",
	"page.rerankMode.hint": "heuristic（默认，无额外调用）/ llm（用小模型重排，更准但更慢）/ off。",
	"page.distilledPrefixes.label": "沉淀层目录",
	"page.distilledPrefixes.hint": "逗号分隔的目录名，命中这些目录的笔记权重 ×2。按你的 vault 实际目录填写。",
	"page.gitHint": "归档写入需要 vault 在 workspace 之外时授予写入权限；git 自动推送需要 vault 是带 remote 的 git 仓库。",
	"form.unavailable": "该插件当前未加载，暂时无法配置。",
	"form.readOnly": "本部署的设置为只读。",
	"form.saveFailed": "保存未被接受，已保留供你修改。",
	"form.save": "保存",
	"form.saving": "保存中…",
	"form.overridden": "已覆盖",
	"form.reset": "恢复默认",
	"form.invalid": "无效值"
};
const en = {
	"title": "Obsidian memory",
	"description": "Retrieves vault memory per turn and injects the relevant part into context; also archives sessions back into the vault.",
	"page.vaultPath.label": "Obsidian vault path",
	"page.vaultPath.hint": "An existing Obsidian vault directory. A wrong path breaks both search and archiving.",
	"page.searchEnabled.label": "Enable on-demand search index",
	"page.searchEnabled.hint": "Registers obsidian_search / obsidian_brief. When off, only read_note and sync_session remain.",
	"page.indexRefreshMs.label": "Index refresh interval (ms)",
	"page.indexRefreshMs.hint": "Incremental rebuild and external-change detection interval. Minimum 5000ms, default 60000ms.",
	"page.brainRetrieval.label": "Inject memory every turn",
	"page.brainRetrieval.hint": "Before each user turn the most relevant vault notes are retrieved and injected, bounded by the note and character caps.",
	"page.topK.label": "Max notes per injection",
	"page.topK.hint": "1..8, default 3. The character cap decides how many actually fit.",
	"page.maxChars.label": "Injection character cap",
	"page.maxChars.hint": "400..8000, default 1800. This is the hard ceiling of the per-turn context cost.",
	"page.rerankMode.label": "Rerank mode",
	"page.rerankMode.hint": "heuristic (default, no extra call) / llm (small-model rerank: better, slower) / off.",
	"page.distilledPrefixes.label": "Distilled folders",
	"page.distilledPrefixes.hint": "Comma-separated folder names whose notes get x2 weight. Match your vault layout.",
	"page.gitHint": "Archiving needs write permission when the vault is outside the workspace; git auto-push needs a vault that is a git repo with a remote.",
	"form.unavailable": "This plugin is not loaded, so it cannot be configured right now.",
	"form.readOnly": "This deployment stores settings read-only.",
	"form.saveFailed": "The deployment did not accept these values; they were left for you to correct.",
	"form.save": "Save",
	"form.saving": "Saving…",
	"form.overridden": "Overridden",
	"form.reset": "Reset to default",
	"form.invalid": "Invalid value"
};
// src/client/index.ts
const DICT_NS = "settings.dsh-obsidian-memory";
/**
* 占位 ConfigForm：宿主未提供 settings 传输（configForms 服务缺失）时，
* 详情页以只读「不可用」快照呈现，保存控件随之禁用 —— 条目永不因缺失
* 而抛错。所有 getter 为惰性 thunk（与真实 scope 的快照模型一致）。
*/
function unavailableForm() {
	const snapshot = () => ({
		status: "unavailable",
		value: void 0,
		base: void 0,
		user: void 0,
		writable: false,
		revision: 0,
		mode: "host"
	});
	return {
		getSnapshot: snapshot,
		subscribe: (listener) => {
			listener();
			return () => {};
		},
		set: () => Promise.resolve(false),
		unset: () => Promise.resolve(false),
		mutate: () => Promise.resolve(false)
	};
}
const inject = ["slots", "locale"];
function apply(ctx) {
	const slots = ctx.get("slots");
	const locale = ctx.get("locale");
	ctx.effect(() => locale.register(DICT_NS, {
		zh,
		en
	}), "obsidian-memory: dictionaries");
	const configForms = ctx.get("configForms");
	const detailPage = new ObsidianMemoryPageController(configForms ? configForms.get(OBSIDIAN_MEMORY_NAMESPACE) : unavailableForm());
	ctx.effect(() => () => {
		detailPage.dispose();
	}, "obsidian-memory: detail form subscriptions");
	ctx.effect(() => {
		if (configForms === void 0) return () => {};
		const bundleDisposer = slots.inject("plugins.bundle.config", () => slots.register({
			name: "plugins.bundle.config",
			key: PLUGIN_PACKAGE_NAME,
			locale: DICT_NS,
			inject: () => detailPage.inject()
		}, ObsidianMemoryDetailPage));
		const rowDisposer = slots.inject("plugins.row.config", () => slots.register({
			name: "plugins.row.config",
			key: PLUGIN_ROW_CONFIG_KEY,
			locale: DICT_NS,
			inject: () => detailPage.inject()
		}, ObsidianMemoryDetailPage));
		return () => {
			rowDisposer();
			bundleDisposer();
		};
	}, "obsidian-memory: detail page");
}
export { apply, inject };
