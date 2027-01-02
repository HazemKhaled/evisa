/**
 * Pre-publish content lint.
 *
 * Every rule here exists because the published corpus broke it: pipeline labels
 * that leaked into article bodies ("English version:", "Subtitle:", "Meta
 * description:", "Lokales Hauptkeyword:"), punctuation that survived a
 * find-and-replace (";."), a heading that disagreed with its own body (27 vs 29
 * Schengen countries), em dashes at several times the rate a person writes
 * them, and paragraphs that carry no checkable fact at all.
 *
 * `lintArticle` is pure and never throws. Drafts log what it finds;
 * `publish_blog_post` refuses to publish while any locale has a violation.
 */

export interface ContentLintViolation {
  rule: string;
  message: string;
  excerpt: string;
}

export interface ContentLintInput {
  locale: string;
  title?: string;
  description?: string;
  content: string;
}

/** Em dash budget: roughly one per 300 words, and never fewer than one. */
const WORDS_PER_EM_DASH = 300;

/**
 * Field labels the content pipeline uses internally. None of them belong on a
 * published page; every one of them has been seen on a live article.
 */
const LABELS = [
  "english version",
  "deutsche version",
  "subtitle",
  "byline",
  "meta description",
  "meta-beschreibung",
  "meta descripción",
  "meta descrizione",
  "descrição meta",
  "description méta",
  "мета-описание",
  "الوصف التعريفي",
  "localized primary keyword",
  "lokales hauptkeyword",
  "keyword localizada principal",
  "palavra-chave localizada principal",
  "mot-clé principal localisé",
  "parola chiave localizzata principale",
  "локализованное основное ключевое слово",
  "الكلمة المفتاحية المحلية الأساسية",
  "primary keyword",
  "focus keyword",
  "secondary keyword",
];

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A body line that opens with one of the internal labels. */
const LABEL_LINE = new RegExp(
  `^\\s*(?:#{1,6}\\s*)?(?:\\*\\*)?\\s*(?:${LABELS.map(escapeRegExp).join("|")})\\s*(?:\\*\\*)?\\s*[:：]`,
  "i"
);

/** "## Versión en español: ..." and its siblings, one per locale. */
const VERSION_HEADING =
  /^\s*#{1,6}\s*[^\n]*\b(?:version|versión|versão|versione|نسخة|версия)\b[^\n]*[:：]/i;

const NOT_JUST = /\b(?:not just|isn'?t just|is not just)\b/i;
const THIS_GUIDE = /\bthis guide\b/i;
const BLUF_HEADING =
  /^\s*(?:#{1,6}\s*|\*\*)[^\n]*\b(?:bottom line up front|bluf)\b/i;
const SEMICOLON_DOT = /;\s*\./;
const MARKETING = [
  /\bpicture this\b/i,
  /\bthe mountains are calling\b/i,
  /\bpro tip\b/i,
  /\bcan'?t[- ]miss\b/i,
];
const EMOJI_HEADING =
  /^\s*#{1,6}\s*[^\n]*[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const MONTHS =
  /\b(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b/i;

const excerpt = (value: string, limit = 120): string => {
  const flat = value.replace(/\s+/g, " ").trim();
  return flat.length <= limit ? flat : `${flat.slice(0, limit - 1)}…`;
};

/**
 * A paragraph with no proper noun, number or date asserts nothing a reader can
 * check. Only paragraphs long enough to be prose are judged: headings, list
 * items, quotes and tables are skipped, and a sentence that names something is
 * enough to clear the whole paragraph.
 */
export function isAnchorlessParagraph(paragraph: string): boolean {
  const text = paragraph.trim();
  if (!text) return false;
  if (/^(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|>|\|)/.test(text)) return false;
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 25) return false;
  // Scripts without letter case (Arabic, CJK) cannot show a proper noun this
  // way, so the rule stays silent there rather than flagging every paragraph.
  if (!/\p{Lu}|\p{Ll}/u.test(text)) return false;
  if (/\d/.test(text)) return false;
  if (MONTHS.test(text)) return false;

  const word = /[\p{L}][\p{L}'’-]*/gu;
  let match: RegExpExecArray | null;
  while ((match = word.exec(text))) {
    if (!/^\p{Lu}/u.test(match[0])) continue;
    const before = text.slice(0, match.index).trimEnd();
    const startsSentence =
      before === "" || /[.!?:;"'”’)]$/.test(before) || /\n$/.test(before);
    if (!startsSentence) return false;
  }
  return true;
}

function paragraphsOf(content: string): string[] {
  return content
    .split(/\r?\n\s*\r?\n/)
    .map(part => part.trim())
    .filter(Boolean);
}

export function lintArticle(input: ContentLintInput): ContentLintViolation[] {
  const content = input.content ?? "";
  const violations: ContentLintViolation[] = [];
  const push = (rule: string, message: string, snippet: string): void => {
    violations.push({ rule, message, excerpt: excerpt(snippet) });
  };

  const words = content.split(/\s+/).filter(Boolean).length;
  const dashBudget = Math.max(1, Math.floor(words / WORDS_PER_EM_DASH));
  const dashes = (content.match(/—/g) ?? []).length;
  if (dashes > dashBudget) {
    push(
      "em-dash-cap",
      `${dashes} em dashes in ${words} words; the budget is ${dashBudget} (about one per ${WORDS_PER_EM_DASH} words)`,
      content.slice(0, 160)
    );
  }

  for (const paragraph of paragraphsOf(content)) {
    if (isAnchorlessParagraph(paragraph)) {
      push(
        "anchorless-paragraph",
        "paragraph names no person, place, organisation, number or date",
        paragraph
      );
    }
  }

  for (const line of content.split(/\r?\n/)) {
    if (LABEL_LINE.test(line)) {
      push("label-leak", "internal field label published in the body", line);
    } else if (VERSION_HEADING.test(line)) {
      push(
        "label-leak",
        "per-locale version heading published in the body",
        line
      );
    }
    if (BLUF_HEADING.test(line)) {
      push("bluf-heading", '"Bottom Line Up Front" used as a heading', line);
    }
    if (EMOJI_HEADING.test(line)) {
      push("emoji-heading", "emoji in a heading", line);
    }
    if (SEMICOLON_DOT.test(line)) {
      push("semicolon-dot", '";." left in the text', line);
    }
    if (NOT_JUST.test(line)) {
      push("not-just", '"not just" construction', line);
    }
    if (THIS_GUIDE.test(line)) {
      push("this-guide", '"This guide" filler', line);
    }
    const marketing = MARKETING.find(pattern => pattern.test(line));
    if (marketing) {
      push("marketing-voice", "travel-marketing phrase", line);
    }
  }

  return violations;
}

/** One-line-per-violation text for a tool error response. */
export function formatViolations(
  violations: ContentLintViolation[],
  locale?: string
): string {
  const where = locale ? ` (${locale})` : "";
  const lines = violations.map(
    violation =>
      `- [${violation.rule}]${where} ${violation.message}: "${violation.excerpt}"`
  );
  return `Content lint failed with ${violations.length} violation(s):\n${lines.join("\n")}`;
}

/**
 * Slack around the publish timestamp. Writing `linted_at` also bumps the row's
 * own `updated_at` through the column's `$onUpdate`, and that runs on the
 * database clock a moment after the stamp is taken, so the two never match to
 * the millisecond.
 */
const LINT_BASELINE_TOLERANCE_MS = 2_000;

/** The minimum a locale row needs for the gate to tell edited from untouched. */
export interface LocaleLintState {
  locale: string;
  updatedAt: Date;
  lintedAt: Date | null;
}

/**
 * Split locales into the ones whose text changed since they last passed the
 * lint and the ones that did not. Only the first group can block a publish; the
 * second is reported so the backlog stays visible without becoming a wall.
 */
export function partitionLocalesByChange<T extends LocaleLintState>(
  rows: T[]
): { changed: T[]; unchanged: T[] } {
  const changed: T[] = [];
  const unchanged: T[] = [];
  for (const row of rows) {
    if (
      !row.lintedAt ||
      row.updatedAt.getTime() >
        row.lintedAt.getTime() + LINT_BASELINE_TOLERANCE_MS
    ) {
      changed.push(row);
    } else {
      unchanged.push(row);
    }
  }
  return { changed, unchanged };
}
