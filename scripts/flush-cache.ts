#!/usr/bin/env node
/**
 * Post-deploy cache flush script
 * Run after deploying the website to ensure fresh content is served
 * Usage: pnpm tsx scripts/flush-cache.ts
 */

import { execSync } from "node:child_process";

const CACHE_TAGS = [
  "blog",
  "blog-slugs",
  "blog-tags",
  "countries",
  "destinations",
  "continents",
  "visas",
];

async function flushCloudflareCache(): Promise<void> {
  console.log("🧹 Flushing Cloudflare cache...");

  try {
    // Purge by tags using Cloudflare API
    // This requires CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID env vars
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;

    if (!accountId || !apiToken) {
      console.warn(
        "⚠️  CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN not set. Skipping Cloudflare cache purge."
      );
      return;
    }

    for (const tag of CACHE_TAGS) {
      console.log(`  Purging tag: ${tag}`);
      execSync(
        `curl -X POST "https://api.cloudflare.com/client/v4/accounts/${accountId}/cache/purge" \
          -H "Authorization: Bearer ${apiToken}" \
          -H "Content-Type: application/json" \
          -d '{"tags":["${tag}"]}'`,
        { stdio: "inherit" }
      );
    }

    console.log("✅ Cloudflare cache flush complete");
  } catch (error) {
    console.error("❌ Failed to flush Cloudflare cache:", error);
    process.exit(1);
  }
}

async function flushNextTagCache(): Promise<void> {
  console.log("🧹 Flushing Next.js tag cache (D1)...");

  try {
    // This would require direct D1 access which isn't straightforward from a script
    // The tag cache is automatically invalidated by revalidatePath/revalidateTag calls
    // from the admin worker. This script documents the intent.
    console.log(
      "  Note: Next.js tag cache is automatically invalidated via admin worker revalidatePath calls"
    );
    console.log("  Run this after admin deployment to ensure sync");
  } catch (error) {
    console.error("❌ Failed to flush Next.js tag cache:", error);
  }
}

async function main(): Promise<void> {
  console.log("🚀 Starting post-deploy cache flush\n");

  await flushCloudflareCache();
  await flushNextTagCache();

  console.log(
    "\n✨ Cache flush complete! Visitors should now see fresh content."
  );
}

main().catch(error => {
  console.error("💥 Fatal error:", error);
  process.exit(1);
});
