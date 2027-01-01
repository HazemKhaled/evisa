# Editorial writing rules

These are the rules every article has to pass before it is published. They come from two
places: the tells Wikipedia's editors catalogue on
[Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing), and the
specific defects measured on gettravelvisa.com on 2027-01-01.

The rules are executable. `apps/admin/src/lib/content-rules/rules.mjs` is the single source
of truth: the admin MCP reads it before a publish, and `scripts/content-audit.mjs` reads it
to sweep the live site. Nothing here is a suggestion that only a human remembers.

## Blocking: these must never reach a reader

| Rule                     | What it catches                                                                                                                                                            | Why it blocks                                                                                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `draft-metadata`         | `## Metadata (proposed, for packaging)`, `Slug:`, `Meta title (60 chars):`, `Primary keyword:`                                                                             | The writer's own scaffolding on a live page. It was live in 17 pages, in every locale of two articles.                                                                 |
| `verify-note`            | `[To verify: …]`, `— verify.`, `[checked: 2026-12-29]`, and their translations (`[A confirmar: …]`, `[Zu prüfen: …]`, `[vérifié : …]`, `[проверено: …]`, `[تم التحقق: …]`) | A note to self that says the fact was never checked, printed as if it were copy. Worse when it carries an invented check date.                                         |
| `placeholder-text`       | `TODO`, `TBD`, `FIXME`, `lorem ipsum`, `[insert …]`                                                                                                                        | Unfinished copy. Four locales of the South Korea article shipped `TBD`.                                                                                                |
| `description-is-heading` | a description that starts with `#` or repeats the title                                                                                                                    | Renders the H1 twice and puts `#` in the search snippet.                                                                                                               |
| `english-in-locale`      | English section headings, a run of English sentences, or a lowercase foreign word wedged inside Arabic or Russian copy                                                     | The reader asked for their language. This was live in 83 pages: the English author bio sitting in Arabic articles, untranslated headings, `المعايير minima الإيطالية`. |
| `untranslated-locale`    | a locale whose copy is 60%+ the English article word for word                                                                                                              | The Spanish Italy article is the English article with a Spanish URL.                                                                                                   |
| `sitemap-404`            | a sitemap URL that returns an error                                                                                                                                        | We hand crawlers a dead page. Nine of them, one article in every locale.                                                                                               |

## Warnings: the sweep's worklist

Each of these is measured, not judged. A page scores; the sweep goes worst first.

- **`negative-parallelism`** — "not just X — it's Y", "isn't X, it's Y". The tell the reel
  names. Live examples: "Canada's national parks aren't just beautiful — they're
  transformative"; "Europe's food isn't just sustenance — it is culture, history, geography,
  and identity all on a single plate". 24 instances in 16 articles.
- **`intensifier`** — genuinely, truly, absolutely, incredibly. `genuinely` appeared 85 times
  across 27 English articles: "genuinely speechless", "genuinely therapeutic", "genuinely
  epic". Budget: 0.7 per 1,000 words, and never twice in one piece.
- **`puffery-adjective`** — extraordinary, breathtaking, stunning, iconic, world-class,
  ultimate, vibrant, hidden gem. `extraordinary` appeared 68 times in 21 articles.
- **`ai-vocabulary`** — delve, leverage, robust, seamless, tapestry, testament, landscape,
  unlock, elevate, foster, underscore, showcase, crucial, pivotal, holistic, realm, myriad,
  navigate, interplay, intricate, meticulous.
- **`emdash-density`** — the aside-in-every-sentence rhythm. The blog averages about 12
  em-dashes per 1,000 words; median 15 in an article, one at 60.
- **`participial-tail`** — ", ensuring …", ", reflecting …", ", highlighting …". Analysis
  tacked on rather than earned.
- **`significance-puffery`** — "plays a key role", "is a testament to", "underscores the
  importance", "more than just".
- **`vague-attribution`** — "experts say", "many travelers", "industry reports", "it is worth
  noting".
- **`stale-year`** — a year before the current one in the title or a dated phrase. 202 pages.
- **`sources-missing`** — a visa article over 400 words with no Sources section. 192 pages;
  only 4% of English articles carry one, though the content strategy requires official links.
- **`locale-length`** — a translation under 80% of the English length. 91 pages.
- **`faq-every-article`** — advisory: the FAQ block that ends 81% of articles is why they read
  the same. Keep it where the questions are real searches, not as a template.

## The writing rules behind the rules

1. **Every number carries its source and the date it was checked.** If it cannot be checked,
   it is cut, not hedged.
2. **No sentence whose only job is to praise.** Delete it; the fact it was decorating stays.
3. **One intensifier per article, at most.** If the fact is strong, the adjective is noise.
4. **Vary the shape.** Not every article is a numbered outline plus FAQ plus "Bottom line up
   front". Match the structure to the question the reader asked.
5. **The first sentence is the answer**, not a scene-setting paragraph.
6. **A byline is a real person or the editorial team**, with a page that says who they are.
   No invented experts.
7. **Say the price, the number of days, the document name.** Specificity is the difference
   between our copy and the same article on ten other sites.
8. **Write the description by hand.** It is the sentence a searcher reads; it is not the
   title with a `#` in front.

## Where a sources entry may come from

Every entry in a Sources section has to point at an official page and say when it was checked. Two
sources are allowed, and they are not interchangeable.

**1. The authority's own page.** A ministry, embassy, immigration service, or the regulation
itself. This is the only thing that can be cited.

**2. Our own visa database (`visa_eligibility`), for eligibility claims only.** It stores an
official `source_url` and a `last_verified_at` for every authority row, so an eligibility entry
can be generated rather than re-found by hand:

```bash
node scripts/sources-from-db.mjs --slug thailand-retirement-visa-o-a-o-x-2027 --check-links
```

The generator enforces four rules, and they exist because breaking any of them has already put a
wrong number in front of a reader:

- **Authority rows only.** `source_kind = 'authority'` may seed an entry. `aggregate` rows are a
  compiled index, not a source, and are never cited.
- **The entry carries the row's own `last_verified_at`**, not the date the generator ran. A page
  that answers an automated read today can additionally say so; a page that does not must say the
  date comes from our records.
- **A row that contradicts its own page is held back, not printed.** A row marked visa required
  that still carries a stay, or a row with no verified date, goes to a review list the generator
  prints and exits non-zero on. Fix the row or its page before citing it.
- **The database covers eligibility, not everything.** Fees, processing times, document lists and
  insurance minimums are not in it. Those still need the authority's own page, read by hand, with
  its own checked date.

**Wikipedia is a discovery layer, never a citation.** Use it to find the official page - the
ministry, the embassy, the regulation - and then cite that page. A Wikipedia article, a wiki of
visa requirements, a passport-index site, a law firm blog or a news round-up is not a source, even
when it is accurate, because it can change without notice and it is not the rule itself. If the
official page cannot be found or read, the entry says so; it does not fall back to a secondary
site.

## How to run the checks

```bash
# Sweep the published site; writes content-audit/inventory.json and summary.md
node scripts/content-audit.mjs

# One article, one locale
node scripts/content-audit.mjs --slug japan-food-guide-culinary-journey --locale ar

# Prove a repair without touching production
node scripts/content-fix.mjs --slug <slug> --out content-fix

# Apply a repair through the admin MCP (needs a Clerk OAuth access token)
GTV_MCP_TOKEN=… node scripts/content-fix.mjs --slug <slug> --apply
```

The audit exits non-zero when any page carries a blocking violation, so it can run in CI.
Counts are comparable between runs because the sitemap decides what is read and nothing is
sampled.
