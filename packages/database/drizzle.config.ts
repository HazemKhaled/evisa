import type { Config } from "drizzle-kit";

/**
 * Drizzle Kit configuration for the SQLite schema applied to Cloudflare D1.
 *
 * `pnpm db:generate` writes SQL into `./drizzle`. Apply that directory with
 * Wrangler (`db:migrate:local` / `db:migrate:remote`) against the `DB`
 * binding in `apps/website/wrangler.jsonc`. Drizzle Kit does not talk to D1
 * directly, so this file has no database URL.
 */
export default {
  schema: "./src/schema/*",
  out: "./drizzle",
  dialect: "sqlite",
} satisfies Config;
