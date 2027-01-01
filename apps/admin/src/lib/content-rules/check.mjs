/**
 * Evaluates blog content against the GTV editorial rules (./rules.mjs).
 *
 * Used by two callers, and it is the only implementation of the policy:
 *  - apps/admin/src/lib/mcp/tools.ts, before a blog write, to block a publish
 *    that would put drafting notes, placeholders or untranslated text live;
 *  - scripts/content-audit.mjs, to sweep the published site and produce the
 *    violation inventory the content sweep is driven from.
 *
 * @typedef {import("./rules.mjs").Rule} Rule
 */

import {
  CURRENT_YEAR,
  ENGLISH_SECTION_HEADINGS,
  HEADING_ALLOWLIST,
  NON_LATIN_LOCALES,
  RULES,
  SOURCES_HEADINGS,
} from "./rules.mjs";

const compiled = new Map();

/**
 * @param {string} source
 * @param {boolean} [caseSensitive]
 * @returns {RegExp}
 */
function regex(source, caseSensitive = false) {
  const key = `${caseSensitive ? "c" : "i"}:${source}`;
  const cached = compiled.get(key);
  if (cached) return cached;
  const re = new RegExp(source, caseSensitive ? "gu" : "giu");
  compiled.set(key, re);
  return re;
}

/**
 * Long Latin names that a translated page legitimately carries. Each entry is a
 * place, institution or programme name that reads as English to the run
 * detector but is a name, not a sentence. Grow this from real hits only.
 */
const LATIN_NAME_ALLOWLIST = new Set([
  "grand canyon of the yellowstone",
  "old man of storr",
  "region of crete tourism",
  "life in the uk",
  "plain of six glaciers",
  "art institute of chicago",
  "turkish ministry of culture",
  "at the top sky",
  "electronic system for travel authorization",
  "european travel information and authorisation system",
  "museum of pop culture",
  "america the beautiful pass",
  "customs and border protection",
  "general directorate of residency and foreigners affairs dubai",
  "the leap of faith",
  "customs and port security",
  "the view at the palm",
  "federal authority for identity",
  "national parks and federal recreational lands pass",
]);

/**
 * A Latin run is a name, not English prose, when it is short or every word is
 * capitalised. A run that spans a line break is a heading or a table fragment,
 * and a word with a verb ending makes it a sentence, so neither passes.
 *
 * @param {string} run
 * @returns {boolean}
 */
function looksLikeProperName(run) {
  const text = run.trim();
  if (LATIN_NAME_ALLOWLIST.has(text.toLowerCase())) return true;
  if (/\n/.test(text)) return false;
  const words = text.split(/\s+/);
  if (words.length <= 3) return true;
  if (!words.every(word => /^[A-Z]/.test(word))) return false;
  return !words.some(word => /(?:ing|ed)$/i.test(word));
}

/**
 * @param {string} text
 * @returns {number}
 */
export function countWords(text) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*[-*+]\s+/gm, " ")
    .replace(/[#>*_`~]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
}

/**
 * @param {string} text
 * @param {number} index
 * @param {number} length
 * @returns {string}
 */
function snippet(text, index, length) {
  const start = Math.max(0, index - 60);
  const end = Math.min(text.length, index + length + 60);
  return text.slice(start, end).replace(/\s+/g, " ").trim();
}

/**
 * @param {string} text
 * @param {RegExp} re
 * @param {number} [limit]
 * @returns {{ count: number, examples: string[] }}
 */
function scan(text, re, limit = 2) {
  const examples = [];
  let count = 0;
  re.lastIndex = 0;
  let match;
  while ((match = re.exec(text)) !== null) {
    count += 1;
    if (examples.length < limit)
      examples.push(snippet(text, match.index, match[0].length));
    if (match[0].length === 0) re.lastIndex += 1;
  }
  return { count, examples };
}

/**
 * @param {string} text
 * @returns {string[]}
 */
function headings(text) {
  return [...text.matchAll(/^#{1,6}\s*(.+)$/gm)].map(m =>
    m[1].trim().replace(/:\s*$/, "")
  );
}

/**
 * Matches a sources heading in any locale the site publishes.
 *
 * @returns {RegExp}
 */
function sourcesHeading() {
  const words = SOURCES_HEADINGS.map(word =>
    word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  ).join("|");
  return new RegExp(`^#{1,6}\\s*(${words})\\s*$`, "im");
}

function withoutUrls(text) {
  return text.replace(/https?:\/\/\S+/g, " ");
}

/** @type {Record<string, (input: NormalisedInput, rule: Rule) => {count: number, examples?: string[], detail?: string} | null>} */
const specialChecks = {
  description_is_heading({ title, description }) {
    const trimmed = description.trim();
    if (!trimmed) return null;
    const plain = trimmed.replace(/^#{1,6}\s*/, "").trim();
    const isHeading = /^#{1,6}\s+/.test(trimmed);
    const repeatsTitle =
      title.trim() !== "" &&
      plain
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF\u0400-\u04FF]+/gi, " ") ===
        title
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9\u0600-\u06FF\u0400-\u04FF]+/gi, " ");
    if (!isHeading && !repeatsTitle) return null;
    return {
      count: 1,
      examples: [trimmed.slice(0, 140)],
      detail: isHeading
        ? "description starts with a markdown heading"
        : "description repeats the title",
    };
  },

  english_in_locale(input) {
    const { locale, title, description, content, metaKeywords } = input;
    const findings = [];
    const lines = [...headings(content), title, description, metaKeywords].map(
      l => l.trim().toLowerCase()
    );
    const allowed = new Set(
      (HEADING_ALLOWLIST[locale] ?? []).map(heading => heading.toLowerCase())
    );
    for (const heading of ENGLISH_SECTION_HEADINGS) {
      const lower = heading.toLowerCase();
      if (allowed.has(lower)) continue;
      if (lines.includes(lower)) findings.push(`heading "${heading}"`);
    }
    if (NON_LATIN_LOCALES.includes(locale)) {
      // A Latin run is only English when it reads like English. Italian legal
      // terms and brand names are legitimate inside Arabic or Russian copy, so
      // the run must carry an English function word, or be long enough that no
      // single term explains it.
      const latinRun =
        /(?:[A-Za-z][A-Za-z'’-]{1,}\s+){3,}[A-Za-z][A-Za-z'’-]{1,}/g;
      const englishWord =
        /\b(the|and|of|for|with|your|you|this|that|these|those|from|will|can|cannot|are|is|was|were|not|how|what|which|when|where|it's|we|our)\b/i;
      const text = withoutUrls(
        [content, title, description, metaKeywords].join("\n")
      );
      const found = [...text.matchAll(latinRun)]
        .map(match => match[0].trim())
        .filter(
          run =>
            (englishWord.test(run) || run.split(/\s+/).length >= 9) &&
            !looksLikeProperName(run)
        );
      if (found.length) findings.push(`Latin run "${found[0]}"`);

      // A lowercase Latin word wedged between two Arabic words is a translation
      // artifact. Russian mixes in Latin loanwords (email, OTP) legitimately, so
      // this only applies to Arabic.
      if (locale === "ar") {
        const stray = /[\u0600-\u06FF]\s+[a-z]{3,}\s+[\u0600-\u06FF]/g;
        const strays = [...withoutUrls(content).matchAll(stray)].map(match =>
          match[0].trim()
        );
        if (strays.length) findings.push(`stray foreign word "${strays[0]}"`);
      }
    }
    if (!findings.length) return null;
    return { count: findings.length, examples: findings.slice(0, 3) };
  },

  stale_year({ title, content }) {
    const stale = year => Number(year) < CURRENT_YEAR;
    const inTitle = [...title.matchAll(/\b(20\d{2})\b/g)]
      .map(m => m[1])
      .filter(stale);
    const datedPhrases = [
      ...content.matchAll(/\b(?:in|as of|updated|for|guide)\s+(20\d{2})\b/gi),
      ...content.matchAll(
        /\b(20\d{2})\s+(?:guide|update|edition|prices?|fees?)\b/gi
      ),
    ]
      .map(m => m[1])
      .filter(stale);
    const examples = [
      ...inTitle.map(y => `title: ${y}`),
      ...datedPhrases.map(y => `copy: ${y}`),
    ];
    if (!examples.length) return null;
    return {
      count: examples.length,
      examples: [...new Set(examples)].slice(0, 3),
    };
  },

  sources_missing({ content, title }) {
    const words = countWords(content);
    const aboutRules =
      /visa|passport|entry|residence|permit|etias|ees|eta\b/i.test(title);
    if (!aboutRules || words < 400) return null;
    const hasSources = sourcesHeading().test(content);
    if (hasSources) return null;
    return { count: 1, examples: [`${words} words, no Sources section`] };
  },

  faq_every_article({ content }) {
    if (!/^#{1,6}\s*(faq|frequently asked questions)\s*$/im.test(content))
      return null;
    return { count: 1, examples: ["FAQ block"] };
  },
};

/**
 * @typedef {object} NormalisedInput
 * @property {string} locale
 * @property {string} title
 * @property {string} description
 * @property {string} content
 * @property {string} metaKeywords
 */

/**
 * @param {{ locale?: string, title?: string, description?: string, content?: string, metaKeywords?: string }} input
 * @returns {NormalisedInput}
 */
function normalise(input) {
  return {
    locale: (input.locale ?? "en").toLowerCase(),
    title: input.title ?? "",
    description: input.description ?? "",
    content: input.content ?? "",
    metaKeywords: input.metaKeywords ?? "",
  };
}

/**
 * @typedef {object} Violation
 * @property {string} id
 * @property {"block" | "warn"} severity
 * @property {number} weight
 * @property {string} message
 * @property {number} count
 * @property {number} [rate]
 * @property {string[]} examples
 * @property {string} source
 */

/**
 * @typedef {object} CheckResult
 * @property {boolean} ok
 * @property {number} score
 * @property {number} words
 * @property {Violation[]} violations
 * @property {{ hasFaq: boolean, hasSources: boolean, headings: number }} stats
 */

/**
 * @param {{ locale?: string, title?: string, description?: string, content?: string, metaKeywords?: string }} rawInput
 * @returns {CheckResult}
 */
export function checkContent(rawInput) {
  const input = normalise(rawInput);
  const words = countWords(input.content);
  /** @type {Violation[]} */
  const violations = [];

  for (const rule of RULES) {
    if (rule.locales && !rule.locales.includes(input.locale)) continue;

    if (rule.kind === "special") {
      const check = specialChecks[rule.check];
      if (!check) continue;
      const result = check(input, rule);
      if (!result) continue;
      violations.push({
        id: rule.id,
        severity: rule.severity,
        weight: rule.weight,
        message: rule.message,
        count: result.count,
        examples: result.examples ?? [],
        source: rule.source,
      });
      continue;
    }

    const fields = rule.scope.map(field => input[field]).filter(Boolean);
    const text = fields.join("\n\n");
    if (!text) continue;

    let count = 0;
    const examples = [];
    for (const source of rule.patterns ?? []) {
      const result = scan(text, regex(source, rule.caseSensitive === true));
      count += result.count;
      for (const example of result.examples) {
        if (examples.length < 2) examples.push(example);
      }
    }
    if (count === 0) continue;

    if (rule.kind === "density") {
      const rate = words > 0 ? (count / words) * 1000 : 0;
      // A single stray word in a short article is not a tell: require both the
      // rate and a minimum number of hits before calling it a pattern.
      if (count < (rule.minCount ?? 1)) continue;
      if (rate <= (rule.maxPer1000Words ?? 0)) continue;
      violations.push({
        id: rule.id,
        severity: rule.severity,
        weight: rule.weight,
        message: rule.message,
        count,
        rate: Math.round(rate * 100) / 100,
        examples,
        source: rule.source,
      });
      continue;
    }

    violations.push({
      id: rule.id,
      severity: rule.severity,
      weight: rule.weight,
      message: rule.message,
      count,
      examples,
      source: rule.source,
    });
  }

  const score = violations.reduce((total, violation) => {
    const multiplier =
      violation.severity === "block" ? 1 : Math.min(violation.count, 10);
    return total + violation.weight * multiplier;
  }, 0);

  return {
    ok: violations.every(violation => violation.severity !== "block"),
    score,
    words,
    violations: violations.sort((a, b) => b.weight - a.weight),
    stats: {
      hasFaq: /^#{1,6}\s*(faq|frequently asked questions)\s*$/im.test(
        input.content
      ),
      hasSources: sourcesHeading().test(input.content),
      headings: headings(input.content).length,
    },
  };
}

/**
 * The blocking violations only, for a caller that must refuse the write.
 *
 * @param {{ locale?: string, title?: string, description?: string, content?: string, metaKeywords?: string }} input
 * @returns {Violation[]}
 */
export function blockingViolations(input) {
  return checkContent(input).violations.filter(
    violation => violation.severity === "block"
  );
}
