/**
 * The cached visa readers.
 *
 * Every function here is a `unstable_cache` wrapper: same key, same tags, same
 * revalidate, same catch, moved unchanged from `visa-service.ts`.
 */

import {
  and,
  countries,
  countriesI18n,
  eq,
  getDb,
  inArray,
  isNull,
  visaEligibility,
  visaEligibilityI18n,
} from "@repo/database";
import { unstable_cache } from "next/cache";

import { cacheEntry } from "@/lib/cache/keys";
import { isVisaRecordVerified } from "@/lib/utils/visa-verification";

import type { PassportIndexStat } from "./mappers";
import {
  mapActiveCountryNames,
  mapAffiliatePartnersForVisaType,
  mapAllVisaTypes,
  mapPassportCodesWithEligibility,
  mapPassportIndexStats,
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
  queryRandomVisaTypes,
  queryVisaTypeById,
  queryVisaTypesByDestination,
} from "./queries";
import type {
  AffiliateRoutingResult,
  EligibilityStatus,
  PassportDestinationEntry,
  PassportDestinationStatus,
  PassportIndexEntry,
  PassportMobilitySummary,
  VisaEligibilityInfo,
  VisaRequirements,
  VisaTypeWithEligibility,
  VisaTypeWithI18n,
} from "./types";

const STATUS_PRIORITY: Record<PassportDestinationStatus, number> = {
  visa_free: 1,
  on_arrival: 2,
  eta: 3,
  required: 4,
  unknown: 5,
  not_allowed: 6,
};
/**
 * A destination counts toward the score's denominator only when the record
 * behind it carries a source. Same rule the sitemap and the pair pages use: no
 * source, no claim.
 */
function hasSourcedRecord(entry: PassportDestinationEntry): boolean {
  return (
    Boolean(entry.sourceKind) &&
    Array.isArray(entry.sourceUrls) &&
    entry.sourceUrls.length > 0
  );
}

const MOBILITY_STATUSES: EligibilityStatus[] = [
  "visa_free",
  "on_arrival",
  "eta",
];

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
  locale: string
): Promise<VisaEligibilityInfo | null> {
  const normalizedPassport = passportCode?.trim().toUpperCase() || "";
  const normalizedDestination = destinationCode?.trim().toUpperCase() || "";

  if (
    !/^[A-Z]{2}$/.test(normalizedPassport) ||
    !/^[A-Z]{2}$/.test(normalizedDestination)
  ) {
    return null;
  }

  const cachedFn = unstable_cache(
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
            locale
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
    ...cacheEntry.visaEligibility(
      normalizedPassport,
      normalizedDestination,
      locale
    )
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
  const cachedFn = unstable_cache(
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

  const cachedFn = unstable_cache(
    async (): Promise<PassportMobilitySummary | null> => {
      try {
        const db = getDb();

        const [rows, passportResult] = await Promise.all([
          db
            .select({
              code: countries.code,
              name: countriesI18n.name,
              continent: countries.continent,
              eligibilityStatus: visaEligibility.eligibilityStatus,
              maxStayDays: visaEligibility.maxStayDays,
              lastUpdated: visaEligibility.lastUpdated,
              sourceKind: visaEligibility.sourceKind,
              sourceUrls: visaEligibility.sourceUrls,
              lastVerifiedAt: visaEligibility.lastVerifiedAt,
            })
            .from(countries)
            .leftJoin(
              countriesI18n,
              and(
                eq(countries.code, countriesI18n.countryCode),
                eq(countriesI18n.locale, locale)
              )
            )
            .leftJoin(
              visaEligibility,
              and(
                eq(visaEligibility.destinationCode, countries.code),
                eq(visaEligibility.passportCode, normalizedPassport),
                eq(visaEligibility.isActive, true),
                isNull(visaEligibility.deletedAt)
              )
            )
            .where(
              and(eq(countries.isActive, true), isNull(countries.deletedAt))
            ),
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

        if (rows.length === 0 || passportResult.length === 0) {
          return null;
        }

        // Resolve each destination's best (most permissive) status across its
        // eligibility rows; rows where the eligibility join missed (null
        // status) fall back to "unknown".
        const bestByDestination = new Map<
          string,
          {
            name: string | null;
            continent: string | null;
            status: PassportDestinationStatus;
            maxStayDays: number | null;
            sourceKind: string | null;
            sourceUrls: string[] | null;
            lastVerifiedAt: Date | string | null;
            lastUpdated: Date | string | null;
          }
        >();

        // A stored status this build does not know still renders as "unknown"
        // (the page must not break on it), but it is reported: "unknown" is a
        // statement that we hold no data, and saying that while the row sits in
        // the table hides a real gap. This is how `e_visa` and `not_admitted`
        // stayed invisible on the hub.
        const unexpectedStatuses = new Set<string>();

        for (const row of rows) {
          if (row.code === normalizedPassport) continue;

          // Own-property check: an inherited key like "constructor" must not
          // pass validation, so a bad stored status counts as "unknown".
          const statusKey = row.eligibilityStatus as string;
          const rowStatus = Object.prototype.hasOwnProperty.call(
            STATUS_PRIORITY,
            statusKey
          )
            ? (statusKey as EligibilityStatus)
            : null;
          // A null status means the LEFT JOIN found no eligibility row at all,
          // which is what "unknown" is for. A status that is present but not in
          // the vocabulary is the anomaly worth reporting.
          if (!rowStatus && row.eligibilityStatus != null) {
            unexpectedStatuses.add(String(statusKey));
          }

          const existing = bestByDestination.get(row.code);
          if (!existing) {
            bestByDestination.set(row.code, {
              name: row.name,
              continent: row.continent,
              status: rowStatus ?? "unknown",
              maxStayDays: rowStatus ? row.maxStayDays : null,
              sourceKind: rowStatus ? row.sourceKind : null,
              sourceUrls: rowStatus ? row.sourceUrls : null,
              lastVerifiedAt: rowStatus ? row.lastVerifiedAt : null,
              lastUpdated: rowStatus ? row.lastUpdated : null,
            });
            continue;
          }

          if (
            rowStatus &&
            (existing.status === "unknown" ||
              STATUS_PRIORITY[rowStatus] < STATUS_PRIORITY[existing.status])
          ) {
            existing.status = rowStatus;
            existing.maxStayDays = row.maxStayDays;
            existing.sourceKind = row.sourceKind;
            existing.sourceUrls = row.sourceUrls;
            existing.lastVerifiedAt = row.lastVerifiedAt;
            existing.lastUpdated = row.lastUpdated;
          }
        }

        if (unexpectedStatuses.size > 0) {
          console.error(
            JSON.stringify({
              type: "unexpected_eligibility_status",
              passportCode: normalizedPassport,
              statuses: [...unexpectedStatuses],
              destinations: rows.length,
            })
          );
        }

        const passportRow = passportResult[0];

        const destinations: PassportDestinationEntry[] = [
          ...bestByDestination.entries(),
        ].map(([code, info]) => ({
          destinationCode: code,
          destinationName: info.name || code,
          continent: info.continent,
          eligibilityStatus: info.status,
          ...(info.maxStayDays ? { maxStayDays: info.maxStayDays } : {}),
          sourceKind: info.sourceKind ?? null,
          sourceUrls: info.sourceUrls ?? null,
          lastVerifiedAt: info.lastVerifiedAt ?? null,
          lastUpdated: info.lastUpdated ?? null,
        }));

        destinations.sort(
          (a, b) =>
            STATUS_PRIORITY[a.eligibilityStatus] -
              STATUS_PRIORITY[b.eligibilityStatus] ||
            a.destinationName.localeCompare(b.destinationName)
        );

        const statusCounts = emptyStatusCounts();
        for (const destination of destinations) {
          statusCounts[destination.eligibilityStatus] += 1;
        }
        const mobilityScore = MOBILITY_STATUSES.reduce(
          (sum, status) => sum + statusCounts[status],
          0
        );

        // The denominator counts what the numerator counts: destinations with
        // a sourced record. The rest are stated separately rather than folded
        // into a total that would then disagree with the score.
        const sourcedDestinationCount = destinations.filter(entry =>
          hasSourcedRecord(entry)
        ).length;

        // "As of" is the newest update across the rows this passport actually
        // has. Rows with no status are the left-join misses (no record), so
        // they do not date the data.
        const dataAsOf = rows.reduce<string | null>((latest, row) => {
          if (!row.eligibilityStatus || !row.lastUpdated) return latest;
          const timestamp = new Date(row.lastUpdated);
          if (Number.isNaN(timestamp.getTime())) return latest;
          const iso = timestamp.toISOString().slice(0, 10);
          return !latest || iso > latest ? iso : latest;
        }, null);

        return {
          passportCode: normalizedPassport,
          passportName: passportRow.name || normalizedPassport,
          destinations,
          mobilityScore,
          sourcedDestinationCount,
          unsourcedDestinationCount:
            destinations.length - sourcedDestinationCount,
          statusCounts,
          dataAsOf,
        };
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
const getPassportIndexStats = unstable_cache(
  async (): Promise<PassportIndexStat[]> =>
    mapPassportIndexStats(await queryPassportIndexStats()),
  ...cacheEntry.passportIndexStats()
);

/**
 * Active countries with their localized name, for the passport index.
 * Cached per locale because only the names change with the locale. Returns
 * plain rows for the same serialization reason as getPassportIndexStats.
 */
const getActiveCountryNames = unstable_cache(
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
  const cachedFn = unstable_cache(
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
  locale: string
): Promise<VisaRequirements | null> {
  const cachedFn = unstable_cache(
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
          getVisaTypesByDestination(destinationCode, locale),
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
                isNull(visaEligibility.deletedAt)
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
    ...cacheEntry.visaRequirements(destinationCode, locale)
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
  const cachedFn = unstable_cache(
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
  locale: string
): Promise<VisaTypeWithI18n[]> {
  const cachedFn = unstable_cache(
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
    ...cacheEntry.visaTypesDestination(destinationCode, locale)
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
  const cachedFn = unstable_cache(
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
  const cachedFn = unstable_cache(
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
  visaTypeId: number
): Promise<AffiliateRoutingResult> {
  const cachedFn = unstable_cache(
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
    ...cacheEntry.affiliatePartnersVisaType(visaTypeId.toString())
  );

  return cachedFn();
}

function emptyStatusCounts(): Record<PassportDestinationStatus, number> {
  return {
    visa_free: 0,
    on_arrival: 0,
    eta: 0,
    required: 0,
    unknown: 0,
    not_allowed: 0,
  };
}
