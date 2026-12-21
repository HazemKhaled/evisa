/**
 * Country service entry point.
 *
 * Service for country-related database operations
 * Provides testable, reusable database query abstractions
 *
 * The cached readers live in `./country/cache`, the uncached reads and the
 * validators in `./country/queries`, the domain types in `./country/types`.
 * What stays here is the entry points that are not cached reads.
 */

import {
  and,
  countries,
  countriesI18n,
  eq,
  getDb,
  inArray,
  isNull,
  or,
  selectInChunks,
  sql,
} from "@repo/database";

import { getDestinationDetails } from "./country/cache";
import type {
  CountryWithI18n,
  DestinationWithVisaTypes,
} from "./country/types";

export * from "./country/cache";
export { validateCountryCode } from "./country/queries";
export * from "./country/types";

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
        updatedAt: countries.updatedAt,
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
      updatedAt: result.updatedAt,
    }));
  } catch (error) {
    console.warn(`Failed to search countries with query "${query}":`, error);
    throw error;
  }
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
