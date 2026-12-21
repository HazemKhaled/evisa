/**
 * The database reads behind the cached visa entries.
 *
 * A function here returns rows and nothing else: no shaping, no caching, no
 * fallbacks. The shaping lives in `./mappers`, the caching in `./cache`, which
 * keeps its own catch so an error still falls back the way it always did.
 */

import {
  affiliatePartners,
  and,
  asc,
  countries,
  countriesI18n,
  desc,
  eq,
  getDb,
  isNull,
  sql,
  visaEligibility,
  visaTypeAffiliatePartners,
  visaTypes,
  visaTypesI18n,
} from "@repo/database";

/** Passport codes that hold at least one active eligibility row. */
export async function queryPassportCodesWithEligibility() {
  const db = getDb();
  return db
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
      and(eq(visaEligibility.isActive, true), isNull(visaEligibility.deletedAt))
    );
}

/** Active countries with their localized name. */
export async function queryActiveCountryNames(locale: string) {
  const db = getDb();
  return db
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
}

/**
 * Per passport: how many destinations it reaches, and how many of those are
 * reachable without a visa in advance.
 *
 * One row per passport-destination pair first, then a group by passport. `max`
 * over the status column answers "is any row for this pair a reachable one",
 * which is what `count(distinct case when … then destination end)` counted.
 */
export async function queryPassportIndexStats() {
  const db = getDb();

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

  return db
    .select({
      passportCode: pairs.passportCode,
      destinationCount: sql<number>`count(*)`,
      mobilityScore: sql<number>`sum(${pairs.isMobile})`,
    })
    .from(pairs)
    .groupBy(pairs.passportCode);
}

/** A random sample of active visa types, for the home page. */
export async function queryRandomVisaTypes(locale: string, limit: number) {
  const db = getDb();
  return db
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
}

/** Active visa types for one destination, newest first. */
export async function queryVisaTypesByDestination(
  destinationCode: string,
  locale: string
) {
  const db = getDb();
  return db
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
}

/** Every active visa type, newest first. */
export async function queryAllVisaTypes(locale: string) {
  const db = getDb();
  return db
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
}

/** One active visa type by id, for its own page. */
export async function queryVisaTypeById(visaTypeId: number, locale: string) {
  const db = getDb();
  return db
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
}

/** Affiliate partners for one visa type, in priority order. */
export async function queryAffiliatePartnersForVisaType(visaTypeId: number) {
  const db = getDb();
  return db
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
        eq(affiliatePartners.id, visaTypeAffiliatePartners.affiliatePartnerId),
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
}

/**
 * Two reads for one passport: every destination with this passport's
 * eligibility row if there is one, and the passport country's own row.
 *
 * Returned together because they are independent and the caller needs both.
 */
export async function queryPassportMobility(
  normalizedPassport: string,
  locale: string
) {
  const db = getDb();

  return Promise.all([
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
      .where(and(eq(countries.isActive, true), isNull(countries.deletedAt))),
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
}
