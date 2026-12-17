import type { Config } from "drizzle-kit";

/**
 * Drizzle Kit Configuration
 *
 * This configuration is used for:
 * - Generating migrations
 * - Pushing schema changes
 * - Running Drizzle Studio
 *
 * Note: Schema uses pg-core imports, but dialect is set to "sqlite"
 * for Cloudflare D1 compatibility.
 */
export default {
  schema: "./src/schema/*",
  out: "./drizzle",
  dialect: "sqlite",
} satisfies Config;
