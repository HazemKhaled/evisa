import {
  affiliatePartners,
  and,
  asc,
  countries,
  countriesI18n,
  desc,
  eq,
  exists,
  getDb,
  inArray,
  isNotNull,
  isNull,
  sql,
  visaEligibility,
  visaEligibilityI18n,
  visaTypeAffiliatePartners,
  visaTypes,
  visaTypesI18n,
} from "@repo/database";
import { unstable_cache } from "next/cache";

import { cacheEntry } from "@/lib/cache/keys";
import { formatVisaTypeLabel } from "@/lib/utils/visa-type-utils";
import { isVisaRecordVerified } from "@/lib/utils/visa-verification";

import { generateAffiliateUrl } from "./affiliate-url";

export { generateAffiliateUrl };

/**
 * Service for visa-related database operations
 * Provides testable, reusable database query abstractions
 */

export interface VisaType {
  id: number;
  destinationCode: string;
  type: string;
  duration: number | null;
  maxStay: number | null;
  processingTime: number | null;
  fee: number | null;
  currency: string;
  isFree: boolean;
  sourceUrl: string | null;
  lastVerifiedAt: Date | string | null;
  /** Where max_stay came from; the dataset URL when the sync wrote it. */
  maxStaySourceUrl?: string | null;
  maxStayUpdatedAt?: Date | string | null;
  requiresInterview: boolean;
  isMultiEntry: boolean;
  requirements: string[] | null;
  documents: string[] | null;
}

export interface VisaTypeWithI18n {
  id: number;
  destinationCode: string;
  type: string;
  duration: number | null;
  maxStay: number | null;
  processingTime: number | null;
  fee: number | null;
  currency: string;
  isFree: boolean;
  sourceUrl: string | null;
  lastVerifiedAt: Date | string | null;
  /** Where max_stay came from: the dataset URL when the weekly sync wrote it. */
  maxStaySourceUrl?: string | null;
  maxStayUpdatedAt?: Date | string | null;
  requiresInterview: boolean;
  isMultiEntry: boolean;
  requirements: string[] | null;
  documents: string[] | null;
  name: string;
  description: string | null;
  destinationName: string;
}

/**
 * Visa eligibility status for passport-destination combinations
 */
export type EligibilityStatus =
  "required" | "visa_free" | "on_arrival" | "eta" | "not_allowed";

/**
 * A destination's status for one passport. `unknown` means we hold no
 * visa_eligibility row for the pair, which is not the same statement as
 * "required": claiming a visa is required when we simply have no data puts a
 * false statement on a page we index.
 */
export type PassportDestinationStatus = EligibilityStatus | "unknown";

/**
 * Visa eligibility information for a specific passport-destination combination
 */
export interface VisaEligibilityInfo {
  destinationCode: string;
  destinationName: string;
  passportCode: string;
  passportName: string;
  eligibilityStatus: EligibilityStatus;
  maxStayDays?: number;
  notes?: string;
  visaTypes?: VisaTypeWithEligibility[];
  /** Where the pair's status came from; see lib/system/provenance. */
  sourceKind?: string | null;
  sourceUrls?: string[] | null;
  lastVerifiedAt?: Date | string | null;
  lastUpdated?: Date | string | null;
}

/**
 * Visa type with eligibility information
 */
export interface VisaTypeWithEligibility extends VisaTypeWithI18n {
  eligibilityStatus: EligibilityStatus;
  maxStayDays?: number;
  eligibilityNotes?: string;
}

/**
 * Comprehensive visa requirements for a destination
 */
export interface VisaRequirements {
  destinationCode: string;
  destinationName: string;
  visaTypes: VisaTypeWithI18n[];
  visaFreeCountries: string[];
  visaOnArrivalCountries: string[];
  etaCountries: string[];
  notAllowedCountries: string[];
  generalRequirements: string[];
  processingTimeRange: { min: number; max: number } | null;
  feeRange: { min: number; max: number; currency: string } | null;
}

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

export const getVisaEligibility = checkVisaEligibility;

/** Per-destination visa situation for one passport, used by the passport hub. */
export interface PassportDestinationEntry {
  destinationCode: string;
  destinationName: string;
  /** e.g. "Africa", "Asia" — used for hub region filtering. */
  continent: string | null;
  eligibilityStatus: PassportDestinationStatus;
  /** Permitted stay for the destination's most permissive entry option. */
  maxStayDays?: number;
  /**
   * Where this row's status came from. Null on every field means we hold no
   * provenance, which renders as nothing at all — not a grey mark.
   */
  sourceKind?: string | null;
  sourceUrls?: string[] | null;
  lastVerifiedAt?: Date | string | null;
  /** When the row itself was last collected; the date an aggregate row shows. */
  lastUpdated?: Date | string | null;
}

/** Aggregated passport-level mobility data across all destinations. */
export interface PassportMobilitySummary {
  passportCode: string;
  passportName: string;
  destinations: PassportDestinationEntry[];
  /**
   * Destinations reachable without an embassy visa:
   * visa_free + on_arrival + eta counts combined.
   */
  mobilityScore: number;
  statusCounts: Record<PassportDestinationStatus, number>;
  /**
   * Newest `last_updated` across this passport's active eligibility rows, as an
   * ISO date (YYYY-MM-DD), or null when there are none. The hub states it next
   * to the score so the number carries the date of the data behind it.
   */
  dataAsOf: string | null;
}

const STATUS_PRIORITY: Record<PassportDestinationStatus, number> = {
  visa_free: 1,
  on_arrival: 2,
  eta: 3,
  required: 4,
  unknown: 5,
  not_allowed: 6,
};

const MOBILITY_STATUSES: EligibilityStatus[] = [
  "visa_free",
  "on_arrival",
  "eta",
];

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
    async (): Promise<string[]> => {
      const db = getDb();
      const rows = await db
        .selectDistinct({ passportCode: visaEligibility.passportCode })
        .from(visaEligibility)
        .innerJoin(
          countries,
          and(
            eq(visaEligibility.passportCode, countries.code),
            eq(countries.isActive, true),
            isNull(countries.deletedAt)
          )
        )
        .where(
          and(
            eq(visaEligibility.isActive, true),
            isNull(visaEligibility.deletedAt)
          )
        );
      return rows
        .map(row => row.passportCode?.trim().toUpperCase())
        .filter(
          (code): code is string => Boolean(code) && /^[A-Z]{2}$/.test(code)
        )
        .sort();
    },
    ...cacheEntry.passportCodesWithEligibility()
  );

  return cachedFn();
}

/**
 * Hosts that are a dataset or a personal page, not a government answer. A pair
 * whose sources are only these has no source for our purposes.
 */
export const AGGREGATOR_SOURCE_HOSTS = [
  "passportindex.org",
  "travelnow.info",
  "riedel-david.github.io",
  "github.com",
] as const;

/**
 * A source counts only when it can answer for the destination: a government
 * page for some other country is not a source for this one. The German MFA
 * page is the case we have today, and it is a source for Germany alone.
 */
export function sourceAnswersForDestination(
  url: string,
  destinationCode: string
): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (
    (AGGREGATOR_SOURCE_HOSTS as readonly string[]).some(
      aggregator => host === aggregator || host.endsWith(`.${aggregator}`)
    )
  ) {
    return false;
  }
  if (host === "auswaertiges-amt.de" || host.endsWith(".auswaertiges-amt.de")) {
    return destinationCode === "DE";
  }
  return true;
}

/**
 * Pairs that hold at least one active eligibility row with a source that
 * answers for the destination, keyed `DEST:PASSPORT`.
 *
 * The destination sitemap lists passport pages for a fixed set of passports;
 * this lets it skip the pairs we have no record for, so a URL that would answer
 * 404 is never advertised. The destination country must be active and
 * non-deleted, matching what the page itself requires to render.
 */
export async function getSourcedEligibilityPairs(
  passportCodes: readonly string[]
): Promise<Set<string>> {
  const normalized = [
    ...new Set(
      passportCodes
        .map(code => code?.trim().toUpperCase())
        .filter(
          (code): code is string => Boolean(code) && /^[A-Z]{2}$/.test(code)
        )
    ),
  ];

  if (normalized.length === 0) {
    return new Set();
  }

  const db = getDb();
  const rows = await db
    .selectDistinct({
      destinationCode: visaEligibility.destinationCode,
      passportCode: visaEligibility.passportCode,
      sourceUrls: visaEligibility.sourceUrls,
    })
    .from(visaEligibility)
    .innerJoin(
      countries,
      and(
        eq(visaEligibility.destinationCode, countries.code),
        eq(countries.isActive, true),
        isNull(countries.deletedAt)
      )
    )
    .where(
      and(
        inArray(visaEligibility.passportCode, normalized),
        eq(visaEligibility.isActive, true),
        isNull(visaEligibility.deletedAt),
        // Sourced means a row that carries at least one URL. A row without a
        // source is a fallback: it stays out of the sitemap until the
        // provenance audit finds a government page for it, because a sitemap
        // entry is a promise that the page can answer for its claim.
        isNotNull(visaEligibility.sourceKind),
        sql`${visaEligibility.sourceUrls} is not null and ${visaEligibility.sourceUrls}::text <> '[]'`
      )
    );

  const sourced = new Set<string>();
  for (const row of rows) {
    if (!row.destinationCode || !row.passportCode) continue;
    const destination = row.destinationCode.trim().toUpperCase();
    const urls = Array.isArray(row.sourceUrls) ? row.sourceUrls : [];
    if (!urls.some(url => sourceAnswersForDestination(url, destination))) {
      continue;
    }
    sourced.add(`${destination}:${row.passportCode.trim().toUpperCase()}`);
  }
  return sourced;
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

/** One row of the passport index: a passport that has hub data. */
export interface PassportIndexEntry {
  passportCode: string;
  passportName: string;
  /** Destinations we hold at least one active eligibility row for. */
  destinationCount: number;
  /** Same definition as the hub: visa-free + on-arrival + e-Visa. */
  mobilityScore: number;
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
  async (): Promise<
    {
      passportCode: string;
      destinationCount: number;
      mobilityScore: number;
    }[]
  > => {
    const db = getDb();

    // One row per passport-destination pair. `max` over the status column is
    // "is any row for this pair a reachable one", which is exactly what
    // `count(distinct case when … then destination end)` was counting.
    const pairs = db
      .select({
        passportCode: visaEligibility.passportCode,
        destinationCode: visaEligibility.destinationCode,
        // `.as()` is required: drizzle refuses to reference a raw SQL field of a
        // subquery without an alias, and throws while building the outer query.
        isMobile:
          sql<number>`max(case when ${visaEligibility.eligibilityStatus} in ('visa_free', 'on_arrival', 'eta') then 1 else 0 end)`.as(
            "is_mobile"
          ),
      })
      .from(visaEligibility)
      .where(
        and(
          eq(visaEligibility.isActive, true),
          isNull(visaEligibility.deletedAt),
          sql`${visaEligibility.destinationCode} <> ${visaEligibility.passportCode}`,
          // The active/deleted destination filter, kept as a membership test so
          // it does not add one countries lookup per eligibility row.
          sql`${visaEligibility.destinationCode} in (select ${countries.code} from ${countries} where ${countries.isActive} = 1 and ${countries.deletedAt} is null)`
        )
      )
      .groupBy(visaEligibility.passportCode, visaEligibility.destinationCode)
      .as("passport_destination_pairs");

    const rows = await db
      .select({
        passportCode: pairs.passportCode,
        destinationCount: sql<number>`count(*)`,
        mobilityScore: sql<number>`sum(${pairs.isMobile})`,
      })
      .from(pairs)
      .groupBy(pairs.passportCode);

    return rows.map(row => ({
      passportCode: (row.passportCode ?? "").trim().toUpperCase(),
      destinationCount: Number(row.destinationCount) || 0,
      mobilityScore: Number(row.mobilityScore) || 0,
    }));
  },
  ...cacheEntry.passportIndexStats()
);

/**
 * Active countries with their localized name, for the passport index.
 * Cached per locale because only the names change with the locale. Returns
 * plain rows for the same serialization reason as getPassportIndexStats.
 */
const getActiveCountryNames = unstable_cache(
  async (locale: string): Promise<{ code: string; name: string }[]> => {
    const db = getDb();
    const rows = await db
      .select({ code: countries.code, name: countriesI18n.name })
      .from(countries)
      .leftJoin(
        countriesI18n,
        and(
          eq(countries.code, countriesI18n.countryCode),
          eq(countriesI18n.locale, locale)
        )
      )
      .where(and(eq(countries.isActive, true), isNull(countries.deletedAt)));

    return rows.map(row => ({
      code: (row.code ?? "").trim().toUpperCase(),
      name: row.name ?? "",
    }));
  },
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
 * Get eligible visa types for a specific passport-destination combination
 *
 * @param passportCode - Passport country code
 * @param destinationCode - Destination country code
 * @param locale - Language locale for localized content
 * @returns Promise<VisaTypeWithEligibility[]> - Array of eligible visa types
 */
export async function getEligibleVisaTypes(
  passportCode: string,
  destinationCode: string,
  locale: string
): Promise<VisaTypeWithEligibility[]> {
  const eligibilityInfo = await checkVisaEligibility(
    passportCode,
    destinationCode,
    locale
  );
  return eligibilityInfo?.visaTypes || [];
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
                exists(
                  db
                    .select({ one: sql`1` })
                    .from(countries)
                    .where(
                      and(
                        eq(countries.code, visaEligibility.passportCode),
                        eq(countries.isActive, true),
                        isNull(countries.deletedAt)
                      )
                    )
                )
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
        const db = getDb();

        const results = await db
          .select({
            id: visaTypes.id,
            destinationCode: visaTypes.destinationCode,
            type: visaTypes.type,
            duration: visaTypes.duration,
            maxStay: visaTypes.maxStay,
            processingTime: visaTypes.processingTime,
            fee: visaTypes.fee,
            currency: visaTypes.currency,
            isFree: visaTypes.isFree,
            sourceUrl: visaTypes.sourceUrl,
            lastVerifiedAt: visaTypes.lastVerifiedAt,
            maxStaySourceUrl: visaTypes.maxStaySourceUrl,
            maxStayUpdatedAt: visaTypes.maxStayUpdatedAt,
            requiresInterview: visaTypes.requiresInterview,
            isMultiEntry: visaTypes.isMultiEntry,
            requirements: visaTypes.requirements,
            documents: visaTypes.documents,
            // Localized text from visa_types_i18n; null means "use the base row".
            localizedRequirements: visaTypesI18n.requirements,
            localizedDocuments: visaTypesI18n.documents,
            name: visaTypesI18n.name,
            description: visaTypesI18n.description,
            destinationName: countriesI18n.name,
          })
          .from(visaTypes)
          .leftJoin(
            visaTypesI18n,
            and(
              eq(visaTypes.id, visaTypesI18n.visaTypeId),
              eq(visaTypesI18n.locale, locale)
            )
          )
          .innerJoin(countries, eq(visaTypes.destinationCode, countries.code))
          .leftJoin(
            countriesI18n,
            and(
              eq(countries.code, countriesI18n.countryCode),
              eq(countriesI18n.locale, locale)
            )
          )
          .where(
            and(
              eq(visaTypes.isActive, true),
              isNull(visaTypes.deletedAt),
              eq(countries.isActive, true),
              isNull(countries.deletedAt)
            )
          )
          .orderBy(sql`RANDOM()`)
          .limit(limit);

        return results.map(result => ({
          id: result.id,
          type: result.type,
          duration: result.duration,
          maxStay: result.maxStay,
          processingTime: result.processingTime,
          fee: result.fee,
          currency: result.currency,
          isFree: result.isFree,
          sourceUrl: result.sourceUrl,
          lastVerifiedAt: result.lastVerifiedAt,
          maxStaySourceUrl: result.maxStaySourceUrl,
          maxStayUpdatedAt: result.maxStayUpdatedAt,
          requiresInterview: result.requiresInterview,
          isMultiEntry: result.isMultiEntry,
          requirements: result.localizedRequirements ?? result.requirements,
          documents: result.localizedDocuments ?? result.documents,
          name: result.name || formatVisaTypeLabel(result.type),
          description: result.description,
          destinationCode: result.destinationCode,
          destinationName: result.destinationName || result.destinationCode,
        }));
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
        const db = getDb();

        const results = await db
          .select({
            id: visaTypes.id,
            destinationCode: visaTypes.destinationCode,
            type: visaTypes.type,
            duration: visaTypes.duration,
            maxStay: visaTypes.maxStay,
            processingTime: visaTypes.processingTime,
            fee: visaTypes.fee,
            currency: visaTypes.currency,
            isFree: visaTypes.isFree,
            sourceUrl: visaTypes.sourceUrl,
            lastVerifiedAt: visaTypes.lastVerifiedAt,
            requiresInterview: visaTypes.requiresInterview,
            isMultiEntry: visaTypes.isMultiEntry,
            requirements: visaTypes.requirements,
            documents: visaTypes.documents,
            // Localized text from visa_types_i18n; null means "use the base row".
            localizedRequirements: visaTypesI18n.requirements,
            localizedDocuments: visaTypesI18n.documents,
            name: visaTypesI18n.name,
            description: visaTypesI18n.description,
            destinationName: countriesI18n.name,
          })
          .from(visaTypes)
          .leftJoin(
            visaTypesI18n,
            and(
              eq(visaTypes.id, visaTypesI18n.visaTypeId),
              eq(visaTypesI18n.locale, locale)
            )
          )
          .innerJoin(countries, eq(visaTypes.destinationCode, countries.code))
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
              eq(visaTypes.isActive, true),
              isNull(visaTypes.deletedAt),
              eq(countries.isActive, true),
              isNull(countries.deletedAt)
            )
          )
          .orderBy(desc(visaTypes.createdAt));

        return results.map(result => ({
          id: result.id,
          type: result.type,
          duration: result.duration,
          maxStay: result.maxStay,
          processingTime: result.processingTime,
          fee: result.fee,
          currency: result.currency,
          isFree: result.isFree,
          sourceUrl: result.sourceUrl,
          lastVerifiedAt: result.lastVerifiedAt,
          requiresInterview: result.requiresInterview,
          isMultiEntry: result.isMultiEntry,
          requirements: result.localizedRequirements ?? result.requirements,
          documents: result.localizedDocuments ?? result.documents,
          name: result.name || formatVisaTypeLabel(result.type),
          description: result.description,
          destinationCode: result.destinationCode,
          destinationName: result.destinationName || result.destinationCode,
        }));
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
        const db = getDb();

        const results = await db
          .select({
            id: visaTypes.id,
            destinationCode: visaTypes.destinationCode,
            type: visaTypes.type,
            duration: visaTypes.duration,
            maxStay: visaTypes.maxStay,
            processingTime: visaTypes.processingTime,
            fee: visaTypes.fee,
            currency: visaTypes.currency,
            isFree: visaTypes.isFree,
            sourceUrl: visaTypes.sourceUrl,
            lastVerifiedAt: visaTypes.lastVerifiedAt,
            requiresInterview: visaTypes.requiresInterview,
            isMultiEntry: visaTypes.isMultiEntry,
            requirements: visaTypes.requirements,
            documents: visaTypes.documents,
            // Localized text from visa_types_i18n; null means "use the base row".
            localizedRequirements: visaTypesI18n.requirements,
            localizedDocuments: visaTypesI18n.documents,
            name: visaTypesI18n.name,
            description: visaTypesI18n.description,
            destinationName: countriesI18n.name,
          })
          .from(visaTypes)
          .leftJoin(
            visaTypesI18n,
            and(
              eq(visaTypes.id, visaTypesI18n.visaTypeId),
              eq(visaTypesI18n.locale, locale)
            )
          )
          .innerJoin(countries, eq(visaTypes.destinationCode, countries.code))
          .leftJoin(
            countriesI18n,
            and(
              eq(countries.code, countriesI18n.countryCode),
              eq(countriesI18n.locale, locale)
            )
          )
          .where(
            and(
              eq(visaTypes.isActive, true),
              isNull(visaTypes.deletedAt),
              eq(countries.isActive, true),
              isNull(countries.deletedAt)
            )
          )
          .orderBy(desc(visaTypes.createdAt));

        return results.map(result => ({
          id: result.id,
          type: result.type,
          duration: result.duration,
          maxStay: result.maxStay,
          processingTime: result.processingTime,
          fee: result.fee,
          currency: result.currency,
          isFree: result.isFree,
          sourceUrl: result.sourceUrl,
          lastVerifiedAt: result.lastVerifiedAt,
          requiresInterview: result.requiresInterview,
          isMultiEntry: result.isMultiEntry,
          requirements: result.localizedRequirements ?? result.requirements,
          documents: result.localizedDocuments ?? result.documents,
          name: result.name || formatVisaTypeLabel(result.type),
          description: result.description,
          destinationCode: result.destinationCode,
          destinationName: result.destinationName || result.destinationCode,
        }));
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
        const db = getDb();

        const results = await db
          .select({
            id: visaTypes.id,
            destinationCode: visaTypes.destinationCode,
            type: visaTypes.type,
            duration: visaTypes.duration,
            maxStay: visaTypes.maxStay,
            processingTime: visaTypes.processingTime,
            fee: visaTypes.fee,
            currency: visaTypes.currency,
            isFree: visaTypes.isFree,
            sourceUrl: visaTypes.sourceUrl,
            lastVerifiedAt: visaTypes.lastVerifiedAt,
            requiresInterview: visaTypes.requiresInterview,
            isMultiEntry: visaTypes.isMultiEntry,
            requirements: visaTypes.requirements,
            documents: visaTypes.documents,
            // Localized text from visa_types_i18n; null means "use the base row".
            localizedRequirements: visaTypesI18n.requirements,
            localizedDocuments: visaTypesI18n.documents,
            name: visaTypesI18n.name,
            description: visaTypesI18n.description,
            destinationName: countriesI18n.name,
          })
          .from(visaTypes)
          .leftJoin(
            visaTypesI18n,
            and(
              eq(visaTypes.id, visaTypesI18n.visaTypeId),
              eq(visaTypesI18n.locale, locale)
            )
          )
          .innerJoin(countries, eq(visaTypes.destinationCode, countries.code))
          .leftJoin(
            countriesI18n,
            and(
              eq(countries.code, countriesI18n.countryCode),
              eq(countriesI18n.locale, locale)
            )
          )
          .where(
            and(
              eq(visaTypes.id, visaTypeId),
              eq(visaTypes.isActive, true),
              isNull(visaTypes.deletedAt),
              eq(countries.isActive, true),
              isNull(countries.deletedAt)
            )
          )
          .limit(1);

        if (results.length === 0) {
          return null;
        }

        const result = results[0];
        return {
          id: result.id,
          type: result.type,
          duration: result.duration,
          maxStay: result.maxStay,
          processingTime: result.processingTime,
          fee: result.fee,
          currency: result.currency,
          isFree: result.isFree,
          sourceUrl: result.sourceUrl,
          lastVerifiedAt: result.lastVerifiedAt,
          requiresInterview: result.requiresInterview,
          isMultiEntry: result.isMultiEntry,
          requirements: result.localizedRequirements ?? result.requirements,
          documents: result.localizedDocuments ?? result.documents,
          name: result.name || formatVisaTypeLabel(result.type),
          description: result.description,
          destinationCode: result.destinationCode,
          destinationName: result.destinationName || result.destinationCode,
        };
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
 * Affiliate partner types for routing CTA clicks to partner services
 */
export interface AffiliatePartnerInfo {
  id: number;
  name: string;
  domain: string;
  baseUrl: string;
  slug: string;
  logoUrl: string | null;
  commissionRate: number | null;
  priority: number;
  isActive: boolean;
  isAvailable: boolean;
  countryRestrictions: string | null;
}

export interface AffiliateRoutingResult {
  primaryPartner: AffiliatePartnerInfo | null;
  fallbackPartners: AffiliatePartnerInfo[];
}

/**
 * Dynamic affiliate router helper that selects the appropriate partner URL
 * based on eligibility status and interview requirements, with destinationCode
 * and passportCode pre-populated.
 */
export function getAffiliateCtaUrl({
  destinationCode,
  passportCode,
  eligibilityStatus,
  visaType,
  requiresInterview,
  partnerSlug,
  locale,
}: {
  destinationCode: string;
  passportCode?: string;
  eligibilityStatus?: EligibilityStatus;
  visaType?: string;
  requiresInterview?: boolean;
  partnerSlug?: string;
  locale: string;
}): string {
  const resolvedSlug =
    partnerSlug ||
    (eligibilityStatus === "visa_free"
      ? "airalo"
      : requiresInterview
        ? "veezaportal"
        : "iVisa");

  return generateAffiliateUrl({
    partnerSlug: resolvedSlug,
    destinationCode: destinationCode.trim().toUpperCase(),
    passportCode: passportCode ? passportCode.trim().toUpperCase() : undefined,
    visaType,
    locale,
  });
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
        const db = getDb();

        const results = await db
          .select({
            id: affiliatePartners.id,
            name: affiliatePartners.name,
            domain: affiliatePartners.domain,
            baseUrl: affiliatePartners.baseUrl,
            slug: affiliatePartners.slug,
            logoUrl: affiliatePartners.logoUrl,
            commissionRate: affiliatePartners.commissionRate,
            priority: affiliatePartners.priority,
            isActive: affiliatePartners.isActive,
            isAvailable: affiliatePartners.isAvailable,
            countryRestrictions: affiliatePartners.countryRestrictions,
            visaTypeAvailable: visaTypeAffiliatePartners.isAvailable,
            visaTypePrimary: visaTypeAffiliatePartners.isPrimary,
          })
          .from(affiliatePartners)
          .leftJoin(
            visaTypeAffiliatePartners,
            and(
              eq(
                affiliatePartners.id,
                visaTypeAffiliatePartners.affiliatePartnerId
              ),
              eq(visaTypeAffiliatePartners.visaTypeId, visaTypeId),
              isNull(visaTypeAffiliatePartners.deletedAt)
            )
          )
          .where(
            and(
              eq(affiliatePartners.isActive, true),
              eq(affiliatePartners.isAvailable, true),
              isNull(affiliatePartners.deletedAt),
              eq(visaTypeAffiliatePartners.isAvailable, true)
            )
          )
          .orderBy(asc(affiliatePartners.priority));

        const primaryPartner =
          results.find(r => r.visaTypePrimary) ?? results[0] ?? null;
        const fallbackPartners = results.filter(
          r => r.id !== primaryPartner?.id
        );

        return {
          primaryPartner: primaryPartner
            ? {
                id: primaryPartner.id,
                name: primaryPartner.name,
                domain: primaryPartner.domain,
                baseUrl: primaryPartner.baseUrl,
                slug: primaryPartner.slug,
                logoUrl: primaryPartner.logoUrl ?? null,
                commissionRate: primaryPartner.commissionRate ?? null,
                priority: primaryPartner.priority,
                isActive: primaryPartner.isActive,
                isAvailable: primaryPartner.isAvailable,
                countryRestrictions: primaryPartner.countryRestrictions,
              }
            : null,
          fallbackPartners: fallbackPartners.map(r => ({
            id: r.id,
            name: r.name,
            domain: r.domain,
            baseUrl: r.baseUrl,
            slug: r.slug,
            logoUrl: r.logoUrl ?? null,
            commissionRate: r.commissionRate ?? null,
            priority: r.priority,
            isActive: r.isActive,
            isAvailable: r.isAvailable,
            countryRestrictions: r.countryRestrictions,
          })),
        };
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

/**
 * Check if any affiliate partner is available for a given visa type
 *
 * @param visaTypeId - ID of the visa type
 * @returns true if at least one affiliate partner is available
 */
export async function hasAffiliatePartner(
  visaTypeId: number
): Promise<boolean> {
  const result = await getAffiliatePartnersForVisaType(visaTypeId);
  return result.primaryPartner !== null || result.fallbackPartners.length > 0;
}
