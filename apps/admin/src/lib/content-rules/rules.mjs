/**
 * The GTV editorial rule catalogue.
 *
 * One data source, two readers: the admin MCP write path (check.js, called from
 * tools.ts before any blog write) and the audit CLI (scripts/content-audit.mjs)
 * that sweeps the live site. Neither reader owns its own copy of the policy.
 *
 * Derived from Wikipedia:Signs of AI writing plus the tells measured on
 * gettravelvisa.com on 2027-01-01. Every rule names its source so a reviewer can
 * check the reasoning, not just the regex.
 */

export const CURRENT_YEAR = new Date().getFullYear();

/**
 * Headings from the list below that are also the natural word in a locale.
 * "Sources" is French; "FAQ" is used as-is in every language here.
 */
export const HEADING_ALLOWLIST = {
  es: ["FAQ"],
  pt: ["FAQ"],
  de: ["FAQ"],
  it: ["FAQ"],
  fr: ["FAQ", "Sources"],
};

/**
 * Headings that count as a sources section, in every locale the site publishes.
 * A translated article writes "Fuentes" or "Источники", and the sources rule
 * must see it: an English-only list reports a Spanish page as having none.
 */
export const SOURCES_HEADINGS = [
  "sources",
  "official sources",
  "references",
  "fuentes",
  "fontes",
  "quellen",
  "fonti",
  "références",
  "источники",
  "المصادر",
];

export const ENGLISH_SECTION_HEADINGS = [
  "Quick Summary",
  "Reader Fit",
  "Planning Checklist",
  "Main Guide",
  "Common Mistakes to Avoid",
  "FAQ",
  "Sources",
];

/** Locales written in a non-Latin script: a run of Latin words is a leak there. */
export const NON_LATIN_LOCALES = ["ar", "ru"];

export const LOCALES = ["en", "es", "ar", "pt", "ru", "de", "fr", "it"];

/**
 * @typedef {"block" | "warn"} Severity
 * @typedef {"content" | "title" | "description" | "metaKeywords"} Field
 * @typedef {object} Rule
 * @property {string} id
 * @property {Severity} severity
 * @property {number} weight          Contribution to the page score, for ranking the sweep.
 * @property {"pattern" | "density" | "special"} kind
 * @property {Field[]} scope
 * @property {string[]} [locales]     Restrict to these locales; absent means every locale.
 * @property {string[]} [patterns]    JavaScript regex sources, compiled with the `iu` flags.
 * @property {boolean} [caseSensitive] Compile the patterns without the `i` flag.
 * @property {number} [maxPer1000Words]
 * @property {number} [minCount]      Hits below this are not a pattern, only an accident.
 * @property {string} [check]         Name of a special check implemented in check.js.
 * @property {string} message
 * @property {string} source
 */

/** @type {Rule[]} */
export const RULES = [
  {
    id: "draft-metadata",
    severity: "block",
    weight: 100,
    kind: "pattern",
    scope: ["content"],
    message:
      "Drafting metadata block published in the article body (Slug / Meta title / Primary keyword).",
    source:
      "GTV audit 2027-01-01: live on the Italy elective residence article in all 8 locales.",
    patterns: [
      "(^|\\n)\\s*(#{1,6}\\s*)?metadata\\s*\\((proposed|draft|for packaging)[^)]*\\)",
      "(^|\\n)\\s*([-*]\\s*)?(\\*\\*)?(slug|meta title|meta description|primary keyword|secondary keywords)(\\*\\*)?\\s*[:(]",
    ],
  },
  {
    id: "verify-note",
    severity: "block",
    weight: 100,
    kind: "pattern",
    scope: ["content"],
    message:
      "Internal verification note left in published copy ('[To verify: ...]', '(verify rate)', '[checked: ...]', '[geprüft: date]').",
    source:
      "GTV audit 2027-01-01: 9 notes on the Italy article in every locale, including invented check dates ('[vérifié : 2026-12-29]') that the English source still marks unverified; plus body notes on the Abu Dhabi and UAE desert guides.",
    patterns: [
      "\\[\\s*(to verify|needs? verification|to be verified|تحتاج التحقق|تم التحقق|проверить|требует проверки|zu prüfen|à vérifier|a verificar|por confirmar|a confirmar|da verificare|da confermare)[^\\]]*\\]",
      "\\[\\s*(checked|verified|verificado|geprüft|vérifié|verificato|проверено|تم التحقق)\\s*:[^\\]]*\\]",
      "\\(\\s*verify[^)]*\\)",
      "commonly cited figure[;,]?\\s*verify",
    ],
  },
  {
    id: "placeholder-text",
    severity: "block",
    weight: 100,
    kind: "pattern",
    scope: ["content", "title", "description", "metaKeywords"],
    message: "Placeholder text left in the copy.",
    source:
      "Wikipedia:Signs of AI writing - phrasal templates and placeholder text.",
    caseSensitive: true,
    patterns: [
      "(^|[\\s*_`>|(\\[])(TODO|TBD|FIXME)(?=[\\s*_`<)|.,:;!?\\]]|$)",
      "[Ll]orem [Ii]psum",
      "\\[insert[^\\]]*\\]",
    ],
  },
  {
    id: "description-is-heading",
    severity: "block",
    weight: 60,
    kind: "special",
    check: "description_is_heading",
    scope: ["description"],
    message:
      "Description field is a markdown heading or repeats the title; it renders as a second H1.",
    source:
      "GTV audit 2027-01-01: the Italy article ships '# Italy Elective Residence Visa ...' as its description.",
  },
  {
    id: "english-in-locale",
    severity: "block",
    weight: 80,
    kind: "special",
    check: "english_in_locale",
    scope: ["content", "title", "description", "metaKeywords"],
    locales: ["es", "ar", "pt", "ru", "de", "fr", "it"],
    message:
      "English text inside a non-English locale: English section headings, or a run of Latin words inside Arabic or Russian copy.",
    source:
      "apps/admin/src/lib/mcp/content-warnings.ts documents the English headings arriving in every locale; the audit found mixed keywords ('تأشيرة إقامة اختيارية إيطاليا requisiti') and stray English ('plus') in Arabic.",
  },
  {
    id: "broken-punctuation",
    severity: "warn",
    weight: 10,
    kind: "pattern",
    scope: ["content"],
    locales: ["ar", "ru"],
    message:
      "Sentence punctuation jammed against the next word (no space after '.', '،' or '؟'). Usually a link or paragraph splice that broke mid-sentence.",
    source:
      "GTV audit 2027-01-01: the Arabic Japan guide reads '...الأوراق المطلوبة مسبقًا.رامن طوكيو'.",
    patterns: [
      "[\\u0600-\\u06FF][.،؟][\\u0600-\\u06FF]",
      "[\\u0400-\\u04FF]\\.[\\u0400-\\u04FF]",
    ],
  },
  {
    id: "negative-parallelism",
    severity: "warn",
    weight: 8,
    kind: "pattern",
    scope: ["content"],
    message:
      "Negative parallelism: 'not just X, it's Y' / 'isn't X, it's Y'. The most recognisable AI tell, and the one the reel names.",
    source:
      "Wikipedia:Signs of AI writing - negative parallelisms; the audit found 28 instances across 18 of 72 English articles.",
    patterns: [
      "\\b(is|are|was|were|isn't|aren't|wasn't|weren't|doesn't|don't)\\s+(just\\s+)?(not\\s+)?[^.!?—]{2,90}?[—–,]\\s*(it|they|this|that)(?:'s|’s|\\s+is|\\s+are)\\b",
      "\\bnot\\s+just\\s+[^.,]{2,60},?\\s+but\\s+(also\\s+)?",
      "\\bis\\s+not\\s+(about\\s+)?[^.!?]{2,60}[;,]\\s*it\\s+is\\b",
    ],
  },
  {
    id: "intensifier",
    severity: "warn",
    weight: 6,
    kind: "density",
    scope: ["content"],
    maxPer1000Words: 0.7,
    minCount: 2,
    message:
      "Intensifier adverbs doing the persuading instead of facts (genuinely, truly, absolutely, incredibly, utterly).",
    source:
      "GTV audit 2027-01-01: 'genuinely' 85 times across 27 of 72 English articles ('genuinely speechless', 'genuinely therapeutic', 'genuinely epic').",
    patterns: [
      "\\b(genuinely|truly|absolutely|utterly|incredibly|remarkably|unquestionably|undeniably|literally)\\b",
    ],
  },
  {
    id: "puffery-adjective",
    severity: "warn",
    weight: 6,
    kind: "density",
    scope: ["content"],
    maxPer1000Words: 1.5,
    minCount: 2,
    message:
      "Travel-brochure adjectives (extraordinary, breathtaking, stunning, iconic, world-class, unparalleled, ultimate, vibrant, bustling, hidden gem, must-visit).",
    source:
      "Wikipedia:Signs of AI writing - undue emphasis; the audit found 'extraordinary' 68 times in 21 articles.",
    patterns: [
      "\\b(extraordinary|breathtaking|stunning|iconic|world-class|unparalleled|ultimate|comprehensive|vibrant|bustling|hidden gem|must-visit|unforgettable|nestled|boasts)\\b",
    ],
  },
  {
    id: "ai-vocabulary",
    severity: "warn",
    weight: 5,
    kind: "density",
    scope: ["content"],
    maxPer1000Words: 1.5,
    minCount: 2,
    message:
      "The vocabulary list Wikipedia's editors watch for (delve, leverage, robust, seamless, tapestry, testament, landscape, unlock, elevate, foster, underscore, showcase, crucial, pivotal, holistic, realm, myriad, navigate, interplay, intricate, meticulous).",
    source:
      "Wikipedia:Signs of AI writing - high density of AI vocabulary words.",
    patterns: [
      "\\b(delv(e|es|ing)|leverag(e|es|ing)|robust|seamless(ly)?|tapestry|testament|landscape|unlock(s|ing)?|elevat(e|es|ing)|foster(s|ing)?|underscor(e|es|ing)|showcas(e|es|ing)|crucial|pivotal|holistic|realm|myriad|navigat(e|es|ing)|interplay|intricate|meticulous(ly)?)\\b",
    ],
  },
  {
    id: "emdash-density",
    severity: "warn",
    weight: 5,
    kind: "density",
    scope: ["content"],
    maxPer1000Words: 8,
    minCount: 6,
    message: "Em-dash rhythm: the aside-in-every-sentence cadence.",
    source:
      "GTV audit 2027-01-01: about 12 em-dashes per 1,000 words across the blog, median 15 per article, one article at 60.",
    patterns: ["—"],
  },
  {
    id: "participial-tail",
    severity: "warn",
    weight: 4,
    kind: "density",
    scope: ["content"],
    maxPer1000Words: 1.5,
    minCount: 2,
    message:
      "Superficial analysis tacked on as a trailing participle ('..., ensuring ...', '..., reflecting ...', '..., highlighting ...').",
    source: "Wikipedia:Signs of AI writing - superficial analyses.",
    patterns: [
      "[,;]\\s+(ensuring|reflecting|highlighting|emphasizing|showcasing|creating|allowing|helping|offering|providing|making it|leaving|keeping|turning|adding|underscoring|symbolizing|contributing to)\\b",
    ],
  },
  {
    id: "significance-puffery",
    severity: "warn",
    weight: 5,
    kind: "density",
    scope: ["content"],
    maxPer1000Words: 0.7,
    minCount: 2,
    message:
      "Sentences that assert importance instead of showing it ('plays a key role', 'is a testament to', 'underscores the importance', 'more than just').",
    source:
      "Wikipedia:Signs of AI writing - undue emphasis on significance, legacy and broader trends.",
    patterns: [
      "(plays?\\s+a\\s+(crucial|key|vital|pivotal|significant)\\s+role|is\\s+a\\s+testament|testament\\s+to|underscor(e|es)\\s+the|highlights?\\s+the\\s+(importance|significance)|reflects?\\s+broader|is\\s+more\\s+than\\s+just|stands?\\s+as\\s+a|serves?\\s+as\\s+a)",
    ],
  },
  {
    id: "vague-attribution",
    severity: "warn",
    weight: 5,
    kind: "density",
    scope: ["content"],
    maxPer1000Words: 0.3,
    minCount: 1,
    message:
      "Vague attribution or hedging with no named source ('experts say', 'many travelers', 'industry reports', 'it is worth noting').",
    source:
      "Wikipedia:Signs of AI writing - vague attributions and hedging disclaimers.",
    patterns: [
      "(experts\\s+(say|agree|note)|many\\s+travelers|many\\s+visitors|industry\\s+reports|observers\\s+(say|note)|critics\\s+(say|argue)|it\\s+is\\s+worth\\s+noting|it's\\s+worth\\s+noting|generally\\s+speaking)",
    ],
  },
  {
    id: "stale-year",
    severity: "warn",
    weight: 7,
    kind: "special",
    check: "stale_year",
    scope: ["title", "description", "content"],
    message:
      "A year earlier than the current one in the title or in a dated phrase: the page reads as abandoned.",
    source:
      "GTV audit 2027-01-01: 20 English titles still dated 2025/2026, e.g. 'UAE Desert Adventures Guide 2025'.",
  },
  {
    id: "sources-missing",
    severity: "warn",
    weight: 6,
    kind: "special",
    check: "sources_missing",
    scope: ["content"],
    message:
      "Visa or rule-changing article with no Sources section, though the content strategy requires official links.",
    source:
      "docs/content-strategy-2025-2026.md rule 4; the audit found a Sources section on 4% of English articles.",
  },
  {
    id: "faq-every-article",
    severity: "warn",
    weight: 2,
    kind: "special",
    check: "faq_every_article",
    scope: ["content"],
    message:
      "Article ends in the same FAQ block as every other article. Advisory: keep it only where the questions are real searches.",
    source:
      "docs/content-strategy-2025-2026.md rule 6; 81% of English articles carry one.",
  },
];
