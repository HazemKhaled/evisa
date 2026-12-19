/**
 * CLI entry for the visa eligibility ingestion.
 *
 * Kept out of `ingest-visa-eligibility.ts` so the Next.js bundle never traces
 * Wrangler. Run with `pnpm --filter @repo/database db:ingest-visa-eligibility`.
 */

import type { D1Database } from "@cloudflare/workers-types";

import { runVisaEligibilityIngest } from "./ingest-visa-eligibility";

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
    entryScript.endsWith("ingest-visa-eligibility.cli.ts") ||
    entryScript.endsWith("ingest-visa-eligibility.cli.js")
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
        const summary = await runVisaEligibilityIngest({ d1: binding });
        console.info("Ingest summary:", JSON.stringify(summary, null, 2));
      } finally {
        await platform.dispose();
      }
    })
    .catch((error: unknown) => {
      console.error("Failed to ingest visa eligibility:", error);
      process.exitCode = 1;
    });
}
