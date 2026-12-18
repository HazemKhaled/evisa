/**
 * Cloudflare D1 rejects any statement with more than 100 bound parameters.
 * `inArray(...)` items and every other placeholder in the same statement
 * (locale, status filters, booleans, limits) all count toward that cap.
 */

/** Hard limit enforced by D1. */
export const D1_MAX_BOUND_PARAMETERS = 100;

/**
 * Values per `IN (...)` chunk. Leaves 20 slots for the rest of the statement
 * so a chunk never pushes the total over {@link D1_MAX_BOUND_PARAMETERS}.
 */
export const D1_SAFE_IN_CHUNK_SIZE = 80;

/**
 * Split `values` into chunks of `chunkSize`.
 * Empty input returns an empty list. Chunk order matches the input order.
 */
export function chunkForD1<T>(
  values: readonly T[],
  chunkSize: number = D1_SAFE_IN_CHUNK_SIZE
): T[][] {
  assertChunkSize(chunkSize);
  if (values.length === 0) {
    return [];
  }

  const chunks: T[][] = [];
  for (let index = 0; index < values.length; index += chunkSize) {
    chunks.push(values.slice(index, index + chunkSize));
  }
  return chunks;
}

/**
 * How many rows fit in one statement when each row binds `boundParametersPerRow`
 * placeholders, staying inside the safe budget of {@link D1_SAFE_IN_CHUNK_SIZE}.
 */
export function rowsPerD1Statement(boundParametersPerRow: number): number {
  if (!Number.isInteger(boundParametersPerRow) || boundParametersPerRow < 1) {
    throw new Error(
      `boundParametersPerRow must be a positive integer, received ${boundParametersPerRow}`
    );
  }
  if (boundParametersPerRow > D1_SAFE_IN_CHUNK_SIZE) {
    throw new Error(
      `A single row binds ${boundParametersPerRow} parameters, above the safe D1 budget of ${D1_SAFE_IN_CHUNK_SIZE}`
    );
  }
  return Math.floor(D1_SAFE_IN_CHUNK_SIZE / boundParametersPerRow);
}

/**
 * Run `query` once per chunk and concatenate the rows.
 * Chunks run together. Result order is chunk order, then each query's own order.
 * An empty list does not call `query`.
 */
export async function selectInChunks<TValue, TRow>(
  values: readonly TValue[],
  query: (chunk: TValue[]) => Promise<readonly TRow[]>,
  chunkSize: number = D1_SAFE_IN_CHUNK_SIZE
): Promise<TRow[]> {
  const chunks = chunkForD1(values, chunkSize);
  if (chunks.length === 0) {
    return [];
  }

  const parts = await Promise.all(chunks.map(chunk => query(chunk)));
  const rows: TRow[] = [];
  for (const part of parts) {
    rows.push(...part);
  }
  return rows;
}

/**
 * Run `task` once per chunk. Used for inserts and updates whose `IN` list or
 * row batch would otherwise exceed D1's bound-parameter limit.
 * An empty list does not call `task`.
 */
export async function forEachChunk<TValue>(
  values: readonly TValue[],
  task: (chunk: TValue[]) => Promise<unknown>,
  chunkSize: number = D1_SAFE_IN_CHUNK_SIZE
): Promise<void> {
  const chunks = chunkForD1(values, chunkSize);
  await Promise.all(chunks.map(chunk => task(chunk)));
}

function assertChunkSize(chunkSize: number): void {
  if (
    !Number.isInteger(chunkSize) ||
    chunkSize < 1 ||
    chunkSize > D1_MAX_BOUND_PARAMETERS
  ) {
    throw new Error(
      `D1 chunk size must be an integer from 1 to ${D1_MAX_BOUND_PARAMETERS}, received ${chunkSize}`
    );
  }
}
