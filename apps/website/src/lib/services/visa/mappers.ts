/**
 * The shaping behind the cached visa entries.
 *
 * A function here takes what `./queries` returned and returns what the caller
 * gets. Nothing here touches the database or the cache, so a change in shape is
 * reviewable on its own.
 */

import { formatVisaTypeLabel } from "@/lib/utils/visa-type-utils";

import type {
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
  PassportDestinationEntry,
  PassportDestinationStatus,
  PassportMobilitySummary,
  VisaTypeWithI18n,
} from "./types";

/**
 * Passport codes, normalized and filtered to two-letter codes.
 *
 * The filter is not cosmetic: a row can carry a code that is null or not an
 * ISO code, and the sitemap must not advertise a page for one.
 */
export function mapPassportCodesWithEligibility(
  rows: Awaited<ReturnType<typeof queryPassportCodesWithEligibility>>
): string[] {
  return rows
    .map(row => row.passportCode?.trim().toUpperCase())
    .filter((code): code is string => Boolean(code) && /^[A-Z]{2}$/.test(code))
    .sort();
}

/** Country codes with their localized name, normalized. */
export function mapActiveCountryNames(
  rows: Awaited<ReturnType<typeof queryActiveCountryNames>>
): { code: string; name: string }[] {
  return rows.map(row => ({
    code: (row.code ?? "").trim().toUpperCase(),
    name: row.name ?? "",
  }));
}

/** One row per passport, for the passport index. */
export interface PassportIndexStat {
  passportCode: string;
  destinationCount: number;
  mobilityScore: number;
}

/**
 * Normalizes the codes and coerces the two aggregates to numbers: the driver
 * hands `count` and `sum` back as strings on some paths, and a string reaching
 * the index would sort and render wrong.
 */
export function mapPassportIndexStats(
  rows: Awaited<ReturnType<typeof queryPassportIndexStats>>
): PassportIndexStat[] {
  return rows.map(row => ({
    passportCode: (row.passportCode ?? "").trim().toUpperCase(),
    destinationCount: Number(row.destinationCount) || 0,
    mobilityScore: Number(row.mobilityScore) || 0,
  }));
}

/**
 * Localized fields win when the locale has them, and the label falls back to
 * the generated one when a row has no name. The destination name falls back to
 * the code rather than to an empty string, so a card never renders blank.
 */
export function mapRandomVisaTypes(
  rows: Awaited<ReturnType<typeof queryRandomVisaTypes>>
): VisaTypeWithI18n[] {
  return rows.map(result => ({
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
}

/** Same shaping as `mapRandomVisaTypes`, without the two max-stay source fields. */
export function mapVisaTypesByDestination(
  rows: Awaited<ReturnType<typeof queryVisaTypesByDestination>>
): VisaTypeWithI18n[] {
  return rows.map(mapVisaTypeRow);
}

/** Every active visa type, same shaping as the destination list. */
export function mapAllVisaTypes(
  rows: Awaited<ReturnType<typeof queryAllVisaTypes>>
): VisaTypeWithI18n[] {
  return rows.map(mapVisaTypeRow);
}

/**
 * One row to one visa type. Shared by the destination list and the all-types
 * list: the two selects return the same columns, so the shaping is the same
 * function rather than two copies that drift.
 */
function mapVisaTypeRow(
  result: Awaited<ReturnType<typeof queryVisaTypesByDestination>>[number]
): VisaTypeWithI18n {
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
}

/**
 * One row or nothing. The empty case is the not-found page, so it returns null
 * rather than throwing.
 */
export function mapVisaTypeById(
  rows: Awaited<ReturnType<typeof queryVisaTypeById>>
): VisaTypeWithI18n | null {
  if (rows.length === 0) {
    return null;
  }

  return mapVisaTypeRow(rows[0]);
}

/**
 * The primary partner is the one flagged primary for this visa type, else the
 * highest-priority row. Everything else is a fallback, and the primary is
 * excluded from that list by id so a partner never appears twice.
 */
export function mapAffiliatePartnersForVisaType(
  rows: Awaited<ReturnType<typeof queryAffiliatePartnersForVisaType>>
): AffiliateRoutingResult {
  const primaryPartner = rows.find(r => r.visaTypePrimary) ?? rows[0] ?? null;
  const fallbackPartners = rows.filter(r => r.id !== primaryPartner?.id);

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
}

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
 * Folds the destination rows into one entry per destination, taking the most
 * permissive status when a destination has several eligibility rows, then
 * counts and sorts them.
 *
 * `normalizedPassport` is needed because the destination list excludes the
 * passport's own country, which the read cannot know about.
 */
export function mapPassportMobility(
  result: Awaited<ReturnType<typeof queryPassportMobility>>,
  normalizedPassport: string
): PassportMobilitySummary | null {
  const [rows, passportResult] = result;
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
    // A destination we hold rows for but cannot source is shown as "No data"
    // rather than counted in a status bucket: the tiles then sum to the same
    // sourced set the score is out of, and the score cannot count a row the
    // page says it does not count.
    statusCounts[
      hasSourcedRecord(destination) ? destination.eligibilityStatus : "unknown"
    ] += 1;
  }
  const mobilityScore = MOBILITY_STATUSES.reduce(
    (sum, status) => sum + statusCounts[status],
    0
  );

  // The denominator counts what the numerator counts: destinations with a
  // sourced record. The rest are stated separately rather than folded into a
  // total that would then disagree with the score.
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
    unsourcedDestinationCount: destinations.length - sourcedDestinationCount,
    statusCounts,
    dataAsOf,
  };
}
