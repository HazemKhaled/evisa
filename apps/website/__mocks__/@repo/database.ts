/**
 * Mock for @repo/database
 * This prevents the actual database module from loading in tests,
 * avoiding issues with Next.js server APIs and database initialization
 */

export const getDb = jest.fn();

/**
 * Mirrors the real helper: a D1 binding on `globalThis.DB` means the
 * database is configured. Tests set or delete that binding.
 */
export function isDatabaseConfigured(): boolean {
  return Boolean((globalThis as { DB?: unknown }).DB);
}
export const eq = jest.fn((col: unknown, val: unknown) => ({
  condition: "eq",
  col,
  val,
}));
export const isNull = jest.fn((col: unknown) => ({ condition: "isNull", col }));
export const isNotNull = jest.fn((col: unknown) => ({
  condition: "isNotNull",
  col,
}));
export const like = jest.fn((col: unknown, val: unknown) => ({
  condition: "like",
  col,
  val,
}));
export const and = jest.fn((...args: readonly unknown[]) => ({
  condition: "and",
  args,
}));
export const or = jest.fn((...args: readonly unknown[]) => ({
  condition: "or",
  args,
}));
export const inArray = jest.fn((col: unknown, vals: readonly unknown[]) => ({
  condition: "inArray",
  col,
  vals,
}));
export const exists = jest.fn((subquery: unknown) => ({
  condition: "exists",
  subquery,
}));
export const count = jest.fn(() => ({ count: 0 }));
export const avg = jest.fn((col: unknown) => ({ condition: "avg", col }));
export const min = jest.fn((col: unknown) => ({ condition: "min", col }));
export const max = jest.fn((col: unknown) => ({ condition: "max", col }));
export const gte = jest.fn((col: unknown, val: unknown) => ({
  condition: "gte",
  col,
  val,
}));
export const desc = jest.fn((col: unknown) => ({ order: "desc", col }));
export const asc = jest.fn((col: unknown) => ({ order: "asc", col }));
export const sql = Object.assign(
  jest.fn((_strings: TemplateStringsArray, ..._values: readonly unknown[]) => ({
    sql: true,
  })),
  {
    join: (
      chunks: readonly unknown[],
      separator?: unknown
    ): { sql: true; chunks: readonly unknown[]; separator?: unknown } => ({
      sql: true,
      chunks,
      separator,
    }),
  }
);

// Export table references as mocks
export const countries = {
  code: "code",
  name: "name",
  isActive: "isActive",
  deletedAt: "deletedAt",
};
export const countriesI18n = {
  countryCode: "countryCode",
  locale: "locale",
  name: "name",
};
export const visaTypes = {
  destinationCode: "destinationCode",
  id: "id",
  isActive: "isActive",
};
export const visaTypesI18n = {
  visaTypeId: "visaTypeId",
  locale: "locale",
  name: "name",
};
export const visaEligibility = {
  destinationCode: "destinationCode",
  passportCode: "passportCode",
  eligibilityStatus: "status",
  isActive: "isActive",
  deletedAt: "deletedAt",
};
export const visaEligibilityI18n = {
  visaEligibilityId: "visaEligibilityId",
  locale: "locale",
  notes: "notes",
};
export const blogPosts = { id: "id", slug: "slug" };
export const blogPostsI18n = { postId: "postId", locale: "locale" };
export const blogPostTags = { postId: "postId", tagId: "tagId" };
export const blogTags = { id: "id", slug: "slug", name: "name" };
export const blogTagsI18n = { tagId: "tagId", locale: "locale", name: "name" };

export {
  chunkForD1,
  D1_MAX_BOUND_PARAMETERS,
  D1_SAFE_IN_CHUNK_SIZE,
  forEachChunk,
  rowsPerD1Statement,
  selectInChunks,
} from "@repo/d1-bound-parameters";
