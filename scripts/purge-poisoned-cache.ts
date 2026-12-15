#!/usr/bin/env node
/**
 * One-time script to purge poisoned 404 cache entries from the D1 tag cache
 * Run once after deploying the fix to clear stale not-found entries
 * Usage: pnpm tsx scripts/purge-poisoned-cache.ts
 */

import { execSync } from "node:child_process";

async function purgePoisonedCache(): Promise<void> {
  console.log("🧹 Purging poisoned 404 cache entries from D1 tag cache...");

  const databaseId =
    process.env.CLOUDFLARE_D1_DATABASE_ID ||
    "ee88ce2e-ccd0-4322-ad0d-5aad6446693f";
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;

  if (!accountId || !apiToken) {
    console.error(
      "❌ CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required"
    );
    process.exit(1);
  }

  try {
    // Delete tag cache entries for blog posts that don't exist
    // This targets entries with tags like "blog-{slug}" where the post was not found
    // We can't easily query which ones are poisoned, so we purge all blog-related tags
    // and let them rebuild on next request

    const tagsToPurge = [
      "blog",
      "blog-slugs",
      "blog-tags",
      "blog-en",
      "blog-es",
      "blog-ar",
      "blog-pt",
      "blog-ru",
      "blog-de",
      "blog-fr",
      "blog-it",
    ];

    for (const tag of tagsToPurge) {
      console.log(`  Purging tag: ${tag}`);
      execSync(
        `curl -X POST "https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query" \
          -H "Authorization: Bearer ${apiToken}" \
          -H "Content-Type: application/json" \
          -d '{"sql": "DELETE FROM next_tag_cache WHERE tag = \\"${tag}\\""}'`,
        { stdio: "inherit" }
      );
    }

    // Also purge specific blog post tags that might be poisoned
    // These would be tags like "blog-us-esta-fee-2026-2027-visa-bond-guide"
    const slugTags = [
      "blog-us-esta-fee-2026-2027-visa-bond-guide",
      "blog-malaysia-visa-free-entry-ends-jan-1-2027-indian-citizens-guide-fees",
    ];

    for (const tag of slugTags) {
      console.log(`  Purging slug tag: ${tag}`);
      execSync(
        `curl -X POST "https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query" \
          -H "Authorization: Bearer ${apiToken}" \
          -H "Content-Type: application/json" \
          -d '{"sql": "DELETE FROM next_tag_cache WHERE tag = \\"${tag}\\""}'`,
        { stdio: "inherit" }
      );
    }

    console.log("✅ Poisoned cache purge complete");
  } catch (error) {
    console.error("❌ Failed to purge poisoned cache:", error);
    process.exit(1);
  }
}

async function main(): Promise<void> {
  console.log("🚀 Starting poisoned cache purge\n");

  await purgePoisonedCache();

  console.log("\n✨ Poisoned cache purge complete!");
  console.log(
    "Note: Cache will rebuild on next request. First requests may be slower."
  );
}

main().catch(error => {
  console.error("💥 Fatal error:", error);
  process.exit(1);
});
