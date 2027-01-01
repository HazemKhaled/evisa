#!/usr/bin/env node
/**
 * Sweeps gettravelvisa.com and reports every violation of the editorial rules.
 *
 *   node scripts/content-audit.mjs                     # all blog pages, all locales
 *   node scripts/content-audit.mjs --locale ar --limit 20
 *   node scripts/content-audit.mjs --slug japan-food-guide-culinary-journey
 *
 * Writes <out>/inventory.json (one row per page) and <out>/summary.md. Counts are
 * comparable between runs because nothing is sampled: the sitemap decides what
 * gets read, and the rules come from apps/admin/src/lib/content-rules/rules.mjs.
 *
 * Exit code is 1 when any page carries a blocking violation, so it can gate CI.
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { checkContent } from "../apps/admin/src/lib/content-rules/check.mjs";
import { LOCALES } from "../apps/admin/src/lib/content-rules/rules.mjs";
import {
  blogSitemaps,
  get,
  localeOf,
  parsePage,
  shingleOverlap,
  slugOf,
} from "./lib/site-page.mjs";

const BASE = process.env.GTV_BASE_URL ?? "https://gettravelvisa.com";

const args = process.argv.slice(2);
function flag(name, fallback) {
  const index = args.indexOf(`--${name}`);
  if (index === -1) return fallback;
  return args[index + 1] ?? fallback;
}

const outDir = path.resolve(flag("out", "content-audit"));
const onlyLocale = flag("locale", null);
const onlySlug = flag("slug", null);
const limit = Number(flag("limit", "0")) || 0;
const concurrency = Number(flag("concurrency", "8")) || 8;

async function pool(items, worker, size) {
  const results = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, run));
  return results;
}

async function main() {
  const groups = await blogSitemaps(BASE);
  /** @type {string[]} */
  let urls = [];
  for (const group of groups) {
    // The English row is the reference for the length and translation checks, so
    // it stays even when a single locale is asked for.
    if (onlyLocale && group.locale !== onlyLocale && group.locale !== "en")
      continue;
    urls.push(...group.urls);
  }
  if (onlySlug) urls = urls.filter(url => slugOf(url) === onlySlug);
  if (limit) urls = urls.slice(0, limit);

  process.stderr.write(
    `auditing ${urls.length} pages from ${groups.length} sitemaps\n`
  );

  const rows = await pool(
    urls,
    async url => {
      try {
        const page = parsePage(await get(url));
        const locale = localeOf(url);
        const result = checkContent({ locale, ...page });
        return {
          url,
          locale,
          slug: slugOf(url),
          title: page.title,
          words: result.words,
          score: result.score,
          ok: result.ok,
          pageType: "unknown",
          stats: result.stats,
          violations: result.violations,
          content: page.content,
        };
      } catch (error) {
        return {
          url,
          locale: localeOf(url),
          slug: slugOf(url),
          error: String(error.message ?? error),
          score: 0,
          ok: true,
          pageType: "unknown",
          violations: [],
          words: 0,
          stats: { hasFaq: false, hasSources: false, headings: 0 },
        };
      }
    },
    concurrency
  );

  // A slug is an article when its English page is a real guide; the same slug is
  // an article in every locale, so a short translation stays comparable to its source.
  const articleSlugs = new Set(
    rows
      .filter(
        row =>
          row.locale === "en" && row.words >= 500 && row.stats.headings >= 3
      )
      .map(row => row.slug)
  );
  for (const row of rows) {
    if (row.error) {
      row.pageType = "error";
      row.violations.push({
        id: "sitemap-404",
        severity: "block",
        weight: 20,
        message:
          "The blog sitemap advertises a URL that returns an error; crawlers are sent to a dead page.",
        count: 1,
        examples: [row.error],
        source:
          "GTV audit 2027-01-01: uae-golden-visa-requirements-2027 in all 8 locales, dubai-property-visa-real-estate-investor-requirements-2027 in English.",
      });
      row.ok = false;
      row.score += 20;
      continue;
    }
    row.pageType = articleSlugs.has(row.slug) ? "article" : "index";
  }

  // Cross-locale check: a translation far shorter than the English original.
  const bySlug = new Map();
  for (const row of rows) {
    if (!bySlug.has(row.slug)) bySlug.set(row.slug, []);
    bySlug.get(row.slug).push(row);
  }
  for (const [, group] of bySlug) {
    const english = group.find(row => row.locale === "en");
    if (!english || !english.words) continue;
    for (const row of group) {
      if (row.locale === "en" || !row.words) continue;
      const ratio = row.words / english.words;
      if (ratio >= 0.8) continue;
      row.violations.push({
        id: "locale-length",
        severity: "warn",
        weight: 7,
        message:
          "Translation is far shorter than the English article; readers get a stub where the source is a full guide.",
        count: 1,
        examples: [
          `${row.words} words vs ${english.words} in English (${Math.round(ratio * 100)}%)`,
        ],
        source:
          "GTV audit 2027-01-01: 8 of 72 articles had a locale under half the English length.",
      });
      row.score += 7;
    }
  }

  // A locale that is the English article with a translated URL is worse than a
  // short one: the reader gets English and search engines get duplicate content.
  for (const [, group] of bySlug) {
    const english = group.find(row => row.locale === "en");
    if (!english || !english.content) continue;
    for (const row of group) {
      if (row.locale === "en" || !row.content) continue;
      const overlap = shingleOverlap(row.content, english.content);
      if (overlap < 0.6) continue;
      row.violations.push({
        id: "untranslated-locale",
        severity: "block",
        weight: 80,
        message:
          "The locale publishes the English article: same sentences, translated URL.",
        count: 1,
        examples: [
          `${Math.round(overlap * 100)}% of the copy matches the English page word for word`,
        ],
        source:
          "GTV audit 2027-01-01: the Spanish Italy article is the English article.",
      });
      row.score += 80;
      row.ok = false;
    }
  }

  const articles = rows.filter(row => row.pageType === "article");
  const blocking = rows.filter(row => !row.ok);

  /** @type {Map<string, { pages: number, count: number, severity: string }>} */
  const byRule = new Map();
  for (const row of rows) {
    for (const violation of row.violations) {
      const entry = byRule.get(violation.id) ?? {
        pages: 0,
        count: 0,
        severity: violation.severity,
      };
      entry.pages += 1;
      entry.count += violation.count;
      byRule.set(violation.id, entry);
    }
  }

  const byLocale = {};
  for (const locale of LOCALES) {
    const group = rows.filter(row => row.locale === locale);
    byLocale[locale] = {
      pages: group.length,
      articles: group.filter(row => row.pageType === "article").length,
      blocking: group.filter(row => !row.ok).length,
      warnings: group.reduce(
        (total, row) =>
          total + row.violations.filter(v => v.severity === "warn").length,
        0
      ),
      score: group.reduce((total, row) => total + row.score, 0),
    };
  }

  for (const row of rows) delete row.content;

  const inventory = {
    generatedAt: new Date().toISOString(),
    base: BASE,
    rulesVersion: 1,
    totals: {
      pages: rows.length,
      articles: articles.length,
      indexPages: rows.length - articles.length,
      errors: rows.filter(row => row.error).length,
      blockingPages: blocking.length,
      pagesWithWarnings: rows.filter(row =>
        row.violations.some(v => v.severity === "warn")
      ).length,
    },
    byRule: Object.fromEntries(
      [...byRule].sort((a, b) => b[1].pages - a[1].pages)
    ),
    byLocale,
    worst: [...rows]
      .filter(row => row.pageType === "article")
      .sort((a, b) => b.score - a.score)
      .slice(0, 40)
      .map(row => ({
        url: row.url,
        locale: row.locale,
        score: row.score,
        words: row.words,
        rules: row.violations.map(v => v.id),
      })),
    pages: rows,
  };

  await mkdir(outDir, { recursive: true });
  await writeFile(
    path.join(outDir, "inventory.json"),
    JSON.stringify(inventory, null, 2)
  );

  const lines = [];
  lines.push("# GTV content audit");
  lines.push("");
  lines.push(`Generated ${inventory.generatedAt} against ${BASE}.`);
  lines.push("");
  lines.push(
    `Pages read: **${inventory.totals.pages}** (${inventory.totals.articles} articles, ${inventory.totals.indexPages} tag/hub pages, ${inventory.totals.errors} fetch errors).`
  );
  lines.push(
    `Pages carrying a blocking violation: **${inventory.totals.blockingPages}**. Pages with warnings: **${inventory.totals.pagesWithWarnings}**.`
  );
  lines.push("");
  lines.push("## Violations by rule");
  lines.push("");
  lines.push("| rule | severity | pages | occurrences |");
  lines.push("| --- | --- | --- | --- |");
  for (const [id, entry] of Object.entries(inventory.byRule)) {
    lines.push(
      `| ${id} | ${entry.severity} | ${entry.pages} | ${entry.count} |`
    );
  }
  lines.push("");
  lines.push("## By locale");
  lines.push("");
  lines.push("| locale | pages | articles | blocking | warnings | score |");
  lines.push("| --- | --- | --- | --- | --- | --- |");
  for (const [locale, entry] of Object.entries(byLocale)) {
    lines.push(
      `| ${locale} | ${entry.pages} | ${entry.articles} | ${entry.blocking} | ${entry.warnings} | ${entry.score} |`
    );
  }
  lines.push("");
  lines.push("## Worst 20 articles");
  lines.push("");
  for (const row of inventory.worst.slice(0, 20)) {
    lines.push(`- **${row.score}** ${row.url} — ${row.rules.join(", ")}`);
  }
  await writeFile(path.join(outDir, "summary.md"), `${lines.join("\n")}\n`);

  process.stderr.write(`${JSON.stringify(inventory.totals, null, 2)}\n`);
  process.stdout.write(`${outDir}\n`);
  process.exitCode = blocking.length > 0 ? 1 : 0;
}

main().catch(error => {
  process.stderr.write(`${error.stack ?? error}\n`);
  process.exitCode = 2;
});
