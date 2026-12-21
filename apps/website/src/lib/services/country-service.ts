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
  isNotNull,
  isNull,
  min,
  or,
  selectInChunks,
  sql,
  visaEligibility,
  visaTypes,
  visaTypesI18n,
} from "@repo/database";
import { unstable_cache } from "next/cache";

import { cacheEntry } from "@/lib/cache/keys";
import { formatVisaTypeLabel } from "@/lib/utils/visa-type-utils";
import { visaVerifiedSql } from "@/lib/utils/visa-verification-sql";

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
function validateSortBy(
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
function validateLimit(limit: number, maxLimit = 100): number {
  if (!limit || typeof limit !== "number" || limit < 1) return 20;
  return Math.min(Math.max(1, Math.floor(limit)), maxLimit);
}

/**
 * Batch-fetch visa statistics for a list of destination codes.
 * Issues exactly 2 queries regardless of the number of destinations.
 */
async function getVisaStatsForDestinations(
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
 * Service for country-related database operations
 * Provides testable, reusable database query abstractions
 */

export interface Country {
  code: string;
  name: string;
}

export interface CountryWithI18n extends Country {
  localizedName: string;
  heroImage: string | null;
  about: string | null;
}

/**
 * Enhanced destination interface with visa type relationships
 */
export interface DestinationWithVisaTypes extends CountryWithI18n {
  visaTypes: VisaTypeInfo[];
  totalVisaTypes: number;
  hasVisaFreeEntry: boolean;
  hasVisaOnArrival: boolean;
  continent?: string;
  region?: string | null;
}

/**
 * Visa type information for destinations
 */
export interface VisaTypeInfo {
  id: number;
  type: string;
  name: string;
  duration: number | null;
  fee: number | null;
  currency: string;
  processingTime: number | null;
  maxStay: number | null;
  requiresInterview: boolean;
  isMultiEntry: boolean;
  documents: string[] | null;
  requirements: string[] | null;
  isFree: boolean;
}

/**
 * Destination metadata for catalog listings
 */
export interface DestinationMetadata {
  code: string;
  name: string;
  localizedName: string;
  heroImage: string | null;
  about: string | null;
  continent: string;
  region: string | null;
  totalVisaTypes: number;
  avgProcessingTime: number;
  minVisaFee: number;
  hasVisaFreeOptions: boolean;
}

export interface PaginatedDestinationsResponse {
  destinations: DestinationMetadata[];
  total: number;
  hasMore: boolean;
  currentPage: number;
  totalPages: number;
}

/**
 * Get country names for multiple country codes and locale from database
 * Optimized to use a single query instead of multiple individual queries
 */
export async function getCountryNames(
  countryCodes: string[],
  locale: string
): Promise<string[]> {
  if (countryCodes.length === 0) {
    return [];
  }

  try {
    const db = getDb();

    // One query per D1-safe chunk of country codes.
    const results = await selectInChunks(countryCodes, chunk =>
      db
        .select({
          code: countries.code,
          name: countriesI18n.name,
        })
        .from(countries)
        .innerJoin(countriesI18n, eq(countries.code, countriesI18n.countryCode))
        .where(
          and(eq(countriesI18n.locale, locale), inArray(countries.code, chunk))
        )
    );

    // Create a map for quick lookups
    const countryMap = new Map<string, string>();
    results.forEach(result => {
      if (result.code && result.name) {
        countryMap.set(result.code, result.name);
      }
    });

    // Return names in the same order as input codes, with fallback to code if not found
    return countryCodes.map(code => countryMap.get(code) || code);
  } catch (error) {
    console.warn(
      `Failed to get country names for ${countryCodes.join(", ")} (${locale}):`,
      error
    );
    return countryCodes; // Fallback to codes if queries fail
  }
}
/**
 * Get all countries for a specific locale
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getAllCountries(
  locale: string
): Promise<CountryWithI18n[]> {
  const cachedFn = unstable_cache(
    async (): Promise<CountryWithI18n[]> => {
      try {
        const db = getDb();

        const results = await db
          .select({
            code: countries.code,
            name: countries.code, // Use code as fallback name since countries table doesn't have name field
            heroImage: countries.heroImage,
            localizedName: countriesI18n.name,
            about: countriesI18n.about,
          })
          .from(countries)
          .leftJoin(
            countriesI18n,
            and(
              eq(countries.code, countriesI18n.countryCode),
              eq(countriesI18n.locale, locale)
            )
          )
          .where(isNull(countries.deletedAt));

        return results.map(result => ({
          code: result.code,
          name: result.name,
          heroImage: result.heroImage,
          localizedName: result.localizedName || result.name,
          about: result.about,
        }));
      } catch (error) {
        console.warn(
          `Failed to get all countries for locale ${locale}:`,
          error
        );
        throw error;
      }
    },
    ...cacheEntry.allCountries(locale)
  );

  return cachedFn();
}

/**
 * Get country by code
 */
export async function getCountryByCode(
  countryCode: string,
  locale?: string
): Promise<CountryWithI18n | null> {
  try {
    const db = getDb();

    const results = await db
      .select({
        code: countries.code,
        name: countries.code, // Use code as fallback name since countries table doesn't have name field
        heroImage: countries.heroImage,
        localizedName: countriesI18n.name,
        about: countriesI18n.about,
      })
      .from(countries)
      .leftJoin(
        countriesI18n,
        locale
          ? and(
              eq(countries.code, countriesI18n.countryCode),
              eq(countriesI18n.locale, locale)
            )
          : eq(countries.code, countriesI18n.countryCode)
      )
      .where(and(eq(countries.code, countryCode), isNull(countries.deletedAt)))
      .limit(1);

    if (results.length === 0) {
      return null;
    }

    const result = results[0];
    return {
      code: result.code,
      name: result.name,
      heroImage: result.heroImage,
      localizedName: result.localizedName || result.name,
      about: result.about,
    };
  } catch (error) {
    console.warn(`Failed to get country by code ${countryCode}:`, error);
    throw error;
  }
}

/**
 * Search countries by name (for autocomplete/search features)
 */
export async function searchCountries(
  query: string,
  locale: string,
  limit = 10
): Promise<CountryWithI18n[]> {
  if (!query.trim()) {
    return [];
  }

  try {
    const db = getDb();
    const searchTerm = `%${query.toLowerCase()}%`;

    const results = await db
      .select({
        code: countries.code,
        name: countries.code, // Use code as fallback name since countries table doesn't have name field
        heroImage: countries.heroImage,
        localizedName: countriesI18n.name,
        about: countriesI18n.about,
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
          isNull(countries.deletedAt),
          or(
            sql`LOWER(${countriesI18n.name}) LIKE ${searchTerm}`,
            sql`LOWER(${countries.code}) LIKE ${searchTerm}`
          )
        )
      )
      .limit(limit);

    return results.map(result => ({
      code: result.code,
      name: result.name,
      heroImage: result.heroImage,
      localizedName: result.localizedName || result.name,
      about: result.about,
    }));
  } catch (error) {
    console.warn(`Failed to search countries with query "${query}":`, error);
    throw error;
  }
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
async function queryDestinationsList(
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

export async function getDestinationsListWithMetadata(
  locale: string,
  limit = 20,
  sortBy:
    "popular" | "alphabetical" | "processing_time" | "visa_fee" = "popular",
  continent?: string
): Promise<DestinationMetadata[]> {
  const validatedLimit = validateLimit(limit);
  const validatedSortBy = validateSortBy(sortBy);

  const cachedFn = unstable_cache(
    async (): Promise<DestinationMetadata[]> =>
      queryDestinationsList(locale, validatedLimit, validatedSortBy, continent),
    ...cacheEntry.destinations(
      locale,
      validatedLimit.toString(),
      validatedSortBy,
      continent ?? "all"
    )
  );

  return cachedFn();
}

/**
 * Loud safety valve for the destinations catalog.
 *
 * The catalog lists every destination that exists. There is no row cap, so a
 * new country can never leave the grid short. This number is not a limit: if a
 * locale ever returns this many rows it is a bug worth hearing about, and it is
 * logged at error level rather than trimming the list.
 *
 * The read cost stays bounded without a cap: `unstable_cache` gives one read per
 * locale per day whatever the traffic, the query selects only the columns the
 * grid renders, and the destination index added in migration 0005 covers the
 * eligibility branch of the filter. Badges come from one batched stats query
 * for the whole code list, not one query per card.
 */
export const CATALOG_SAFETY_VALVE = 10_000;

/**
 * Every destination the catalog lists, in one cached read.
 *
 * Separate from getDestinationsListWithMetadata so the catalog's uncapped read
 * does not change the default limit for the home page, destination pages and
 * the other callers that only want a handful of destinations.
 */
export async function getCatalogDestinations(
  locale: string
): Promise<DestinationMetadata[]> {
  const cachedFn = unstable_cache(
    async (): Promise<DestinationMetadata[]> => {
      const destinations = await queryDestinationsList(
        locale,
        null,
        "alphabetical"
      );

      if (destinations.length >= CATALOG_SAFETY_VALVE) {
        console.error(
          JSON.stringify({
            type: "catalog_safety_valve",
            locale,
            count: destinations.length,
            ts: new Date().toISOString(),
          })
        );
      }

      return destinations;
    },
    ...cacheEntry.catalogDestinations(locale)
  );

  return cachedFn();
}

/**
 * Get destinations list with metadata, pagination, and filtering support
 *
 * @param locale - Language locale for localized content
 * @param limit - Number of destinations per page
 * @param offset - Number of destinations to skip
 * @param sortBy - Sort criteria: 'popular', 'alphabetical', 'processing_time', 'visa_fee'
 * @param search - Optional search term for destination names
 * @param continent - Optional continent filter
 * @returns Promise<PaginatedDestinationsResponse> - Paginated destinations with metadata
 */
export async function getDestinationsListWithMetadataPaginated(
  locale: string,
  limit = 20,
  offset = 0,
  sortBy?: "popular" | "alphabetical" | "processing_time" | "visa_fee",
  search?: string,
  continent?: string
): Promise<PaginatedDestinationsResponse> {
  const validatedLimit = validateLimit(limit, 500);
  const validatedOffset = Math.max(0, Math.floor(offset));
  const validatedSortBy = validateSortBy(sortBy || "popular");

  const cachedFn = unstable_cache(
    async (): Promise<PaginatedDestinationsResponse> => {
      {
        const db = getDb();

        // Build base where conditions - array of SQL expressions for filtering
        const baseWhereConditions: Parameters<typeof and> = [
          eq(countries.isActive, true),
          isNull(countries.deletedAt),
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
          ),
        ];

        // Add search filter
        if (search?.trim()) {
          const searchTerm = `%${search.trim().toLowerCase()}%`;
          baseWhereConditions.push(
            or(
              sql`LOWER(${countriesI18n.name}) LIKE ${searchTerm}`,
              sql`LOWER(${countries.code}) LIKE ${searchTerm}`
            )
          );
        }

        // Add continent filter
        if (continent && continent.toLowerCase() !== "all") {
          baseWhereConditions.push(
            sql`LOWER(${countries.continent}) = ${continent.toLowerCase()}`
          );
        }

        // Get total count first
        const totalCountQuery = db
          .select({ total: sql<number>`COUNT(DISTINCT ${countries.code})` })
          .from(countries)
          .leftJoin(
            countriesI18n,
            and(
              eq(countries.code, countriesI18n.countryCode),
              eq(countriesI18n.locale, locale)
            )
          )
          .where(and(...baseWhereConditions));

        const [totalCountResults, results] = await Promise.all([
          totalCountQuery,
          db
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
            .where(and(...baseWhereConditions))
            .orderBy(countries.code)
            .limit(validatedLimit)
            .offset(validatedOffset),
        ]);
        const total = Number(totalCountResults[0]?.total ?? 0);

        // Calculate pagination info
        const currentPage = Math.floor(validatedOffset / validatedLimit) + 1;
        const totalPages = Math.ceil(total / validatedLimit);
        const hasMore = validatedOffset + validatedLimit < total;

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
        let sortedDestinations: DestinationMetadata[];
        switch (validatedSortBy) {
          case "alphabetical":
            sortedDestinations = destinationsWithStats.sort((a, b) =>
              a.localizedName.localeCompare(b.localizedName, locale)
            );
            break;
          case "processing_time":
            sortedDestinations = destinationsWithStats.sort(
              (a, b) => a.avgProcessingTime - b.avgProcessingTime
            );
            break;
          case "visa_fee":
            sortedDestinations = destinationsWithStats.sort(
              (a, b) => a.minVisaFee - b.minVisaFee
            );
            break;
          case "popular":
          default:
            // Sort by visa-free options first, then by total visa types
            sortedDestinations = destinationsWithStats.sort((a, b) => {
              if (a.hasVisaFreeOptions && !b.hasVisaFreeOptions) return -1;
              if (!a.hasVisaFreeOptions && b.hasVisaFreeOptions) return 1;
              return b.totalVisaTypes - a.totalVisaTypes;
            });
            break;
        }

        return {
          destinations: sortedDestinations,
          total,
          hasMore,
          currentPage,
          totalPages,
        };
      }
    },
    ...cacheEntry.destinationsPaginated(
      locale,
      validatedLimit.toString(),
      validatedOffset.toString(),
      validatedSortBy,
      search ?? "",
      continent ?? "all"
    )
  );

  try {
    return await cachedFn();
  } catch (error) {
    console.error(
      `Failed to get paginated destinations list for locale ${locale}:`,
      error
    );
    throw error;
  }
}

/**
 * Get unique continents for destinations filter (lightweight query)
 * Optimized: Uses EXISTS subqueries instead of LEFT JOINs to avoid join multiplication
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 *
 * HAZ-231: This query was optimized from reading ~60K rows per execution to ~few hundred rows
 * by replacing LEFT JOIN with EXISTS subqueries that can use partial covering indexes.
 *
 * @param locale - Language locale (not used but kept for consistency)
 * @returns Promise<string[]> - Array of unique continent names
 */
export const getDestinationContinents = unstable_cache(
  async (_locale?: string): Promise<string[]> => {
    try {
      const db = getDb();

      // HAZ-231: Use EXISTS instead of LEFT JOIN to avoid join multiplication
      // The partial index idx_visa_eligibility_dest_status_active supports
      // the EXISTS subquery for visa-free/on-arrival checks
      const results = await db
        .selectDistinct({ continent: countries.continent })
        .from(countries)
        .where(
          and(
            eq(countries.isActive, true),
            isNull(countries.deletedAt),
            isNotNull(countries.continent),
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
        )
        .orderBy(countries.continent);

      return results
        .map(result => result.continent)
        .filter(continent => continent && continent.trim().length > 0);
    } catch (error) {
      console.error("Failed to get destination continents:", error);
      throw error;
    }
  },
  ...cacheEntry.continents()
);

/**
 * Get comprehensive destination details with visa types and eligibility data
 *
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 *
 * @param destinationCode - Country code for the destination
 * @param locale - Language locale for localized content
 * @param passportCode - Optional passport country code for eligibility filtering
 * @returns Promise<DestinationWithVisaTypes | null> - Destination with visa information
 */
export async function getDestinationDetails(
  destinationCode: string,
  locale: string,
  passportCode?: string
): Promise<DestinationWithVisaTypes | null> {
  const cachedFn = unstable_cache(
    async (): Promise<DestinationWithVisaTypes | null> => {
      // Input validation and sanitization
      const validatedDestinationCode = validateCountryCode(destinationCode);
      if (!validatedDestinationCode) {
        console.error(`Invalid destination code provided: ${destinationCode}`);
        return null;
      }

      let validatedPassportCode: string | null = null;
      if (passportCode) {
        validatedPassportCode = validateCountryCode(passportCode);
        if (!validatedPassportCode) {
          console.warn(
            `Invalid passport code provided: ${passportCode}, ignoring`
          );
        }
      }

      try {
        const db = getDb();

        // Get destination country information
        const destinationResults = await db
          .select({
            code: countries.code,
            name: countries.code,
            localizedName: countriesI18n.name,
            heroImage: countries.heroImage,
            about: countriesI18n.about,
            continent: countries.continent,
            region: countries.region,
            isActive: countries.isActive,
            createdAt: countries.createdAt,
            updatedAt: countries.updatedAt,
            deletedAt: countries.deletedAt,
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
              eq(countries.code, validatedDestinationCode),
              eq(countries.isActive, true),
              isNull(countries.deletedAt)
            )
          )
          .limit(1);

        if (destinationResults.length === 0) {
          return null;
        }

        const destination = destinationResults[0];

        const [visaTypeResults, visaFreeEntry, visaOnArrivalEntry] =
          await Promise.all([
            db
              .select({
                id: visaTypes.id,
                type: visaTypes.type,
                name: visaTypesI18n.name,
                duration: visaTypes.duration,
                fee: visaTypes.fee,
                currency: visaTypes.currency,
                processingTime: visaTypes.processingTime,
                maxStay: visaTypes.maxStay,
                requiresInterview: visaTypes.requiresInterview,
                isMultiEntry: visaTypes.isMultiEntry,
                documents: visaTypes.documents,
                requirements: visaTypes.requirements,
                isFree: visaTypes.isFree,
              })
              .from(visaTypes)
              .leftJoin(
                visaTypesI18n,
                and(
                  eq(visaTypes.id, visaTypesI18n.visaTypeId),
                  eq(visaTypesI18n.locale, locale)
                )
              )
              .where(
                and(
                  eq(visaTypes.destinationCode, destination.code),
                  eq(visaTypes.isActive, true),
                  isNull(visaTypes.deletedAt)
                )
              ),
            // Two booleans is all this page needs from the eligibility
            // table, so it asks two questions that stop at the first row
            // instead of reading the destination's whole passport list: 95
            // rows a call, 33,759 calls a day, for two yes/no answers.
            db
              .select({ one: sql`1` })
              .from(visaEligibility)
              .where(
                and(
                  eq(visaEligibility.destinationCode, destination.code),
                  eq(visaEligibility.eligibilityStatus, "visa_free"),
                  eq(visaEligibility.isActive, true),
                  isNull(visaEligibility.deletedAt)
                )
              )
              .limit(1),
            db
              .select({ one: sql`1` })
              .from(visaEligibility)
              .where(
                and(
                  eq(visaEligibility.destinationCode, destination.code),
                  eq(visaEligibility.eligibilityStatus, "on_arrival"),
                  eq(visaEligibility.isActive, true),
                  isNull(visaEligibility.deletedAt)
                )
              )
              .limit(1),
          ]);

        const destinationVisaTypes: VisaTypeInfo[] = visaTypeResults.map(
          vt => ({
            id: vt.id,
            type: vt.type,
            name: vt.name || formatVisaTypeLabel(vt.type),
            duration: vt.duration,
            fee: vt.fee,
            currency: vt.currency,
            processingTime: vt.processingTime,
            maxStay: vt.maxStay,
            requiresInterview: vt.requiresInterview,
            isMultiEntry: vt.isMultiEntry,
            documents: vt.documents,
            requirements: vt.requirements,
            isFree: vt.isFree,
          })
        );

        return {
          ...destination,
          localizedName: destination.localizedName || destination.name,
          name: destination.name,
          visaTypes: destinationVisaTypes,
          totalVisaTypes: destinationVisaTypes.length,
          hasVisaFreeEntry: visaFreeEntry.length > 0,
          hasVisaOnArrival: visaOnArrivalEntry.length > 0,
        };
      } catch (error) {
        console.error(
          `Failed to get destination details for ${validatedDestinationCode}:`,
          error
        );
        throw error;
      }
    },
    ...cacheEntry.destination(destinationCode, locale)
  );

  return cachedFn();
}

/**
 * Get destination with all visa type relationships
 * Optimized for comprehensive destination catalog pages
 *
 * @param destinationCode - Country code for the destination
 * @param locale - Language locale for localized content
 * @returns Promise<DestinationWithVisaTypes | null> - Complete destination information
 */
export async function getDestinationWithVisaTypes(
  destinationCode: string,
  locale: string
): Promise<DestinationWithVisaTypes | null> {
  // Reuse the comprehensive getDestinationDetails function
  return getDestinationDetails(destinationCode, locale);
}

/**
 * Batch operation to get countries for multiple codes
 * More efficient than individual queries
 */
export async function getCountriesByCodes(
  countryCodes: string[],
  locale: string
): Promise<CountryWithI18n[]> {
  if (countryCodes.length === 0) {
    return [];
  }

  // The same handful of codes comes back on every destination page, so the
  // answer is cached per code set rather than recomputed per render: 48,066
  // runs of 151 rows today, for a list that changes only when a country does.
  // The key is sorted so two pages showing the same countries share an entry;
  // the response is re-ordered to the caller's array below.
  const cachedFn = unstable_cache(
    async (): Promise<CountryWithI18n[]> => {
      const db = getDb();

      const results = await selectInChunks(countryCodes, chunk =>
        db
          .select({
            code: countries.code,
            name: countries.code, // Use code as fallback name since countries table doesn't have name field
            heroImage: countries.heroImage,
            localizedName: countriesI18n.name,
            about: countriesI18n.about,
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
            and(inArray(countries.code, chunk), isNull(countries.deletedAt))
          )
      );

      return results.map(result => ({
        code: result.code,
        name: result.name,
        heroImage: result.heroImage,
        localizedName: result.localizedName || result.name,
        about: result.about,
      }));
    },
    ...cacheEntry.countriesByCodes(
      [...new Set(countryCodes)].sort().join(","),
      locale
    )
  );

  try {
    const countriesByCode = new Map(
      (await cachedFn()).map(country => [country.code, country])
    );

    // Maintain order from input array
    return countryCodes
      .map(code => countriesByCode.get(code))
      .filter((country): country is CountryWithI18n => country !== undefined);
  } catch (error) {
    // Not wrapped in unstable_cache — degrade to [] so secondary UI
    // (country pills) cannot 500 a destination page on a batch lookup miss.
    console.warn(
      `Failed to get countries by codes ${countryCodes.join(", ")}:`,
      error
    );
    return [];
  }
}

/**
 * Get all destination codes that have active visa content, for sitemap generation.
 *
 * Unlike getDestinationsListWithMetadata, this function has no result cap so it
 * always returns all qualifying destinations, regardless of how many there are.
 *
 * HAZ-231: Optimized from LEFT JOIN to EXISTS subqueries to avoid join multiplication.
 *
 * Cached for 24 hours with ISR revalidation.
 *
 * @returns Promise<string[]> - Array of destination country codes
 */
export async function getDestinationsForSitemap(): Promise<string[]> {
  const cachedFn = unstable_cache(
    async (): Promise<string[]> => {
      try {
        const db = getDb();

        // HAZ-231: Use EXISTS instead of LEFT JOIN to avoid join multiplication
        const results = await db
          .selectDistinct({ code: countries.code })
          .from(countries)
          .where(
            and(
              eq(countries.isActive, true),
              isNull(countries.deletedAt),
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

        return results.map(r => r.code);
      } catch (error) {
        console.error("Failed to get destination codes for sitemap:", error);
        throw error;
      }
    },
    ...cacheEntry.sitemapDestinations()
  );

  return cachedFn();
}
