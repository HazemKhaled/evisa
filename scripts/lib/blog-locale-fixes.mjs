/**
 * Repairs a published blog post in place: strips the drafting scaffolding the
 * Publisher leaves in the body, removes verification notes, promotes the real
 * meta description into the description field and clears leftover foreign text.
 *
 * Pure functions only, so both the fixer and its tests can call them without a
 * network or a database.
 */

/** Notes the publisher leaves when it is not sure of a fact. */
const VERIFY_NOTE =
  /\[\s*(?:to verify|needs? verification|to be verified|تحتاج التحقق|تم التحقق|проверить|требует проверки|zu prüfen|à vérifier|a verificar|por confirmar|a confirmar|da verificare|da confermare)[^\]]*\]/giu;

/** "[checked: 2026-12-29]" and its translations: a check that never happened. */
const OPEN_NOTE =
  /[\[(][^\])]{0,80}\b(unverified|not verified|needs verification|could not be verified|blocked on)\b[^\])]{0,60}[\])]/giu;

const CHECKED_NOTE =
  /\[\s*(?:checked|verified|verificado|geprüft|vérifié|verificato|проверено|تم التحقق)\s*:[^\]]*\]/giu;

/** The author bio sentence itself, wherever the renderer jammed it. */
const BYLINE_TEXT =
  /(?:By\s+)?(?:a\s+)?GTV\s+(?:travel and visa specialist|Visa & Immigration Research Team|Visa-Content Researcher|Content Researcher|Travel Visa Research Desk|Editorial Team)[^\n]{0,180}/gi;

/**
 * The author bio line the publisher writes into the body, italic or plain, in
 * the English it was drafted in.
 */
const BYLINE_LINE =
  /(?:^|\n)[ \t]*(?:\*|_)?[ \t]*(?:by[ \t]+)?(?:a[ \t]+)?GTV[^\n]{0,200}(?:\*|_)?[ \t]*(?=\n|$)/i;

const METADATA_HEADING =
  /^\s*#{1,6}\s*.*(metadata|for packaging|seo brief|content brief).*$/i;

/**
 * A line that is a brief label rather than prose. Deliberately narrow: a bare
 * "Notes:" or "Keywords:" can be real content, "Meta description:" cannot.
 */
const METADATA_LABEL =
  /^\s*(?:[-*+]\s*)?(?:\*\*|__)?\s*(slug|url slug|meta title|seo title|meta description|seo description|primary keyword|secondary keywords?|localized primary keyword|localized secondary keywords?|target keyword|word count|reading time)\s*(?:\*\*|__)?\s*[:(]/i;

/** Words that legitimately stay in Latin script inside Arabic or Russian copy. */
const LATIN_ALLOWLIST = new Set([
  "ETIAS",
  "EES",
  "EU",
  "USA",
  "UK",
  "USD",
  "EUR",
  "GTV",
  "PDF",
  "ID",
  "QR",
  "FAQ",
  "MOFA",
  "MAECI",
  "Questura",
  "permesso",
  "soggiorno",
  "visto",
  "residenza",
  "elettiva",
]);

/** A placeholder token the writer left behind, per language. */
const TBD_REPLACEMENTS = {
  en: "not yet announced",
  de: "noch offen",
  fr: "à confirmer",
  it: "da confermare",
  ru: "не объявлено",
  es: "por confirmar",
  pt: "a confirmar",
  ar: "لم يُعلن بعد",
};

const AR_LEFTOVERS = [
  [/\bplus\b/giu, "بالإضافة إلى"],
  [/적용/g, "تنطبق"],
  [/الـ\s*visa/giu, "التأشيرة"],
  [/(?<![A-Za-z-])\bvisa\b/giu, "تأشيرة"],
];

/** Parentheticals about the tooling rather than the subject. */
const OPERATIONAL_NOTE =
  /\s*\([^)]*(?:blocked by cloudflare|js-rendered|static fetch|official rate unavailable|site was blocked)[^)]*\)/giu;

/** "commonly cited figure; verify." left inside a sentence. */
const CITED_NOTE = /\s*[—–-]?\s*commonly cited figure[;,]?\s*verify\.?/giu;

/** "(verify rate)", "(verify before paying)": a note to the writer, not to the reader. */
const VERIFY_PARENTHETICAL = /\s*\(\s*verify\b[^)]*\)/giu;

/** A flagged row about a source the writer could not read. */
const FLAGGED_SOURCE =
  /\s*⚠️\s*(?:Cloudflare|JS-rendered|site|source)[^|\n]{0,90}/giu;

/**
 * @param {string} content
 * @returns {{ content: string, changes: string[] }}
 */
export function stripDraftScaffolding(content) {
  const changes = [];
  let next = content;

  const lines = next.split("\n");
  const kept = [];
  let removedLabels = 0;
  let inMetadataBlock = false;
  for (const line of lines) {
    if (METADATA_HEADING.test(line)) {
      inMetadataBlock = true;
      removedLabels += 1;
      continue;
    }
    if (METADATA_LABEL.test(line)) {
      removedLabels += 1;
      continue;
    }
    if (inMetadataBlock) {
      // The block ends at the first line that is neither a label nor blank.
      if (line.trim() === "" || /^\s*(?:[-*+]|\*)/.test(line)) {
        if (line.trim() === "") continue;
        if (/^\s*[-*+]\s/.test(line)) {
          removedLabels += 1;
          continue;
        }
      }
      inMetadataBlock = false;
    }
    kept.push(line);
  }
  if (removedLabels > 0) {
    next = kept.join("\n");
    changes.push(`removed ${removedLabels} metadata line(s)`);
  }

  const byline = next.match(BYLINE_LINE);
  if (byline) {
    next = next.replace(BYLINE_LINE, "\n");
    changes.push("removed the duplicate byline");
  }

  const inlineBios = next.match(BYLINE_TEXT)?.length ?? 0;
  if (inlineBios > 0) {
    next = next.replace(BYLINE_TEXT, "");
    changes.push(`removed ${inlineBios} English author bio line(s)`);
  }

  const verifyHits = next.match(VERIFY_NOTE)?.length ?? 0;
  if (verifyHits > 0) {
    next = next.replace(VERIFY_NOTE, "");
    changes.push(`removed ${verifyHits} verification note(s)`);
  }

  const citedHits = next.match(CITED_NOTE)?.length ?? 0;
  if (citedHits > 0) {
    next = next.replace(CITED_NOTE, ".");
    changes.push(`removed ${citedHits} "commonly cited figure" note(s)`);
  }

  const verifyParenHits = next.match(VERIFY_PARENTHETICAL)?.length ?? 0;
  if (verifyParenHits > 0) {
    next = next.replace(VERIFY_PARENTHETICAL, "");
    changes.push(`removed ${verifyParenHits} "(verify …)" note(s)`);
  }

  const flaggedHits = next.match(FLAGGED_SOURCE)?.length ?? 0;
  if (flaggedHits > 0) {
    next = next.replace(FLAGGED_SOURCE, "");
    changes.push(`removed ${flaggedHits} flagged-source note(s)`);
  }

  const operationalHits = next.match(OPERATIONAL_NOTE)?.length ?? 0;
  if (operationalHits > 0) {
    next = next.replace(OPERATIONAL_NOTE, "");
    changes.push(`removed ${operationalHits} note about a blocked source`);
  }

  const openHits = next.match(OPEN_NOTE)?.length ?? 0;
  if (openHits > 0) {
    next = next.replace(OPEN_NOTE, "");
    changes.push(`removed ${openHits} open-verification note(s)`);
  }

  const checkedHits = next.match(CHECKED_NOTE)?.length ?? 0;
  if (checkedHits > 0) {
    next = next.replace(CHECKED_NOTE, "");
    changes.push(`removed ${checkedHits} check-date note(s)`);
  }

  return { content: next, changes };
}

/**
 * Pulls the real meta description out of the metadata block before it is deleted.
 *
 * @param {string} content
 * @returns {string | null}
 */
export function metaDescriptionFromBlock(content) {
  const match = content.match(
    /(?:^|\n)[ \t]*(?:[-*][ \t]*)?(?:\*\*)?[ \t]*meta description[^:\n]*:[ \t]*(?:\*\*)?[ \t]*([^\n]+)/i
  );
  if (!match) return null;
  return match[1].replace(/\*\*/g, "").trim();
}

/**
 * A usable description from the article's own opening: the first paragraph that
 * is prose, cut at a word boundary near 155 characters.
 *
 * @param {string} content
 * @returns {string | null}
 */
export function deriveDescription(content) {
  const paragraphs = content
    .split(/\n{2,}/)
    .map(block => block.replace(/\n/g, " ").trim())
    .filter(
      block =>
        block.length >= 80 && !/^#{1,6}\s/.test(block) && !/^[-*|>]/.test(block)
    );
  const first = paragraphs[0];
  if (!first) return null;
  const plain = first
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= 160) return plain;
  const cut = plain.slice(0, 158);
  const boundary = cut.lastIndexOf(" ");
  return `${cut.slice(0, boundary > 100 ? boundary : 158)}…`;
}

/**
 * @param {string} text
 * @returns {string}
 */
function tidySpacing(text) {
  return text
    .replace(/[ \t]+([.,;:!?])/g, "$1")
    .split("\n")
    .map(line => {
      const indent = line.match(/^\s*/)[0];
      return indent + line.slice(indent.length).replace(/[ \t]{2,}/g, " ");
    })
    .join("\n")
    .replace(/\(\s*\)/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]+\n/g, "\n");
}

/**
 * @param {string} locale
 * @param {string} content
 * @returns {{ content: string, changes: string[] }}
 */
export function fixLocaleText(locale, content, title = "") {
  let next = content;
  const changes = [];

  // Prose replacements must never touch a link destination.
  const urls = [];
  next = next.replace(/https?:\/\/\S+/g, match => {
    urls.push(match);
    return `\u0000URL${urls.length - 1}\u0000`;
  });
  const restoreUrls = value =>
    value.replace(
      /\u0000URL(\d+)\u0000/g,
      (_, index) => urls[Number(index)] ?? ""
    );

  // A heading that repeats the title renders the H1 twice on the page.
  const titleEcho = next.match(/^\s*#\s+([^\n]+)\n/);
  const normaliseHeading = value =>
    value
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()
      .toLowerCase();
  if (
    titleEcho &&
    normaliseHeading(titleEcho[1]) === normaliseHeading(title ?? "")
  ) {
    next = next.slice(titleEcho[0].length);
    changes.push("removed the duplicated title heading");
  }

  const stripped = stripDraftScaffolding(next);
  next = stripped.content;
  changes.push(...stripped.changes);

  if (TBD_REPLACEMENTS[locale] && /\bTBD\b/.test(next)) {
    const hits = next.match(/\bTBD\b/g)?.length ?? 0;
    next = next.replace(/\bTBD\b/g, TBD_REPLACEMENTS[locale]);
    changes.push(`replaced ${hits} "TBD" placeholder(s)`);
  }

  if (locale === "ar") {
    for (const [pattern, replacement] of AR_LEFTOVERS) {
      if (pattern.test(next)) {
        next = next.replace(pattern, replacement);
        changes.push(`replaced leftover foreign text (${pattern.source})`);
      }
    }
    const jammed =
      next.match(/([\u0600-\u06FF])([.،؟])([\u0600-\u06FF])/g)?.length ?? 0;
    if (jammed > 0) {
      next = next.replace(
        /([\u0600-\u06FF])([.،؟])([\u0600-\u06FF])/g,
        "$1$2 $3"
      );
      changes.push(`fixed ${jammed} jammed sentence break(s)`);
    }
  }

  if (locale === "ru") {
    const jammed =
      next.match(/([\u0400-\u04FF])(\.)([\u0400-\u04FF])/g)?.length ?? 0;
    if (jammed > 0) {
      next = next.replace(/([\u0400-\u04FF])(\.)([\u0400-\u04FF])/g, "$1$2 $3");
      changes.push(`fixed ${jammed} jammed sentence break(s)`);
    }
  }

  return { content: restoreUrls(tidySpacing(next)), changes };
}

/**
 * Drops Latin-script keywords that leaked into an Arabic or Russian keyword list.
 *
 * @param {string} locale
 * @param {string} keywords
 * @returns {{ keywords: string, changes: string[] }}
 */
export function fixMetaKeywords(locale, keywords) {
  if (!keywords) return { keywords, changes: [] };
  if (locale !== "ar" && locale !== "ru") return { keywords, changes: [] };
  const kept = [];
  const dropped = [];
  const changes = [];
  for (const token of keywords.split(/[,،]/)) {
    const trimmed = token.trim();
    if (!trimmed) continue;
    const foreign = (trimmed.match(/[A-Za-z]{3,}/g) ?? []).filter(
      word => !LATIN_ALLOWLIST.has(word)
    );
    if (foreign.length === 0) {
      kept.push(trimmed);
      continue;
    }
    // Keep the translated part of a mixed keyword, drop only the leaked words.
    const cleaned = trimmed
      .replace(/[A-Za-z]{3,}/g, word => (LATIN_ALLOWLIST.has(word) ? word : ""))
      .replace(/\s{2,}/g, " ")
      .trim();
    if (/[\u0600-\u06FF\u0400-\u04FF]/.test(cleaned)) {
      kept.push(cleaned);
      changes.push(`trimmed untranslated words from "${trimmed}"`);
    } else {
      dropped.push(trimmed);
    }
  }
  if (dropped.length === 0 && changes.length === 0)
    return { keywords, changes: [] };
  if (dropped.length > 0)
    changes.push(`dropped untranslated keywords: ${dropped.join(" / ")}`);
  return { keywords: kept.join(", "), changes };
}

/**
 * @typedef {object} LocaleFix
 * @property {string} locale
 * @property {string} title
 * @property {string} description
 * @property {string} content
 * @property {string} metaKeywords
 * @property {string[]} changes
 */

/**
 * Applies every repair to one locale row.
 *
 * @param {{ locale: string, title: string, description: string, content: string, metaKeywords?: string | null }} row
 * @param {{ descriptionOverride?: Record<string, string> }} [options]
 * @returns {LocaleFix}
 */
export function fixBlogLocale(row, options = {}) {
  const changes = [];
  const fromBlock = metaDescriptionFromBlock(row.content);
  const fixed = fixLocaleText(row.locale, row.content, row.title ?? "");
  changes.push(...fixed.changes);

  let description = row.description ?? "";
  const override = options.descriptionOverride?.[row.locale];
  const normalise = value =>
    value
      .replace(/^#{1,6}\s*/, "")
      .replace(/[^a-z0-9\u0600-\u06FF\u0400-\u04FF]+/gi, " ")
      .trim()
      .toLowerCase();

  if (override) {
    description = override;
    changes.push("replaced the description with a written one");
  } else if (fromBlock && fromBlock.length > 20) {
    description = fromBlock;
    changes.push("promoted the meta description out of the deleted block");
  } else if (/^#{1,6}\s/.test(description.trim())) {
    description = description.replace(/^#{1,6}\s*/, "").trim();
    changes.push("removed the heading marker from the description");
  }

  if (description && normalise(description) === normalise(row.title)) {
    changes.push(
      "DESCRIPTION STILL REPEATS THE TITLE - needs a written description"
    );
  }

  const keywords = fixMetaKeywords(row.locale, row.metaKeywords ?? "");
  changes.push(...keywords.changes);

  return {
    locale: row.locale,
    title: row.title,
    description,
    content: fixed.content,
    metaKeywords: keywords.keywords,
    changes,
  };
}
