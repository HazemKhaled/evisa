#!/usr/bin/env node
/**
 * Generates the Sources section for an article from GetTravelVisa's own visa database.
 *
 *   node scripts/sources-from-db.mjs --slug thailand-retirement-visa-o-a-o-x-2027
 *   node scripts/sources-from-db.mjs --slug indian-passport-europe-guide --check-links
 *
 * The passport and destination each article covers are declared in
 * scripts/sources-map.json, because a slug is a name, not a query. Nothing here writes to
 * production: it prints markdown for a human to read, and exits 1 when a row had to be
 * held back so CI or a reviewer sees it.
 *
 * Only rows with source_kind = 'authority' can become entries. Aggregate rows are not
 * citations, and a row that contradicts its own page is held back rather than printed.
 *
 * Environment: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, GTV_DB_ID.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";

import {
  buildEntries,
  formatSourcesSection,
} from "../apps/admin/src/lib/content-rules/sources.mjs";

const args = process.argv.slice(2);
function flag(name, fallback) {
  const index = args.indexOf(`--${name}`);
  if (index === -1) return fallback;
  return args[index + 1] ?? fallback;
}

const slug = flag("slug", null);
const mapPath = path.resolve(flag("map", "scripts/sources-map.json"));
const checkLinks = args.includes("--check-links");
const today = flag("today", new Date().toISOString().slice(0, 10));

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const databaseId = process.env.GTV_DB_ID;

if (!slug) {
  console.error(
    "Usage: node scripts/sources-from-db.mjs --slug <slug> [--check-links]"
  );
  process.exit(2);
}
if (!accountId || !apiToken || !databaseId) {
  console.error(
    "Set CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN and GTV_DB_ID."
  );
  process.exit(2);
}

async function d1(sql) {
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ sql }),
    }
  );
  const payload = await response.json();
  if (!payload.success)
    throw new Error(payload.errors?.[0]?.message ?? "D1 query failed");
  return payload.result[0].results;
}

const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

async function pageReads(url) {
  try {
    const response = await fetch(url, {
      headers: { "user-agent": UA },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) return { readable: false };
    const type = response.headers.get("content-type") ?? "";
    if (type.includes("pdf")) {
      const bytes = await response.arrayBuffer();
      return { readable: bytes.byteLength > 2000 };
    }
    const text = await response.text();
    return { readable: text.replace(/<[^>]+>/g, " ").trim().length > 300 };
  } catch {
    return { readable: false };
  }
}

const map = JSON.parse(await readFile(mapPath, "utf8"));
const entry = map[slug];
if (!entry) {
  console.error(
    `${slug} is not in ${path.relative(process.cwd(), mapPath)}. Add its passport and destinations first.`
  );
  process.exit(2);
}

const codes = entry.destinations
  .map(destination => `'${destination.code}'`)
  .join(",");
const rows = await d1(
  `SELECT passport_code, destination_code, eligibility_status, max_stay_days, source_url, source_kind,
          date(last_verified_at,'unixepoch') AS last_verified_at
   FROM visa_eligibility
   WHERE passport_code = '${entry.passport}' AND destination_code IN (${codes})
     AND source_kind = 'authority' AND is_active = 1 AND source_url IS NOT NULL
   ORDER BY destination_code, eligibility_status, max_stay_days`
);

const pages = {};
if (checkLinks) {
  const urls = [...new Set(rows.map(row => row.source_url).filter(Boolean))];
  await Promise.all(
    urls.map(async url => {
      pages[url] = await pageReads(url);
    })
  );
}

const sections = [];
let heldBack = 0;
const merged = new Map();
for (const destination of entry.destinations) {
  const forPair = rows.filter(row => row.destination_code === destination.code);
  const { entries, review } = buildEntries(forPair, {
    destinationName: destination.name,
    today,
    pages,
  });
  heldBack += review.length;
  for (const item of entries) {
    const key = `${item.url}|${item.label}`;
    const existing = merged.get(key);
    if (existing) {
      existing.destinations.push(item.destination);
    } else {
      merged.set(key, { ...item, destinations: [item.destination] });
    }
  }
  sections.push({ destination, review });
}

const entries = [...merged.values()].map(item => ({
  text: `- **${item.destinations.join(", ")} - ${item.label}:** ${item.url} (${item.note})`,
}));
const review = sections.flatMap(section => section.review);

console.log(formatSourcesSection({ entries, review }));

if (heldBack > 0) {
  console.error(
    `\n${heldBack} row(s) held back for review. Fix the row or its source page before citing it.`
  );
  process.exit(1);
}
