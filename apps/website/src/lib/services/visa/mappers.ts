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
  queryRandomVisaTypes,
  queryVisaTypeById,
  queryVisaTypesByDestination,
} from "./queries";
import type { AffiliateRoutingResult, VisaTypeWithI18n } from "./types";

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
