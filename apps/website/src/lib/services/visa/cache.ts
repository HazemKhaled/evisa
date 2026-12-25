/**
 * The cached visa readers.
 *
 * Every function here is a `cached` wrapper, which is `unstable_cache` plus
 * single-flight: same key, same tags, same revalidate, same catch, moved
 * unchanged from `visa-service.ts`.
 */

import {
  and,
  countries,
  countriesI18n,
  eq,
  getDb,
  inArray,
  isNotNull,
  isNull,
  sql,
  visaEligibility,
  visaEligibilityI18n,
} from "@repo/database";

import { cached } from "@/lib/cache/cached";
import { cacheEntry } from "@/lib/cache/keys";
import { isVisaRecordVerified } from "@/lib/utils/visa-verification";

import type { PassportIndexStat } from "./mappers";
import {
  mapActiveCountryNames,
  mapAffiliatePartnersForVisaType,
  mapAllVisaTypes,
  mapPassportCodesWithEligibility,
  mapPassportIndexStats,
  mapPassportMobility,
  mapRandomVisaTypes,
  mapVisaTypeById,
  mapVisaTypesByDestination,
} from "./mappers";
import {
  queryActiveCountryNames,
  queryAffiliatePartnersForVisaType,
  queryAllVisaTypes,
  queryPassportCodesWithEligibility,
  queryPassportIndexStats,
  queryPassportMobility,
  queryRandomVisaTypes,
  queryVisaTypeById,
  queryVisaTypesByDestination,
} from "./queries";
import type {
  AffiliateRoutingResult,
  EligibilityStatus,
  PassportIndexEntry,
  PassportMobilitySummary,
  VisaEligibilityInfo,
  VisaRequirements,
  VisaTypeWithEligibility,
  VisaTypeWithI18n,
} from "./types";

/**
 * Check visa eligibility for a specific passport-destination combination
 *
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 *
 * @param passportCode - Passport country code (2-letter ISO)
 * @param destinationCode - Destination country code (2-letter ISO)
 * @param locale - Language locale for localized content
 * @returns Promise<VisaEligibilityInfo | null> - Eligibility information, or
 * null when either country is unknown or when we hold no active eligibility row
 * for the pair. Null means "not published": a page must not invent a status for
 * a passport we have no record for.
 */
export async function checkVisaEligibility(
  passportCode: string,
  destinationCode: string,
  locale: string,
  pairPage = false
): Promise<VisaEligibilityInfo | null> {
  const normalizedPassport = passportCode?.trim().toUpperCase() || "";
  const normalizedDestination = destinationCode?.trim().toUpperCase() || "";

  if (
    !/^[A-Z]{2}$/.test(normalizedPassport) ||
    !/^[A-Z]{2}$/.test(normalizedDestination)
  ) {
    return null;
  }

  const cachedFn = cached(
    async (): Promise<VisaEligibilityInfo | null> => {
      try {
        const db = getDb();

        // Get destination and passport country information
        const [destinationResult, passportResult] = await Promise.all([
          db
            .select({
              code: countries.code,
              name: countriesI18n.name,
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
                eq(countries.code, normalizedDestination),
                eq(countries.isActive, true),
                isNull(countries.deletedAt)
              )
            )
            .limit(1),

          db
            .select({
              code: countries.code,
              name: countriesI18n.name,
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
                eq(countries.code, normalizedPassport),
                eq(countries.isActive, true),
                isNull(countries.deletedAt)
              )
            )
            .limit(1),
        ]);

        if (destinationResult.length === 0 || passportResult.length === 0) {
          return null;
        }

        const destination = destinationResult[0];
        const passport = passportResult[0];

        // Check eligibility status
        const eligibilityResults = await db
          .select({
            eligibilityStatus: visaEligibility.eligibilityStatus,
            maxStayDays: visaEligibility.maxStayDays,
            notes: visaEligibilityI18n.notes,
            visaTypeId: visaEligibility.visaTypeId,
            sourceKind: visaEligibility.sourceKind,
            sourceUrls: visaEligibility.sourceUrls,
            lastVerifiedAt: visaEligibility.lastVerifiedAt,
            lastUpdated: visaEligibility.lastUpdated,
          })
          .from(visaEligibility)
          .leftJoin(
            visaEligibilityI18n,
            and(
              eq(visaEligibility.id, visaEligibilityI18n.visaEligibilityId),
              eq(visaEligibilityI18n.locale, locale)
            )
          )
          .where(
            and(
              eq(visaEligibility.destinationCode, destination.code),
              eq(visaEligibility.passportCode, passport.code),
              eq(visaEligibility.isActive, true),
              isNull(visaEligibility.deletedAt)
            )
          );

        if (eligibilityResults.length === 0) {
          // No row for this pair: we hold no visa information for this
          // passport. Synthesizing "required" here (plus the destination's visa
          // types) is what let a page assert "visa required / 30 days / free"
          // while the same page said we had no data for the destination. A pair
          // with no sourced record is not published, so callers get null and
          // answer 404; see the passport-destination page and its sitemap.
          return null;
        }

        // Get the primary eligibility status (most permissive)
        const primaryEligibility = eligibilityResults.reduce(
          (prev, current) => {
            const statusPriority = {
              visa_free: 1,
              on_arrival: 2,
              eta: 3,
              required: 4,
              not_allowed: 5,
            };

            return statusPriority[
              current.eligibilityStatus as EligibilityStatus
            ] < statusPriority[prev.eligibilityStatus as EligibilityStatus]
              ? current
              : prev;
          }
        );

        // Get associated visa types if required
        let visaTypesWithEligibility: VisaTypeWithEligibility[] = [];
        if (
          primaryEligibility.eligibilityStatus === "required" ||
          primaryEligibility.eligibilityStatus === "eta"
        ) {
          const availableVisaTypes = await getVisaTypesByDestination(
            normalizedDestination,
            locale,
            pairPage ? normalizedPassport : undefined
          );
          // Keep each visa type's eligibility status from its own row so a
          // per-visa-type restriction (e.g. not_allowed) is not masked by the
          // pair-wide primary status. Types without a row keep the fallback.
          const eligibilityByVisaTypeId = new Map(
            eligibilityResults
              .filter(row => row.visaTypeId != null)
              .map(row => [row.visaTypeId as number, row] as const)
          );
          visaTypesWithEligibility = availableVisaTypes.map(vt => {
            const row = eligibilityByVisaTypeId.get(vt.id);
            return {
              ...vt,
              eligibilityStatus: (row?.eligibilityStatus ??
                primaryEligibility.eligibilityStatus) as EligibilityStatus,
              maxStayDays: row?.maxStayDays || undefined,
              eligibilityNotes: row?.notes || undefined,
            };
          });
        }

        return {
          destinationCode: destination.code,
          destinationName: destination.name || destination.code,
          passportCode: passport.code,
          passportName: passport.name || passport.code,
          eligibilityStatus:
            primaryEligibility.eligibilityStatus as EligibilityStatus,
          maxStayDays: primaryEligibility.maxStayDays || undefined,
          notes: primaryEligibility.notes || undefined,
          visaTypes: visaTypesWithEligibility,
          sourceKind: primaryEligibility.sourceKind ?? null,
          sourceUrls: primaryEligibility.sourceUrls ?? null,
          lastVerifiedAt: primaryEligibility.lastVerifiedAt ?? null,
          lastUpdated: primaryEligibility.lastUpdated ?? null,
        };
      } catch (error) {
        console.error(
          `Failed to check visa eligibility for ${passportCode} -> ${destinationCode}:`,
          error
        );
        throw error;
      }
    },
    ...(pairPage
      ? cacheEntry.visaEligibilityForPair(
          normalizedPassport,
          normalizedDestination,
          locale
        )
      : cacheEntry.visaEligibility(
          normalizedPassport,
          normalizedDestination,
          locale
        ))
  );

  return cachedFn();
}

/**
 * Passports that hold at least one active visa_eligibility row. The passport
 * sitemap lists these rather than a hand-picked list, so a hub page is only
 * advertised when there is real data behind it. Requiring the passport
 * country to be active and non-deleted keeps a deactivated country's stale
 * eligibility rows from advertising a hub that would 404.
 */
export async function getPassportCodesWithEligibility(): Promise<string[]> {
  // The passport sitemap asks for this once per locale per revalidation, and
  // answering it means walking the whole visa_eligibility table (38,438 rows
  // on the index today) to return ~195 codes. The set only moves when the
  // eligibility data moves, so it is cached under the same `visas` tag the
  // ingest path already revalidates.
  const cachedFn = cached(
    async (): Promise<string[]> =>
      mapPassportCodesWithEligibility(
        await queryPassportCodesWithEligibility()
      ),
    ...cacheEntry.passportCodesWithEligibility()
  );

  return cachedFn();
}

/**
 * Fetch all destination eligibilities for one passport and locale in a single
 * cached query. Each destination's status is its most permissive active
 * visa_eligibility row; destinations without rows default to "unknown" —
 * we hold no eligibility data, and claiming a visa is required without a row
 * is the exact defect Phase 0 of the passport-first PRD exists to remove.
 * The passport's own country is excluded.
 * Returns null when the passport country does not exist.
 */
export async function getPassportMobility(
  passportCode: string,
  locale: string
): Promise<PassportMobilitySummary | null> {
  const normalizedPassport = passportCode?.trim().toUpperCase() || "";

  if (!/^[A-Z]{2}$/.test(normalizedPassport)) {
    return null;
  }

  const cachedFn = cached(
    async (): Promise<PassportMobilitySummary | null> => {
      try {
        return mapPassportMobility(
          await queryPassportMobility(normalizedPassport, locale),
          normalizedPassport
        );
      } catch (error) {
        console.error(
          `Failed to get passport mobility for ${passportCode}:`,
          error
        );
        throw error;
      }
    },
    ...cacheEntry.passportMobility(normalizedPassport, locale)
  );

  return cachedFn();
}

/**
 * Per-passport eligibility totals, with no locale in them.
 *
 * The passport index renders the same two numbers in every locale, so the
 * aggregate is computed once and the locale-specific names are joined in
 * memory. It is one pass over the (passport, destination) pairs rather than
 * the two `count(distinct …)` temp b-trees the single query used to build.
 *
 * Returns plain rows: `unstable_cache` stores its value serialized, so a Map
 * would come back empty.
 */
const getPassportIndexStats = cached(
  async (): Promise<PassportIndexStat[]> =>
    mapPassportIndexStats(await queryPassportIndexStats()),
  ...cacheEntry.passportIndexStats()
);

/**
 * Active countries with their localized name, for the passport index.
 * Cached per locale because only the names change with the locale. Returns
 * plain rows for the same serialization reason as getPassportIndexStats.
 */
const getActiveCountryNames = cached(
  async (locale: string): Promise<{ code: string; name: string }[]> =>
    mapActiveCountryNames(await queryActiveCountryNames(locale)),
  ...cacheEntry.activeCountryNames()
);

/**
 * Every passport that has hub data, for /[locale]/passport.
 *
 * The per-passport counts come from one grouped read of the eligibility table
 * (getPassportIndexStats, cached without a locale), and the display name comes
 * from the locale's country names. Counting distinct destinations per passport
 * keeps the numbers consistent with the hub: a destination counts once even
 * when several visa types match it, and a deactivated country stays out of the
 * index the same way it stays out of the sitemap.
 */
export async function getPassportIndex(
  locale: string
): Promise<PassportIndexEntry[]> {
  const cachedFn = cached(
    async (): Promise<PassportIndexEntry[]> => {
      const [stats, activeCountries] = await Promise.all([
        getPassportIndexStats(),
        getActiveCountryNames(locale),
      ]);

      const nameByCode = new Map(
        activeCountries.map(country => [country.code, country.name])
      );

      return stats
        .map(row => ({
          ...row,
          passportName: nameByCode.get(row.passportCode) ?? "",
        }))
        .filter(
          row =>
            /^[A-Z]{2}$/.test(row.passportCode) &&
            nameByCode.has(row.passportCode)
        )
        .map(row => ({
          ...row,
          passportName: row.passportName || row.passportCode,
        }))
        .sort((a, b) => a.passportName.localeCompare(b.passportName, locale));
    },
    ...cacheEntry.passportIndex(locale)
  );

  return cachedFn();
}

/**
 * Get comprehensive visa requirements for a destination
 *
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 *
 * @param destinationCode - Destination country code
 * @param locale - Language locale for localized content
 * @returns Promise<VisaRequirements | null> - Complete visa requirements information
 */
export async function getVisaRequirements(
  destinationCode: string,
  locale: string,
  passportCode?: string
): Promise<VisaRequirements | null> {
  const cachedFn = cached(
    async (): Promise<VisaRequirements | null> => {
      try {
        const db = getDb();

        // Get destination information
        const destinationResult = await db
          .select({
            code: countries.code,
            name: countriesI18n.name,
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
              eq(countries.code, destinationCode),
              eq(countries.isActive, true),
              isNull(countries.deletedAt)
            )
          )
          .limit(1);

        if (destinationResult.length === 0) {
          return null;
        }

        const destination = destinationResult[0];

        // HAZ-231 originally split this into one query per status, which meant
        // four scans of the same destination's eligibility rows (893 rows read
        // for one destination to return 105 passport codes). One scan returns
        // the same pairs: the status travels with the passport code and is
        // bucketed below.
        const [visaTypesForDestination, statusRows] = await Promise.all([
          getVisaTypesByDestination(destinationCode, locale, passportCode),
          db
            .selectDistinct({
              passportCode: visaEligibility.passportCode,
              eligibilityStatus: visaEligibility.eligibilityStatus,
            })
            .from(visaEligibility)
            // The passport must be a country we still publish. An inner join
            // says the same thing as the EXISTS it replaces and lets the
            // covering index on (destination_code, eligibility_status,
            // passport_code, ...) answer the whole query, where the correlated
            // subquery forced a table lookup per candidate row.
            .innerJoin(
              countries,
              and(
                eq(countries.code, visaEligibility.passportCode),
                eq(countries.isActive, true),
                isNull(countries.deletedAt)
              )
            )
            .where(
              and(
                eq(visaEligibility.destinationCode, destination.code),
                inArray(visaEligibility.eligibilityStatus, [
                  "visa_free",
                  "on_arrival",
                  "eta",
                  "not_allowed",
                ]),
                eq(visaEligibility.isActive, true),
                isNull(visaEligibility.deletedAt),
                // Same rule as the hub and the pair pages: a row with no
                // source cannot be counted as a country that may enter.
                isNotNull(visaEligibility.sourceKind),
                sql`${visaEligibility.sourceUrls} is not null and ${visaEligibility.sourceUrls} <> '[]'`
              )
            ),
        ]);

        // Group countries by eligibility status (DISTINCT above already
        // deduplicated each (passport, status) pair).
        const visaFreeCountries: string[] = [];
        const visaOnArrivalCountries: string[] = [];
        const etaCountries: string[] = [];
        const notAllowedCountries: string[] = [];
        for (const row of statusRows) {
          switch (row.eligibilityStatus) {
            case "visa_free":
              visaFreeCountries.push(row.passportCode);
              break;
            case "on_arrival":
              visaOnArrivalCountries.push(row.passportCode);
              break;
            case "eta":
              etaCountries.push(row.passportCode);
              break;
            case "not_allowed":
              notAllowedCountries.push(row.passportCode);
              break;
            default:
              break;
          }
        }

        // Fee / processing ranges only from verified records (never placeholder 0).
        const verifiedVisaTypes = visaTypesForDestination.filter(vt =>
          isVisaRecordVerified(vt)
        );
        const processingTimes = verifiedVisaTypes
          .map(vt => vt.processingTime)
          .filter((value): value is number => typeof value === "number");
        const fees = verifiedVisaTypes
          .map(vt => {
            if (vt.isFree) return 0;
            return typeof vt.fee === "number" && vt.fee > 0 ? vt.fee : null;
          })
          .filter((value): value is number => typeof value === "number");
        const currency =
          verifiedVisaTypes[0]?.currency ||
          visaTypesForDestination[0]?.currency ||
          "USD";

        return {
          destinationCode: destination.code,
          destinationName: destination.name || destination.code,
          visaTypes: visaTypesForDestination,
          visaFreeCountries,
          visaOnArrivalCountries,
          etaCountries,
          notAllowedCountries,
          generalRequirements: [], // Can be enhanced with actual requirements data
          processingTimeRange:
            processingTimes.length > 0
              ? {
                  min: Math.min(...processingTimes),
                  max: Math.max(...processingTimes),
                }
              : null,
          feeRange:
            fees.length > 0
              ? {
                  min: Math.min(...fees),
                  max: Math.max(...fees),
                  currency,
                }
              : null,
        };
      } catch (error) {
        console.error(
          `Failed to get visa requirements for ${destinationCode}:`,
          error
        );
        throw error;
      }
    },
    ...(passportCode
      ? cacheEntry.visaRequirementsForPair(
          destinationCode,
          locale,
          passportCode
        )
      : cacheEntry.visaRequirements(destinationCode, locale))
  );

  return cachedFn();
}

/**
 * Get random visa types with localized information
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getRandomVisaTypes(
  locale: string,
  limit = 6
): Promise<VisaTypeWithI18n[]> {
  const cachedFn = cached(
    async (): Promise<VisaTypeWithI18n[]> => {
      try {
        return mapRandomVisaTypes(await queryRandomVisaTypes(locale, limit));
      } catch (error) {
        console.warn(
          `Failed to get random visa types for locale ${locale}:`,
          error
        );
        throw error;
      }
    },
    ...cacheEntry.randomVisaTypes(locale, limit.toString())
  );

  return cachedFn();
}

/**
 * Get visa types by destination country code
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getVisaTypesByDestination(
  destinationCode: string,
  locale: string,
  passportCode?: string
): Promise<VisaTypeWithI18n[]> {
  const cachedFn = cached(
    async (): Promise<VisaTypeWithI18n[]> => {
      try {
        return mapVisaTypesByDestination(
          await queryVisaTypesByDestination(destinationCode, locale)
        );
      } catch (error) {
        console.warn(
          `Failed to get visa types for destination ${destinationCode}:`,
          error
        );
        throw error;
      }
    },
    ...(passportCode
      ? cacheEntry.visaTypesDestinationForPair(
          destinationCode,
          locale,
          passportCode
        )
      : cacheEntry.visaTypesDestination(destinationCode, locale))
  );

  return cachedFn();
}

/**
 * Get all visa types with localized information
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getAllVisaTypes(
  locale: string
): Promise<VisaTypeWithI18n[]> {
  const cachedFn = cached(
    async (): Promise<VisaTypeWithI18n[]> => {
      try {
        return mapAllVisaTypes(await queryAllVisaTypes(locale));
      } catch (error) {
        console.warn(
          `Failed to get all visa types for locale ${locale}:`,
          error
        );
        throw error;
      }
    },
    ...cacheEntry.allVisaTypes(locale)
  );

  return cachedFn();
}

/**
 * Get visa type by ID
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getVisaTypeById(
  visaTypeId: number,
  locale: string
): Promise<VisaTypeWithI18n | null> {
  const cachedFn = cached(
    async (): Promise<VisaTypeWithI18n | null> => {
      try {
        return mapVisaTypeById(await queryVisaTypeById(visaTypeId, locale));
      } catch (error) {
        console.warn(`Failed to get visa type by ID ${visaTypeId}:`, error);
        throw error;
      }
    },
    ...cacheEntry.visaTypeById(visaTypeId.toString(), locale)
  );

  return cachedFn();
}

/**
 * Get active affiliate partners for a specific visa type
 *
 * @param visaTypeId - ID of the visa type
 * @param locale - Language locale
 * @returns Promise with primary partner and fallback partners
 */
export async function getAffiliatePartnersForVisaType(
  visaTypeId: number,
  pairPage = false
): Promise<AffiliateRoutingResult> {
  const cachedFn = cached(
    async (): Promise<AffiliateRoutingResult> => {
      try {
        return mapAffiliatePartnersForVisaType(
          await queryAffiliatePartnersForVisaType(visaTypeId)
        );
      } catch (error) {
        console.error(
          `Failed to get affiliate partners for visa type ${visaTypeId}:`,
          error
        );
        throw error;
      }
    },
    ...(pairPage
      ? cacheEntry.affiliatePartnersVisaTypeForPairPage(visaTypeId.toString())
      : cacheEntry.affiliatePartnersVisaType(visaTypeId.toString()))
  );

  return cachedFn();
}
