/**
 * Database Index
 *
 * Central exports for database connections, schemas, and utilities
 */

// Export database connections
export {
  getDb,
  isDatabaseConfigured,
  resetDb,
  resolveD1Binding,
} from "./connection";

// Export default database connection as 'db' for convenience
export { getDb as db } from "./connection";

// Export schemas
export * from "./schema";

// Export passport-index sync script utilities
export * from "./scripts/sync-passport-index";

// Export types
export type { Database } from "./connection";

// Re-export common drizzle-orm utilities
export {
  and,
  asc,
  avg,
  count,
  desc,
  eq,
  exists,
  gte,
  inArray,
  isNotNull,
  isNull,
  like,
  min,
  or,
  sql,
} from "drizzle-orm";
