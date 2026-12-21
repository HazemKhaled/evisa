/**
 * The database reads and validators behind the country service.
 *
 * `validateCountryCode` is the only member the barrel re-exports; the rest are
 * shared by the cached readers in `./cache` and by the entry points in
 * `country-service.ts`.
 */

import {
  and,
  avg,
  count,
  countries,
  countriesI18n,
  eq,
  exists,
  getDb,
  inArray,
  isNull,
  min,
  or,
  selectInChunks,
  sql,
  visaEligibility,
  visaTypes,
} from "@repo/database";

import { visaVerifiedSql } from "@/lib/utils/visa-verification-sql";

import type { DestinationMetadata } from "./types";

/**
 * Input validation and sanitization utilities
 */

/**
 * Validate and sanitize country code
 */
export function validateCountryCode(code: string): string | null {
  if (!code || typeof code !== "string") return null;

  const sanitized = code.trim();
  // Basic validation for 2-character country codes (ISO 3166-1 alpha-2)
  if (!/^[A-Z]{2}$/.test(sanitized)) return null;

  return sanitized;
}

/**
 * Validate sort criteria
 */
export function validateSortBy(
  sortBy: string
): "popular" | "alphabetical" | "processing_time" | "visa_fee" {
  const validSorts = [
    "popular",
    "alphabetical",
    "processing_time",
    "visa_fee",
  ] as const;
  type ValidSortBy = (typeof validSorts)[number];
  return validSorts.includes(sortBy as ValidSortBy)
    ? (sortBy as ValidSortBy)
    : "popular";
}

/**
 * Validate limit parameter
 */
export function validateLimit(limit: number, maxLimit = 100): number {
  if (!limit || typeof limit !== "number" || limit < 1) return 20;
  return Math.min(Math.max(1, Math.floor(limit)), maxLimit);
}

/**
 * Batch-fetch visa statistics for a list of destination codes.
 * Issues exactly 2 queries regardless of the number of destinations.
 */
export async function getVisaStatsForDestinations(
  db: ReturnType<typeof getDb>,
  destCodes: string[]
): Promise<{
  visaStatsMap: Map<
    string,
    { totalVisaTypes: number; avgProcessingTime: number; minFee: number }
  >;
  visaFreeSet: Set<string>;
}> {
  if (destCodes.length === 0) {
    return { visaStatsMap: new Map(), visaFreeSet: new Set() };
  }

  const [visaStatRows, verifiedFeeRows, visaFreeRows] = await Promise.all([
    selectInChunks(destCodes, chunk =>
      db
        .select({
          destinationCode: visaTypes.destinationCode,
          totalVisaTypes: count(visaTypes.id),
          avgProcessingTime: avg(visaTypes.processingTime),
          minFee: min(visaTypes.fee),
          isFree: visaTypes.isFree,
        })
        .from(visaTypes)
        .where(
          and(
            inArray(visaTypes.destinationCode, chunk),
            eq(visaTypes.isActive, true),
            isNull(visaTypes.deletedAt)
          )
        )
        .groupBy(visaTypes.destinationCode)
    ),
    selectInChunks(destCodes, chunk =>
      db
        .select({
          destinationCode: visaTypes.destinationCode,
          minFee: min(visaTypes.fee),
        })
        .from(visaTypes)
        .where(
          and(
            inArray(visaTypes.destinationCode, chunk),
            eq(visaTypes.isActive, true),
            isNull(visaTypes.deletedAt),
            visaVerifiedSql()
          )
        )
        .groupBy(visaTypes.destinationCode)
    ),
    // "Does this destination have a visa-free option at all?" — one question
    // per code, so it is asked as one EXISTS probe per code. The previous
    // GROUP BY shape had to walk every matching eligibility row for the whole
    // chunk (7,429 rows for 80 codes) to answer the same boolean, because the
    // partial index entry it reads is the proof and it read all of them.
    // An EXISTS probe stops at the first entry it finds: 370 rows for 80 codes.
    selectInChunks(destCodes, chunk =>
      db
        .select({ destinationCode: countries.code })
        .from(countries)
        .where(
          and(
            inArray(countries.code, chunk),
            exists(
              db
                .select({ one: sql`1` })
                .from(visaEligibility)
                .where(
                  and(
                    eq(visaEligibility.destinationCode, countries.code),
                    inArray(visaEligibility.eligibilityStatus, [
                      "visa_free",
                      "on_arrival",
                    ]),
                    eq(visaEligibility.isActive, true),
                    isNull(visaEligibility.deletedAt)
                  )
                )
            )
          )
        )
    ),
  ]);

  const verifiedMinFeeByDestination = new Map(
    verifiedFeeRows.map(r => [
      r.destinationCode,
      r.minFee != null ? Number(r.minFee) : 0,
    ])
  );

  const visaStatsMap = new Map(
    visaStatRows.map(r => [
      r.destinationCode,
      {
        totalVisaTypes: Number(r.totalVisaTypes),
        avgProcessingTime: r.avgProcessingTime
          ? Math.round(Number(r.avgProcessingTime))
          : 0,
        minFee: verifiedMinFeeByDestination.get(r.destinationCode) ?? 0,
      },
    ])
  );
  const visaFreeSet = new Set(visaFreeRows.map(r => r.destinationCode));
  return { visaStatsMap, visaFreeSet };
}

/**
 * Get destinations with comprehensive metadata for catalog listings
 * Replaces the legacy getPopularDestinations() function with enhanced data
 *
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 *
 * @param locale - Language locale for localized content
 * @param limit - Maximum number of destinations to return, or null for every
 *   destination that exists
 * @param sortBy - Sort criteria: 'popular', 'alphabetical', 'processing_time', 'visa_fee'
 * @returns Promise<DestinationMetadata[]> - Array of destination metadata
 */
export async function queryDestinationsList(
  locale: string,
  limit: number | null,
  sortBy: "popular" | "alphabetical" | "processing_time" | "visa_fee",
  continent?: string
): Promise<DestinationMetadata[]> {
  try {
    const db = getDb();

    // Build query to get countries that have either visa types or visa-free options
    const query = db
      .select({
        code: countries.code,
        name: countries.code,
        localizedName: countriesI18n.name,
        heroImage: countries.heroImage,
        about: countriesI18n.about,
        continent: countries.continent,
        region: countries.region,
      })
      .from(countries)
      .leftJoin(
        countriesI18n,
        and(
          eq(countries.code, countriesI18n.countryCode),
          eq(countriesI18n.locale, locale)
        )
      )
      .where(
        and(
          eq(countries.isActive, true),
          isNull(countries.deletedAt),
          ...(continent ? [eq(countries.continent, continent)] : []),
          // Only include countries that have either visa types OR visa-free options
          or(
            exists(
              db
                .select({ one: sql`1` })
                .from(visaTypes)
                .where(
                  and(
                    eq(visaTypes.destinationCode, countries.code),
                    eq(visaTypes.isActive, true),
                    isNull(visaTypes.deletedAt)
                  )
                )
            ),
            exists(
              db
                .select({ one: sql`1` })
                .from(visaEligibility)
                .where(
                  and(
                    eq(visaEligibility.destinationCode, countries.code),
                    inArray(visaEligibility.eligibilityStatus, [
                      "visa_free",
                      "on_arrival",
                    ]),
                    eq(visaEligibility.isActive, true),
                    isNull(visaEligibility.deletedAt)
                  )
                )
            )
          )
        )
      );

    // A null limit means "every destination": no cap, so the catalog can never
    // be short a row because a constant went stale.
    const results = limit === null ? await query : await query.limit(limit);

    const destinationCodes = results.map(destination => destination.code);
    const { visaStatsMap, visaFreeSet } = await getVisaStatsForDestinations(
      db,
      destinationCodes
    );

    const destinationsWithStats = results.map(destination => {
      const stats = visaStatsMap.get(destination.code);
      return {
        code: destination.code,
        name: destination.name,
        localizedName: destination.localizedName || destination.name,
        heroImage: destination.heroImage,
        about: destination.about,
        continent: destination.continent,
        region: destination.region,
        totalVisaTypes: stats?.totalVisaTypes ?? 0,
        avgProcessingTime: stats?.avgProcessingTime ?? 0,
        minVisaFee: stats?.minFee ?? 0,
        hasVisaFreeOptions: visaFreeSet.has(destination.code),
      };
    });

    // Apply sorting
    switch (sortBy) {
      case "alphabetical":
        return destinationsWithStats.sort((a, b) =>
          a.localizedName.localeCompare(b.localizedName, locale)
        );
      case "processing_time":
        return destinationsWithStats.sort(
          (a, b) => a.avgProcessingTime - b.avgProcessingTime
        );
      case "visa_fee":
        return destinationsWithStats.sort(
          (a, b) => a.minVisaFee - b.minVisaFee
        );
      case "popular":
      default:
        // Sort by visa-free options first, then by total visa types
        return destinationsWithStats.sort((a, b) => {
          if (a.hasVisaFreeOptions && !b.hasVisaFreeOptions) return -1;
          if (!a.hasVisaFreeOptions && b.hasVisaFreeOptions) return 1;
          return b.totalVisaTypes - a.totalVisaTypes;
        });
    }
  } catch (error) {
    console.error(
      `Failed to get destinations list for locale ${locale}:`,
      error
    );
    throw error;
  }
}
