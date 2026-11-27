// src/brain-core.ts
/**
* Defaults are deliberately layout-agnostic: they cover the English PARA
* layout, the original Chinese one, and common translated folder names
* (Russian "Проекты"/"Заметки", etc.). Override with config when the vault
* uses something else.
*/
const DEFAULT_DISTILLED_PREFIXES = [
	"02-Projects",
	"03-Areas",
	"05-Resources",
	"06-Brain",
	"Projects",
	"Areas",
	"Resources",
	"Brain",
	"Проекты",
	"Заметки",
	"Ресурсы",
	"Области"
];
/** Marker prefix for soft (trigram) tokens. */
const SOFT_PREFIX = "~";
/** Weight of a soft token hit relative to a whole-word hit. */
const SOFT_WEIGHT = .25;
/** Title/path bonus per matching query token. */
const TITLE_BONUS = 1.5;
/** Cap for the accumulated title bonus. */
const TITLE_BONUS_CAP = 4.5;
/** Weight of the query-coverage bonus. */
const COVERAGE_BONUS = 2.5;
/** Function words that must not become query tokens. */
const STOPWORDS = /* @__PURE__ */ new Set([
	"the",
	"and",
	"for",
	"with",
	"that",
	"this",
	"you",
	"are",
	"was",
	"were",
	"have",
	"has",
	"had",
	"not",
	"but",
	"from",
	"into",
	"about",
	"what",
	"when",
	"where",
	"why",
	"how",
	"can",
	"could",
	"should",
	"would",
	"will",
	"just",
	"than",
	"then",
	"there",
	"their",
	"they",
	"its",
	"it",
	"is",
	"of",
	"to",
	"in",
	"on",
	"at",
	"by",
	"as",
	"or",
	"if",
	"do",
	"does",
	"did",
	"be",
	"been",
	"we",
	"our",
	"your",
	"my",
	"me",
	"us",
	"all",
	"any",
	"some",
	"more",
	"most",
	"also",
	"very",
	"so",
	"и",
	"в",
	"во",
	"не",
	"что",
	"он",
	"на",
	"я",
	"с",
	"со",
	"как",
	"а",
	"то",
	"все",
	"она",
	"так",
	"его",
	"но",
	"да",
	"ты",
	"к",
	"у",
	"же",
	"вы",
	"за",
	"бы",
	"по",
	"только",
	"ее",
	"мне",
	"было",
	"вот",
	"от",
	"меня",
	"еще",
	"нет",
	"о",
	"из",
	"ему",
	"теперь",
	"когда",
	"даже",
	"ну",
	"вдруг",
	"ли",
	"если",
	"уже",
	"или",
	"ни",
	"быть",
	"был",
	"него",
	"до",
	"вас",
	"нибудь",
	"опять",
	"уж",
	"вам",
	"ведь",
	"там",
	"потом",
	"себя",
	"ничего",
	"ей",
	"может",
	"они",
	"тут",
	"где",
	"есть",
	"надо",
	"ней",
	"для",
	"мы",
	"тебя",
	"их",
	"чем",
	"была",
	"сам",
	"чтоб",
	"без",
	"будто",
	"чего",
	"раз",
	"тоже",
	"себе",
	"под",
	"будет",
	"ж",
	"тогда",
	"кто",
	"этот",
	"того",
	"потому",
	"этого",
	"какой",
	"совсем",
	"ним",
	"здесь",
	"этом",
	"один",
	"почти",
	"мой",
	"тем",
	"чтобы",
	"нее",
	"сейчас",
	"были",
	"куда",
	"зачем",
	"всех",
	"никогда",
	"можно",
	"при",
	"наконец",
	"два",
	"об",
	"другой",
	"хоть",
	"после",
	"над",
	"больше",
	"тот",
	"через",
	"эти",
	"нас",
	"про",
	"всего",
	"них",
	"какая",
	"много",
	"разве",
	"три",
	"эту",
	"моя",
	"впрочем",
	"хорошо",
	"свою",
	"этой",
	"перед",
	"иногда",
	"лучше",
	"чуть",
	"том",
	"нельзя",
	"такой",
	"им",
	"более",
	"всегда",
	"конечно",
	"всю",
	"между",
	"это",
	"эта",
	"этих",
	"та",
	"также",
	"пока",
	"этим",
	"который",
	"которая",
	"которые",
	"которого",
	"которой",
	"которых",
	"котором",
	"чём",
	"кому",
	"кем",
	"таки",
	"як",
	"та",
	"це",
	"до",
	"але",
	"якщо",
	"то",
	"чи",
	"бути"
]);
/** Suffixes stripped by the light stemmer, longest first. */
const CYRILLIC_SUFFIXES = [
	"иями",
	"ями",
	"ами",
	"ыми",
	"ими",
	"ов",
	"ев",
	"ий",
	"ый",
	"ая",
	"ое",
	"ые",
	"ую",
	"юю",
	"ах",
	"ях",
	"ам",
	"ям",
	"ой",
	"ей",
	"ии",
	"ия",
	"ию",
	"ем",
	"ом",
	"ешь",
	"ете",
	"ут",
	"ют",
	"ат",
	"ят",
	"ить",
	"ать",
	"ять",
	"ется",
	"ются",
	"ла",
	"ло",
	"ли",
	"ю",
	"я",
	"ы",
	"и",
	"а",
	"о",
	"е",
	"у",
	"ь"
];
const LATIN_SUFFIXES = [
	"ingly",
	"edly",
	"ing",
	"ers",
	"ies",
	"ied",
	"ed",
	"es",
	"er",
	"ly",
	"s"
];
/**
* Light suffix stemmer. It is intentionally crude: it only needs to make
* "контекста" / "контексте" / "контекстов" collapse to one token, and to keep
* "context"/"contexts" together. Aggressive enough to help recall, conservative
* enough (min stem length) not to merge unrelated words.
*
* @param word - Lower-cased word.
* @returns Stem (may equal the input).
*/
function stemWord(word) {
	const value = word.toLowerCase();
	if (!/^[\p{L}]+$/u.test(value)) return value;
	const isCyrillic = /^[\u0400-\u04ff]+$/u.test(value);
	const suffixes = isCyrillic ? CYRILLIC_SUFFIXES : LATIN_SUFFIXES;
	const minStem = isCyrillic ? 4 : 4;
	if (value.length <= minStem) return value;
	for (const suffix of suffixes) {
		if (!value.endsWith(suffix)) continue;
		const stem = value.slice(0, value.length - suffix.length);
		if (stem.length >= minStem) return stem;
	}
	return value;
}
/**
* Tokenizer: Unicode words (lower-cased, stopword-filtered, stemmed) plus, for
* long ASCII words, overlapping trigrams marked with {@link SOFT_PREFIX}.
*
* The original implementation tokenized only `[a-z0-9]` and CJK, so a Russian
* query produced an empty token set and retrieval silently returned nothing.
* This one indexes any letter script, which is what makes a multilingual vault
* searchable at all.
*
* @param text - Any text (query, note body, file name).
* @returns Token set; soft tokens start with `~`.
*/
function tokenize(text) {
	const out = /* @__PURE__ */ new Set();
	const lower = String(text ?? "").toLowerCase();
	const wordRe = /[\p{L}\p{N}]+/gu;
	let match;
	while ((match = wordRe.exec(lower)) !== null) {
		const word = match[0];
		if (/^[\u3400-\u9fff]+$/u.test(word)) {
			if (word.length === 1) out.add(word);
			else for (let i = 0; i + 1 < word.length; i++) out.add(word.slice(i, i + 2));
			continue;
		}
		if (/^\d+$/.test(word)) {
			if (word.length >= 2) out.add(word);
			continue;
		}
		if (word.length < 2) continue;
		if (STOPWORDS.has(word)) continue;
		out.add(stemWord(word));
		if (/^[a-z]{6,}$/.test(word)) for (let i = 0; i + 3 <= word.length; i++) out.add("~" + word.slice(i, i + 3));
	}
	return out;
}
/** Is the token a soft (trigram) one? */
function isSoftToken(token) {
	return token.startsWith("~");
}
/** How many hard (whole-word) tokens the set contains. */
function hardTokenCount(tokens) {
	let count = 0;
	for (const token of tokens) if (!isSoftToken(token)) count++;
	return count;
}
/** Is the note in the distilled tier? */
function noteTier(path, distilledPrefixes = DEFAULT_DISTILLED_PREFIXES) {
	return distilledPrefixes.some((prefix) => prefix.length > 0 && path.includes(prefix)) ? "distilled" : "stream";
}
/** Take the last path segment as the title (strip `.md`). */
function noteTitle(path) {
	return (path.split("/").pop() ?? path).replace(/\.md$/i, "");
}
/**
* Score one note.
*
* `score = sum(tierWeight x idf x tokenWeight) + titleBonus + coverageBonus`
*
* The coverage bonus rewards notes that cover *most* of the query instead of
* notes that repeat one frequent word — this is the cheap part of what a
* cross-encoder reranker does, and it is what makes top-3 selection sane.
*
* @param note - Candidate note.
* @param queryTokens - Query token set.
* @param df - Token -> document frequency.
* @param options - Tier prefixes and IDF denominator.
* @returns Score, matched tokens, and coverage ratio.
*/
function scoreNote(note, queryTokens, df, options = {}) {
	const empty = {
		score: 0,
		matched: [],
		coverage: 0
	};
	if (queryTokens.size === 0) return empty;
	const distilled = options.distilledPrefixes ?? DEFAULT_DISTILLED_PREFIXES;
	const tierWeight = noteTier(note.path, distilled) === "distilled" ? 2 : 1;
	const maxMatched = options.maxMatched ?? 6;
	const total = options.totalDocuments ?? 1;
	const hardTotal = hardTokenCount(queryTokens);
	let score = 0;
	let hardMatched = 0;
	const matched = [];
	for (const token of queryTokens) {
		if (!note.tokens.has(token)) continue;
		const tokenDf = df.get(token) ?? 0;
		const idf = Math.log((total + 1) / (tokenDf + .5));
		const weight = isSoftToken(token) ? SOFT_WEIGHT : 1;
		score += tierWeight * Math.max(idf, .05) * weight;
		if (!isSoftToken(token)) hardMatched++;
		if (matched.length < maxMatched && !isSoftToken(token)) matched.push(token);
	}
	if (score <= 0) return empty;
	const coverage = hardTotal === 0 ? 0 : Math.min(1, hardMatched / hardTotal);
	score += COVERAGE_BONUS * coverage * coverage;
	const loweredTitle = note.path.toLowerCase();
	let titleBonus = 0;
	for (const token of queryTokens) {
		if (isSoftToken(token) || token.length < 3) continue;
		if (loweredTitle.includes(token)) titleBonus += TITLE_BONUS;
	}
	score += Math.min(titleBonus, TITLE_BONUS_CAP);
	return {
		score: Math.round(score * 1e3) / 1e3,
		matched,
		coverage
	};
}
/** Document frequencies for the whole collection. */
function documentFrequencies(notes) {
	const df = /* @__PURE__ */ new Map();
	for (const note of notes) for (const token of note.tokens) df.set(token, (df.get(token) ?? 0) + 1);
	return df;
}
/**
* Stage 1: score every note, drop everything below the threshold, sort.
*
* @param notes - Indexed notes.
* @param queryTokens - Query tokens.
* @param limit - Max hits returned.
* @param minScore - Below this the note is not a hit.
* @param options - Tier prefixes.
* @returns Hits sorted by lexical score.
*/
function searchBrain(notes, queryTokens, limit, minScore, options = {}) {
	if (limit <= 0 || queryTokens.size === 0) return [];
	const df = documentFrequencies(notes);
	const scoring = {
		...options,
		totalDocuments: notes.length
	};
	const hits = [];
	for (const note of notes) {
		const { score, matched, coverage } = scoreNote(note, queryTokens, df, scoring);
		if (score <= 0 || score < minScore) continue;
		hits.push({
			path: note.path,
			title: noteTitle(note.path),
			score,
			coverage,
			matched,
			tier: noteTier(note.path, options.distilledPrefixes ?? DEFAULT_DISTILLED_PREFIXES),
			snippet: note.snippet
		});
	}
	hits.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
	return hits.slice(0, limit);
}
/** Pull a `YYYY-MM-DD` out of a path, if present. */
function dateOfPath(path) {
	const match = /(\d{4})-(\d{2})-(\d{2})/.exec(path);
	if (match === null) return void 0;
	const stamp = Date.parse(`${match[1]}-${match[2]}-${match[3]}T00:00:00Z`);
	return Number.isFinite(stamp) ? stamp : void 0;
}
/**
* Stage 2: deterministic reranking of the lexical candidates.
*
* A learned reranker (hindsight-style) is better, but a lexical one is free,
* deterministic and testable. Signals, in order of weight: lexical score,
* query coverage, recency of stream notes, pinned/preference boost, penalty for
* notes that were already injected in this session, penalty for giant notes.
*
* @param hits - Stage-1 hits (any order).
* @param options - Rerank signals.
* @returns New array, best first, with `ranked` filled in.
*/
function rankHits(hits, options = {}) {
	const previous = options.previousPaths ?? /* @__PURE__ */ new Set();
	const pinned = new Set(options.pinned ?? []);
	const now = options.now ?? Date.now();
	const halfLife = options.recencyHalfLifeDays ?? 30;
	const recencyWeight = options.recencyWeight ?? 3;
	const largeChars = options.largeNoteChars ?? 24e3;
	const ranked = hits.map((hit) => {
		let value = hit.score + hit.coverage * COVERAGE_BONUS;
		if (hit.tier === "distilled") value *= 1.15;
		if (pinned.has(hit.path)) value *= 1.6;
		if (previous.has(hit.path)) value *= .35;
		if (hit.tier === "stream" && halfLife > 0) {
			const stamp = dateOfPath(hit.path);
			if (stamp !== void 0) {
				const days = Math.max(0, (now - stamp) / 864e5);
				value += recencyWeight * Math.pow(.5, days / halfLife);
			}
		}
		if (hit.snippet.length >= largeChars) value *= .9;
		return {
			...hit,
			ranked: Math.round(value * 1e3) / 1e3
		};
	});
	ranked.sort((a, b) => (b.ranked ?? 0) - (a.ranked ?? 0) || a.path.localeCompare(b.path));
	return ranked;
}
/**
* Per-turn routing: does this user message deserve a vault lookup at all?
*
* Retrieval on every turn costs latency and invites noise into turns that
* cannot use memory (pure code edits, "continue", "ok"). A question mark or a
* question word always wins over the skip heuristics.
*
* @param text - This turn's user input.
* @returns `undefined` when retrieval should run, otherwise the skip reason.
*/
function routeSkipReason(text) {
	const raw = String(text ?? "").trim();
	if (raw.length === 0) return "no-query";
	const lower = raw.toLowerCase();
	if (/[?？]|\b(как|что|почему|зачем|где|когда|кто|какой|какая|какие|можно|стоит|how|what|why|where|when|which|who|should)\b/u.test(lower)) return void 0;
	if (/^(да|ага|ок|ok|okay|угу|продолжай|продолжаем|давай|поехали|иди|делай|go on|continue|yes|yep|sure|next)\s*[.!…]*$/u.test(lower)) return "short-continuation";
	const fenced = raw.replace(/```[\s\S]*?```/g, " ");
	const words = fenced.match(/[\p{L}]{3,}/gu) ?? [];
	const codeHints = (fenced.match(/^(?:\s*(?:\$|>|npm|pnpm|yarn|git|cd|node|python|pip|dsh|curl)\b)/gmu) ?? []).length;
	if ((raw.match(/```/g) ?? []).length >= 2 && words.length < 12) return "code-only";
	if (codeHints >= 2 && words.length < 8) return "code-only";
	if (words.length < 3) return "no-query";
}
const INSTRUCTION_EN = [
	"(The block above is existing memory from the user's Obsidian vault, retrieved for this turn.)",
	"How to use it: treat useful conclusions, decisions and stated preferences as premises for this turn and combine them with the request;",
	"if memory conflicts with the current facts, the current facts win and you say so; do not quote memory verbatim and do not invent notes that are not listed."
].join("\n");
const INSTRUCTION_RU = [
	"(Блок выше — существующая память из Obsidian-хранилища пользователя, отобранная под этот ход.)",
	"Как использовать: полезные выводы, решения и заявленные предпочтения считай предпосылками этого хода и соединяй с запросом;",
	"если память противоречит текущим фактам — верны текущие факты, и скажи об этом; не пересказывай память дословно и не выдумывай заметки, которых нет в списке."
].join("\n");
/** Collapse whitespace so injected text stays compact. */
function oneLine(text, limit) {
	const flat = text.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim();
	if (flat.length <= limit) return flat;
	return flat.slice(0, Math.max(0, limit - 1)) + "…";
}
/**
* Flatten a note body into a single readable line: drop YAML frontmatter,
* blank lines, list markers and heading hashes.
*
* @param text - Full note text.
* @param limit - Max characters.
* @returns Flattened excerpt.
*/
function excerptBody(text, limit) {
	const body = String(text ?? "").replace(/^---\n[\s\S]*?\n---\n?/, "");
	const lines = [];
	for (const raw of body.replace(/\r\n?/g, "\n").split("\n")) {
		const line = raw.replace(/^#{1,6}\s+/, "").replace(/^[-*+>]\s+/, "").replace(/\s+/g, " ").trim();
		if (line.length === 0) continue;
		lines.push(line);
	}
	return oneLine(lines.join(" / "), limit);
}
/**
* Render the injection block.
*
* Structure: header -> instruction -> hits (path, reason, excerpt). The number
* of hits is not capped separately: `maxChars` decides how many fit, which is
* the only budget that actually matters for context cost.
*
* @param query - This turn's query (truncated to 40 chars for display).
* @param hits - Ranked hits.
* @param options - Rendering options.
* @returns Injection text, or an empty string when nothing fits.
*/
function renderInjectText(query, hits, options) {
	const pinned = new Set(options.pinned ?? []);
	const ordered = [...hits].sort((a, b) => Number(pinned.has(b.path)) - Number(pinned.has(a.path)) || (b.ranked ?? b.score) - (a.ranked ?? a.score));
	if (ordered.length === 0) return "";
	const maxChars = Math.max(120, Math.floor(options.maxChars));
	const parts = ["[Obsidian memory · " + (options.originLabel ?? "auto-retrieved") + "]\nQuery: \"" + oneLine(String(query ?? ""), 40) + "\""];
	if (options.instruct !== false) parts.push(options.instructionLocale === "ru" ? INSTRUCTION_RU : INSTRUCTION_EN);
	parts.push("Hits:");
	let used = parts.join("\n").length;
	let included = 0;
	for (const hit of ordered) {
		const excerptLimit = hit.tier === "distilled" ? options.distilledExcerptChars ?? 420 : options.streamExcerptChars ?? 180;
		const reason = hit.matched.length > 0 ? hit.matched.slice(0, 6).join(", ") : "";
		const line = "- " + hit.path + " [" + hit.tier + "]" + (pinned.has(hit.path) ? " (pinned)" : "") + (reason.length > 0 ? " | matched: " + reason : "") + "\n  excerpt: " + excerptBody(hit.snippet, excerptLimit);
		if (used + line.length > maxChars) {
			if (included > 0) break;
			const room = maxChars - used;
			if (room <= 30) break;
			parts.push(line.slice(0, room - 1) + "…");
			included++;
			break;
		}
		parts.push(line);
		used += line.length + 1;
		included++;
	}
	if (included === 0) return "";
	const rendered = parts.join("\n");
	return rendered.length <= maxChars ? rendered : rendered.slice(0, Math.max(0, maxChars - 1)) + "…";
}
/** Flatten and clip. */
function clip(text, max) {
	const flat = String(text ?? "").replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").trim();
	return flat.length <= max ? flat : flat.slice(0, Math.max(0, max - 1)) + "…";
}
/**
* Extract a JSON object from raw model output (tolerates ```json fences and
* prose around it).
*
* @param raw - Raw model text.
* @returns Parsed object, or undefined.
*/
function extractJsonObject(raw) {
	const text = String(raw ?? "").trim();
	if (text.length === 0) return void 0;
	const candidates = [];
	const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
	if (fenced?.[1] !== void 0) candidates.push(fenced[1].trim());
	candidates.push(text);
	const first = text.indexOf("{");
	const last = text.lastIndexOf("}");
	if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1));
	for (const candidate of candidates) try {
		const parsed = JSON.parse(candidate);
		if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
	} catch (_error) {}
}
/** Coerce any value into a clean string list. */
function stringList(value, limit) {
	if (!Array.isArray(value)) return [];
	const seen = /* @__PURE__ */ new Set();
	const out = [];
	for (const item of value) {
		if (typeof item !== "string") continue;
		const token = item.trim().slice(0, 40);
		if (token.length === 0) continue;
		const key = token.toLowerCase();
		if (STOPWORDS.has(key)) continue;
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(token);
		if (out.length >= limit) break;
	}
	return out;
}
/**
* Normalize a distillation result: clip fields, filter paths by whitelist.
*
* @param raw - Output of {@link extractJsonObject}.
* @param options - Whitelist and length caps.
* @returns Normalized memory; undefined when both title and summary are empty.
*/
function normalizeDistill(raw, options = {}) {
	if (raw === void 0) return void 0;
	const title = clip(typeof raw.title === "string" ? raw.title : "", 60);
	const summary = clip(typeof raw.summary === "string" ? raw.summary : "", options.summaryMaxChars ?? 400);
	if (title.length === 0 && summary.length === 0) return void 0;
	const allowed = options.allowedPaths;
	const related = (Array.isArray(raw.related) ? raw.related.filter((item) => typeof item === "string") : []).map((item) => item.trim().replace(/^\[\[|\]\]$/g, "").trim()).filter((item) => item.length > 0 && (allowed === void 0 || allowed.includes(item))).slice(0, 5);
	return {
		title,
		summary,
		keywords: stringList(raw.keywords, 10),
		related,
		pinned: raw.pinned === true || raw.pinned === "true",
		open: raw.open === true || raw.open === "true" || raw.hasOpenItems === true
	};
}
/**
* Is this turn worth distilling? Prevents greetings and tool echoes from
* becoming notes.
*
* @param userText - This turn's user input.
* @param assistantText - Visible assistant text (injection stripped).
* @param minChars - Below this the turn is treated as content-free.
* @returns True when the turn should be distilled.
*/
function worthDistilling(userText, assistantText, minChars = 24) {
	const user = String(userText ?? "").trim();
	const assistant = String(assistantText ?? "").trim();
	if (user.length === 0) return false;
	if (user.length + assistant.length < minChars) return false;
	if (/^(好|好的|继续|可以|嗯|ok|OK|yes|no|行|да|ага|продолжай)\s*[。.!！?？]*$/.test(user)) return false;
	return true;
}
/**
* Turn key: stable inside one turn so a repeated notification is processed once.
*
* @param turn - Turn number (0 when unknown).
* @param userSeq - Sequence of this turn's last user message (-1 when unknown).
* @param userText - User input (hash fallback).
* @returns Stable key.
*/
function turnKey(turn, userSeq, userText) {
	if (userSeq >= 0) return "seq:" + String(userSeq);
	if (turn > 0) return "turn:" + String(turn);
	let hash = 0;
	for (let i = 0; i < userText.length; i++) hash = Math.imul(hash, 31) + userText.charCodeAt(i) | 0;
	return "hash:" + String(hash >>> 0);
}
/**
* New-turn decision: one retrieval per turn. Queued-up consecutive user
* messages therefore trigger retrieval once.
*
* @param signals - Decision inputs.
* @returns True when this turn needs retrieval.
*/
function isNewUserTurn(signals) {
	if (String(signals.text ?? "").trim().length === 0) return false;
	if (signals.key === signals.lastKey) return false;
	return signals.lastKey === "" || signals.previousIsUserMessage;
}
/**
* Render a distilled summary line. Repeated rendering of the same turn must be
* byte-identical (idempotency), so every volatile field comes from the input.
*
* @param line - Fields.
* @returns One Markdown line.
*/
function renderDistillLine(line) {
	const keywordText = line.keywords.slice(0, 6).join(", ");
	const oneLineSummary = clip(line.summary || line.title, 160);
	return "- " + line.date + (keywordText.length > 0 ? " · " + keywordText : "") + " — " + oneLineSummary + (line.open ? "  [open]" : "");
}
/**
* Append one line under the `## Live distillation` section (created if absent).
* Idempotent: an identical line already present returns the input unchanged.
*
* @param content - Full note text.
* @param line - Rendered line.
* @param heading - Section heading.
* @returns New text and whether it changed.
*/
function appendDistillSection(content, line, heading = "## Live distillation") {
	const target = line.trim();
	const existing = String(content ?? "");
	const lines = existing.split("\n");
	if (lines.some((item) => item.trim() === target)) return {
		content: existing,
		changed: false
	};
	const headingIndex = lines.findIndex((item) => item.trim() === heading);
	if (headingIndex === -1) {
		const relatedIndex = lines.findIndex((item) => item.trim() === "## Related");
		const block = [
			heading,
			"",
			target,
			""
		];
		if (relatedIndex === -1) return {
			content: (existing.endsWith("\n") || existing.length === 0 ? existing : existing + "\n") + "\n" + block.join("\n"),
			changed: true
		};
		return {
			content: [
				...lines.slice(0, relatedIndex),
				...block,
				...lines.slice(relatedIndex)
			].join("\n"),
			changed: true
		};
	}
	let insertAt = headingIndex + 1;
	for (let i = headingIndex + 1; i < lines.length; i++) {
		const item = lines[i] ?? "";
		if (/^#{1,2}\s/.test(item)) break;
		if (item.trim().length > 0) insertAt = i + 1;
	}
	if (insertAt === headingIndex + 1) lines.splice(insertAt, 0, "", target);
	else lines.splice(insertAt, 0, target);
	return {
		content: lines.join("\n"),
		changed: true
	};
}
/**
* Append one turn block to the stream page, rolling a section over to a `(cont.)`
* heading when it exceeds `capBytes`.
*
* @param content - Full note text.
* @param key - Idempotency key for this turn.
* @param block - Rendered block (including its heading line).
* @param options - Heading, size cap, current date.
* @returns New text and whether it changed.
*/
function appendTurnBlock(content, key, block, options) {
	const baseHeading = options.heading ?? "## Live distillation";
	const existing = String(content ?? "");
	if (existing.includes("<!-- turn:" + key + " -->")) return {
		content: existing,
		changed: false
	};
	const cap = Math.max(512, Math.floor(options.capBytes ?? 2e5));
	const body = "<!-- turn:" + key + " -->\n" + block.trim() + "\n";
	const full = existing.endsWith("\n") || existing.length === 0 ? existing : existing + "\n";
	const byteLength = (text) => Buffer.byteLength(text, "utf8");
	const headingOf = (n) => n === 1 ? baseHeading + "（" + options.date + "）" : baseHeading + "（" + options.date + " 续" + String(n - 1) + "）";
	const sectionEndFrom = (start) => {
		const next = full.indexOf("\n" + baseHeading, start);
		return next === -1 ? full.length : next + 1;
	};
	let n = 1;
	for (;;) {
		const headingLine = headingOf(n);
		const headingPos = full.indexOf(headingLine);
		if (headingPos === -1) return {
			content: full + "\n" + headingLine + "\n\n" + body,
			changed: true
		};
		const sectionEnd = sectionEndFrom(headingPos);
		if (byteLength(full.slice(headingPos, sectionEnd)) + byteLength(body) <= cap) {
			const head = full.slice(0, sectionEnd);
			const tail = full.slice(sectionEnd);
			return {
				content: (head.endsWith("\n") ? head + body : head + "\n" + body) + (tail.length > 0 ? "\n" + tail.replace(/^\n+/, "") : ""),
				changed: true
			};
		}
		n++;
		if (n > 64) return {
			content: full + "\n" + baseHeading + "\n\n" + body,
			changed: true
		};
	}
}
/** Join every text block of one message. */
function messageText(message) {
	const parts = [];
	for (const block of message.content) if (block.type === "text" && typeof block.text === "string" && block.text.length > 0) parts.push(block.text);
	return parts.join("\n").trim();
}
/** Is this message our own injected memory block? */
function isInjectedBrainMessage(message) {
	return message.source?.kind === "obsidian-brain";
}
/** Is this a DSH system notice (file change, scheduled task, goal rerun)? */
function isSystemNoticeMessage(message) {
	const kind = message.source?.kind ?? "";
	if (kind === "" || kind === "user") return false;
	return kind !== "obsidian-brain";
}
/**
* Extract the user input of one turn for retrieval.
*
* @param messages - This turn's user messages (surface order).
* @returns Joined input, last 2000 chars only.
*/
function collectTurnUserText(messages) {
	const parts = [];
	for (const message of messages) {
		if (isSystemNoticeMessage(message)) continue;
		if (isInjectedBrainMessage(message)) continue;
		const text = messageText(message);
		if (text.length > 0) parts.push(text);
	}
	const joined = parts.join("\n").trim();
	return joined.length > 2e3 ? joined.slice(joined.length - 2e3) : joined;
}
/**
* Extract the assistant's visible conclusion for distillation.
*
* @param messages - Assistant messages of this turn.
* @param maxChars - Keep this many trailing characters.
* @returns Joined text.
*/
function collectAssistantText(messages, maxChars = 4e3) {
	const parts = [];
	for (const message of messages) {
		if (message.role !== "assistant") continue;
		const text = messageText(message);
		if (text.length > 0) parts.push(text);
	}
	const joined = parts.join("\n\n").trim();
	return joined.length > maxChars ? joined.slice(joined.length - maxChars) : joined;
}
/** Pick the pinned (preference) candidates: highest-ranked distilled hits. */
function pickPinned(hits, budget) {
	return hits.filter((hit) => hit.tier === "distilled").slice(0, Math.max(0, Math.floor(budget))).map((hit) => hit.path);
}
/**
* Extract the "long-term constraints" part of a page (never inject a whole
* preferences page).
*
* @param content - Full page text.
* @param maxChars - Character cap.
* @returns Injectable excerpt; empty when there is nothing.
*/
function extractPinnedExcerpt(content, maxChars = 400) {
	const text = String(content ?? "").replace(/\r\n?/g, "\n");
	if (text.trim().length === 0) return "";
	const flat = text.replace(/^---\n[\s\S]*?\n---\n?/, "").trim().split("\n").filter((line) => line.trim().length > 0).join("\n");
	return flat.length <= maxChars ? flat : flat.slice(0, Math.max(0, maxChars - 1)) + "…";
}
export { DEFAULT_DISTILLED_PREFIXES, SOFT_PREFIX, appendDistillSection, appendTurnBlock, collectAssistantText, collectTurnUserText, documentFrequencies, excerptBody, extractJsonObject, extractPinnedExcerpt, hardTokenCount, isInjectedBrainMessage, isNewUserTurn, isSoftToken, isSystemNoticeMessage, messageText, normalizeDistill, noteTier, noteTitle, pickPinned, rankHits, renderDistillLine, renderInjectText, routeSkipReason, scoreNote, searchBrain, stemWord, tokenize, turnKey, worthDistilling };
