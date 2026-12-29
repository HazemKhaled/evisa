/**
 * Visa service entry point.
 *
 * The cached readers live in `./visa/cache`, the domain types in
 * `./visa/types`. What stays here is the logic that is not a cached read.
 */

import {
  and,
  countries,
  eq,
  getDb,
  inArray,
  isNotNull,
  isNull,
  sql,
  visaEligibility,
  visaTypes,
} from "@repo/database";

import { generateAffiliateUrl } from "./affiliate-url";
import {
  checkVisaEligibility,
  getAffiliatePartnersForVisaType,
} from "./visa/cache";
import type { EligibilityStatus, VisaTypeWithEligibility } from "./visa/types";

export { generateAffiliateUrl };

export * from "./visa/cache";
export * from "./visa/types";

export const getVisaEligibility = checkVisaEligibility;

/** Per-destination visa situation for one passport, used by the passport hub. */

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
        sql`${visaEligibility.sourceUrls} is not null and ${visaEligibility.sourceUrls} <> '[]'`
      )
    );

  const pairs = new Set(
    rows
      .filter(row => row.destinationCode && row.passportCode)
      .map(
        row =>
          `${row.destinationCode.trim().toUpperCase()}:${row.passportCode.trim().toUpperCase()}`
      )
  );

  // A type open to every passport has no eligibility rows to read, so without
  // this it would contribute no pair at all and every destination that answers
  // only through it would drop out of the sitemap - a silent loss of pages the
  // site can genuinely answer for. Sourced the same way: it counts only with a
  // source URL behind it.
  const openTypes = await db
    .selectDistinct({ destinationCode: visaTypes.destinationCode })
    .from(visaTypes)
    .innerJoin(
      countries,
      and(
        eq(visaTypes.destinationCode, countries.code),
        eq(countries.isActive, true),
        isNull(countries.deletedAt)
      )
    )
    .where(
      and(
        eq(visaTypes.eligibilityScope, "all"),
        eq(visaTypes.isActive, true),
        isNull(visaTypes.deletedAt),
        isNotNull(visaTypes.sourceUrl)
      )
    );

  for (const row of openTypes) {
    if (!row.destinationCode) continue;
    const destination = row.destinationCode.trim().toUpperCase();
    for (const passport of normalized) {
      if (passport === destination) continue;
      pairs.add(`${destination}:${passport}`);
    }
  }

  return pairs;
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
