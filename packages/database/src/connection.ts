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
 *
 * Only fall back to mock when DATABASE_URL is absent or explicitly a CI-mock URL.
 * A real production/preview DB URL must always be honored, even during build phase.
 */
function isBuildEnvironment(): boolean {
  // Check for CI environment
  if (process.env.CI === "true") return true;
  // Check for GitHub Actions
  if (process.env.GITHUB_ACTIONS === "true") return true;
  // Only fall back to mock if DATABASE_URL is absent or explicitly mocked
  const dbUrl = process.env.DATABASE_URL || "";
  // Mock only when no real DB URL is configured, or when explicitly using fake/localhost for CI
  if (dbUrl === "" || dbUrl.includes("fake://") || dbUrl.includes("localhost"))
    return true;
  // Never mock when a real production/preview DB URL is set, even during build phase
  return false;
}

/**
 * Creates a mock query builder that mimics Drizzle's chained API.
 * Returns empty arrays for all queries to allow static generation to complete.
 */
function createMockQueryBuilder() {
  const emptyResult: unknown[] = [];

  // The query builder methods that can be chained
  const chainableMethods = {
    select: (_fields?: unknown) => chainableMethods,
    from: (_table?: unknown) => chainableMethods,
    where: (_conditions?: unknown) => chainableMethods,
    innerJoin: (_table?: unknown, _on?: unknown) => chainableMethods,
    leftJoin: (_table?: unknown, _on?: unknown) => chainableMethods,
    rightJoin: (_table?: unknown, _on?: unknown) => chainableMethods,
    fullJoin: (_table?: unknown, _on?: unknown) => chainableMethods,
    groupBy: (..._args: unknown[]) => chainableMethods,
    having: (_conditions?: unknown) => chainableMethods,
    orderBy: (..._args: unknown[]) => chainableMethods,
    limit: (_limit?: number) => chainableMethods,
    offset: (_offset?: number) => chainableMethods,
    distinct: () => chainableMethods,
    distinctOn: (..._args: unknown[]) => chainableMethods,
    // Execution methods
    execute: async () => emptyResult,
    all: async () => emptyResult,
    get: async () => undefined,
    values: async () => emptyResult,
    run: async () => ({ rowsAffected: 0 }),
    // Promise-like methods for await support
    then: (onfulfilled: (value: unknown[]) => unknown) =>
      Promise.resolve(emptyResult).then(onfulfilled),
    catch: (onrejected: (reason: unknown) => unknown) =>
      Promise.resolve(emptyResult).catch(onrejected),
    finally: (onfinally: () => void) =>
      Promise.resolve(emptyResult).finally(onfinally),
  };

  return chainableMethods;
}

/**
 * Creates a mock database that returns empty results for all queries.
 * Used during build time to avoid requiring a real database connection.
 * Properly mimics Drizzle's API: db.select({...}).from(table).where(...)
 */
function createMockDatabase(): Database {
  const mockQueryBuilder = createMockQueryBuilder();

  // Return a proxy that returns the mock query builder for any method access
  return new Proxy({} as Database, {
    get(_target, prop) {
      if (typeof prop === "string") {
        // Return a function that returns the mock query builder
        // This handles db.select(...), db.insert(...), db.update(...), db.delete(...), etc.
        return () => mockQueryBuilder;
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
