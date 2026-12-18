/**
 * CLI entry for the passport-index sync.
 *
 * Kept out of `sync-passport-index.ts` so the Next.js bundle never traces
 * Wrangler. Run with `pnpm --filter @repo/database db:sync-passport-index`.
 */

import type { D1Database } from "@cloudflare/workers-types";

import { syncPassportIndex } from "./sync-passport-index";

interface D1Platform {
  env: { DB?: D1Database };
  dispose: () => Promise<void>;
}

function isDirectExecution(): boolean {
  const entryScript = process.argv[1];
  if (!entryScript) {
    return false;
  }
  return (
    entryScript.endsWith("sync-passport-index.cli.ts") ||
    entryScript.endsWith("sync-passport-index.cli.js")
  );
}

/**
 * Load the `DB` binding from the website Wrangler config.
 * `D1_REMOTE=false` uses local D1; any other value targets the remote database.
 */
async function loadD1FromWrangler(): Promise<D1Platform> {
  const { getPlatformProxy } = await import("wrangler");
  const configPath = `${process.cwd()}/../../apps/website/wrangler.jsonc`;
  const proxy = await getPlatformProxy({
    configPath,
    remoteBindings: process.env.D1_REMOTE !== "false",
  });
  return proxy as D1Platform;
}

if (isDirectExecution()) {
  loadD1FromWrangler()
    .then(async platform => {
      try {
        const binding = platform.env.DB;
        if (!binding) {
          throw new Error(
            "Wrangler config has no DB binding. Check apps/website/wrangler.jsonc."
          );
        }
        const summary = await syncPassportIndex({ d1: binding });
        console.info("Sync summary:", JSON.stringify(summary, null, 2));
      } finally {
        await platform.dispose();
      }
    })
    .catch((error: unknown) => {
      console.error("Failed to sync passport index dataset:", error);
      process.exitCode = 1;
    });
}
