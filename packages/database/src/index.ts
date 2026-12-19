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

// Export the visa eligibility ingestion job
export * from "./eligibility-status";
export * from "./scripts/ingest-visa-eligibility";

// Export types
export type { Database } from "./connection";
export {
  chunkForD1,
  D1_MAX_BOUND_PARAMETERS,
  D1_SAFE_IN_CHUNK_SIZE,
  forEachChunk,
  rowsPerD1Statement,
  selectInChunks,
} from "./d1-bound-parameters";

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
