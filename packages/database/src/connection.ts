import type { D1Database } from "@cloudflare/workers-types";
import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";

import * as schema from "./schema";

// Types for our database instances
export type Database = DrizzleD1Database<typeof schema>;

// Singleton instance
let dbInstance: Database | null = null;

/**
 * Get D1 database connection with singleton caching for optimization
 *
 * This function provides a singleton D1 database connection that works in Cloudflare Workers.
 *
 * @param d1 - Optional D1Database binding. If not provided, uses globalThis.DB
 * @returns Database - A singleton Drizzle database instance with D1 driver
 *
 * @throws {Error} When D1 binding is not available
 *
 * @note This function is synchronous and does not need to be awaited
 * @note Uses drizzle-orm/d1 driver for Cloudflare Workers compatibility
 */
export function getDb(d1?: D1Database): Database {
  if (!dbInstance) {
    const database = d1 ?? (globalThis as { DB?: D1Database }).DB;
    if (!database) {
      throw new Error(
        "D1 database binding is not available. Please configure your Cloudflare D1 database."
      );
    }
    dbInstance = drizzle(database, { schema });
  }
  return dbInstance;
}

// Export schema for external use
export * from "./schema";
export { schema };
