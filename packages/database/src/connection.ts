import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";

import * as schema from "./schema";

// Configure Neon for edge environments
neonConfig.poolQueryViaFetch = true;

// Types for our database instances
export type Database = NeonHttpDatabase<typeof schema>;

// Singleton instance
let dbInstance: Database | null = null;

/**
 * Detects if we're running in a build/CI environment where a real database
 * connection is not available or should not be used.
 */
function isBuildEnvironment(): boolean {
  // Check for CI environment
  if (process.env.CI === "true") return true;
  // Check for GitHub Actions
  if (process.env.GITHUB_ACTIONS === "true") return true;
  // Check for Next.js build phase
  if (process.env.NEXT_PHASE === "phase-production-build") return true;
  // Check for fake/test database URL patterns
  const dbUrl = process.env.DATABASE_URL || "";
  if (dbUrl.includes("fake") || dbUrl.includes("localhost")) return true;
  return false;
}

/**
 * Creates a mock database that returns empty results for all queries.
 * Used during build time to avoid requiring a real database connection.
 */
function createMockDatabase(): Database {
  // Create a mock that returns empty arrays for any query
  const mockQueryResult = {
    execute: async () => [],
    all: async () => [],
    get: async () => undefined,
    values: async () => [],
    run: async () => ({ rowsAffected: 0 }),
  };

  // Return a proxy that returns empty results for any method call
  return new Proxy({} as Database, {
    get(_target, prop) {
      // Return a function that returns empty results for any query method
      if (typeof prop === "string") {
        return async () => mockQueryResult;
      }
      return undefined;
    },
  }) as Database;
}

/**
 * Get Neon database connection with singleton caching for optimization
 *
 * This function provides a singleton Neon database connection that works in both
 * development and production environments, including edge runtime.
 * During build/CI, it returns a mock database to avoid requiring a real connection.
 *
 * @returns Database - A singleton Drizzle database instance with Neon HTTP driver
 *
 * @throws {Error} When DATABASE_URL is not configured (in non-build environments)
 *
 * @note This function is synchronous and does not need to be awaited
 * @note Uses neon-http driver for edge compatibility
 * @note Connection pooling is configured via neonConfig.poolQueryViaFetch
 */
export function getDb(): Database {
  if (!dbInstance) {
    // In build/CI environments, return a mock database to avoid connection errors
    if (isBuildEnvironment()) {
      dbInstance = createMockDatabase();
      return dbInstance;
    }

    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error(
        "DATABASE_URL is not set. Please configure your Neon database connection."
      );
    }
    const sql = neon(databaseUrl);
    dbInstance = drizzle(sql, { schema });
  }
  return dbInstance;
}

// Export schema for external use
export * from "./schema";
export { schema };
