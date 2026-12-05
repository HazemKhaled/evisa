#!/usr/bin/env node
/**
 * Dry-run (default) / apply rewriter for legacy destination links in
 * blog_posts_i18n.content.
 *
 * Usage:
 *   node --experimental-strip-types apps/website/scripts/rewrite-legacy-blog-links.mjs
 *   node --experimental-strip-types apps/website/scripts/rewrite-legacy-blog-links.mjs --apply
 *
 * Requires DATABASE_URL. Default is dry-run: prints per-post diffs only.
 * Do NOT pass --apply against production without owner review of the dry-run.
 */

import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { neon } from "@neondatabase/serverless";

const __dirname = dirname(fileURLToPath(import.meta.url));
const apply = process.argv.includes("--apply");
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

// Load the TypeScript rewrite helper via Node's type stripping.
const rewriteModuleUrl = pathToFileURL(
  join(__dirname, "../src/lib/legacy-destination/rewrite-blog-content.ts")
).href;

const { rewriteBlogContentLinks } = await import(rewriteModuleUrl);

const sql = neon(databaseUrl);

const rows = await sql`
  SELECT
    i.id,
    i.locale,
    i.content,
    p.slug
  FROM blog_posts_i18n i
  INNER JOIN blog_posts p ON p.id = i.post_id
  WHERE p.deleted_at IS NULL
  ORDER BY p.slug, i.locale, i.id
`;

let postsWithChanges = 0;
let totalChanges = 0;
const applyUpdates = [];

for (const row of rows) {
  const { content, changes } = rewriteBlogContentLinks(row.content, row.locale);
  if (changes.length === 0) {
    continue;
  }

  postsWithChanges += 1;
  totalChanges += changes.length;

  console.log(`\n## ${row.slug} [${row.locale}] (i18n id=${row.id})`);
  for (const change of changes) {
    if (change.action === "unlink") {
      console.log(`  - UNLINK ${change.oldHref}`);
    } else {
      console.log(`  - ${change.oldHref} → ${change.newHref}`);
    }
    if (change.newText && change.newText !== change.oldText) {
      console.log(
        `    anchor: ${JSON.stringify(change.oldText)} → ${JSON.stringify(change.newText)}`
      );
    }
  }

  if (apply) {
    applyUpdates.push({ id: row.id, content });
  }
}

console.log(`\n---`);
console.log(
  `Posts with changes: ${postsWithChanges}; link edits: ${totalChanges}; mode: ${apply ? "APPLY" : "DRY-RUN"}`
);

if (!apply) {
  console.log(
    `\nTo apply after owner review:\n  DATABASE_URL=... node --experimental-strip-types apps/website/scripts/rewrite-legacy-blog-links.mjs --apply`
  );
  process.exit(0);
}

for (const update of applyUpdates) {
  await sql`
    UPDATE blog_posts_i18n
    SET content = ${update.content}, updated_at = now()
    WHERE id = ${update.id}
  `;
}

console.log(`Applied ${applyUpdates.length} row update(s).`);
