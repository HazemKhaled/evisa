import type { D1Database } from "@cloudflare/workers-types";
import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";

import * as schema from "./schema";

export type Database = DrizzleD1Database<typeof schema>;

interface CloudflareContextModule {
  getCloudflareContext: () => { env?: { DB?: D1Database } };
}

declare function require(moduleName: string): unknown;

let dbInstance: Database | null = null;
let boundDatabase: D1Database | null = null;

/**
 * Resolve the application D1 binding.
 *
 * Order: explicit argument, `globalThis.DB`, then the OpenNext request
 * context (`env.DB`). Returns undefined during `next build`, unit tests, and
 * any other process that is not serving a Worker request.
 */
export function resolveD1Binding(d1?: D1Database): D1Database | undefined {
  if (d1) {
    return d1;
  }

  const globalBinding = (globalThis as { DB?: D1Database }).DB;
  if (globalBinding) {
    return globalBinding;
  }

  try {
    const loaded = require("@opennextjs/cloudflare") as CloudflareContextModule;
    return loaded.getCloudflareContext().env?.DB;
  } catch {
    return undefined;
  }
}

/**
 * True when a real D1 binding is available for this call.
 * Build and CI have no binding, so pages treat database failures as a miss.
 */
export function isDatabaseConfigured(): boolean {
  return resolveD1Binding() !== undefined;
}

/**
 * Creates a mock query builder that mimics Drizzle's chained API.
 * Returns empty arrays for all queries so static generation can finish
 * without a Worker binding.
 */
function createMockQueryBuilder() {
  const emptyResult: unknown[] = [];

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
    returning: () => chainableMethods,
    onConflictDoUpdate: () => chainableMethods,
    onConflictDoNothing: () => chainableMethods,
    execute: async () => emptyResult,
    all: async () => emptyResult,
    get: async () => undefined,
    values: () => chainableMethods,
    run: async () => ({ rowsAffected: 0 }),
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
 * Mock database used when no D1 binding exists (OpenNext build, unit tests).
 */
function createMockDatabase(): Database {
  const mockQueryBuilder = createMockQueryBuilder();

  return new Proxy({} as Database, {
    get(_target, prop) {
      if (typeof prop === "string") {
        return () => mockQueryBuilder;
      }
      return undefined;
    },
  }) as Database;
}

/**
 * Drizzle database backed by the Cloudflare D1 `DB` binding.
 *
 * When the binding is missing, returns an empty mock so builds and tests
 * can render without a Worker. Call `isDatabaseConfigured()` to tell a real
 * binding apart from that mock.
 *
 * @param d1 - Optional D1 binding. Request handlers can pass `env.DB`.
 */
export function getDb(d1?: D1Database): Database {
  const binding = resolveD1Binding(d1);
  if (!binding) {
    return createMockDatabase();
  }

  if (!dbInstance || boundDatabase !== binding) {
    dbInstance = drizzle(binding, { schema });
    boundDatabase = binding;
  }

  return dbInstance;
}

/**
 * Drop the cached Drizzle instance. Tests use this when the binding changes.
 */
export function resetDb(): void {
  dbInstance = null;
  boundDatabase = null;
}

export * from "./schema";
export { schema };
