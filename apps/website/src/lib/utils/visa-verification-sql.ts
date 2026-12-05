import { and, isNotNull, sql, visaTypes } from "@repo/database";

/**
 * Drizzle predicate for the verified-record gate used by sitemap + fee stats.
 * Kept separate from the pure JS helper so unit tests don't need a DB mock.
 */
export function visaVerifiedSql() {
  return and(
    isNotNull(visaTypes.sourceUrl),
    sql`length(trim(${visaTypes.sourceUrl})) > 0`,
    isNotNull(visaTypes.lastVerifiedAt),
    isNotNull(visaTypes.requirements),
    sql`json_typeof(${visaTypes.requirements}) = 'array'`,
    sql`json_array_length(${visaTypes.requirements}) >= 1`
  );
}
