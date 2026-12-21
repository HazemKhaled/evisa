import { languages } from "@/app/i18n/settings";
import { env } from "@/lib/consts";
import {
  getDestinationsForSitemap,
  validateCountryCode,
} from "@/lib/services/country-service";
import { getSourcedEligibilityPairs } from "@/lib/services/visa-service";
import { toVisaSlug } from "@/lib/utils/visa-type-utils";

import {
  getActiveVisaTypesForSitemap,
  getBlogPostsForSitemap,
} from "./loaders";
import type { SitemapUrlEntry } from "./xml";

/**
 * High-priority passport-destination combinations served at
 * /d/{destination}/p/{passport} (lowercase, matching the page canonical).
 */
export const HIGH_PRIORITY_PASSPORTS = [
  "US",
  "GB",
  "DE",
  "FR",
  "ES",
  "IT",
  "PT",
  "RU",
  "AE",
  "SA",
  "EG",
  "IN",
  "CA",
  "AU",
  "BR",
] as const;

function destinationsWithPublishedPosts(
  posts: { destinations?: string[] }[]
): Set<string> {
  const codes = new Set<string>();
  for (const post of posts) {
    for (const raw of post.destinations ?? []) {
      // Do not normalize case — page filters are case-sensitive, so only
      // already-valid ISO2 codes count as having posts.
      const code = validateCountryCode(raw.trim());
      if (code) codes.add(code);
    }
  }
  return codes;
}

/**
 * Build destination sitemap entries for a single locale.
 * Destination blog URLs are included only when that destination has ≥1 published post.
 * Invalid destination codes are skipped.
 */
export async function buildDestinationSitemapEntries(
  locale: string
): Promise<SitemapUrlEntry[]> {
  const base = env.baseUrl;
  const destinationCodes = await getDestinationsForSitemap();
  const visaTypes = await getActiveVisaTypesForSitemap();
  // Passport pages are listed only where a sourced eligibility row exists. A
  // pair with no row is not published (the page answers 404), and a sitemap
  // that advertises it sends crawlers to a dead URL.
  const sourcedPairs = await getSourcedEligibilityPairs(
    HIGH_PRIORITY_PASSPORTS
  );

  const postsByLocale = await Promise.all(
    languages.map(async lang => ({
      locale: lang,
      destinations: destinationsWithPublishedPosts(
        await getBlogPostsForSitemap(lang)
      ),
    }))
  );

  const destinationsWithPosts =
    postsByLocale.find(entry => entry.locale === locale)?.destinations ??
    new Set<string>();

  const visasByDestination = new Map<string, string[]>();
  for (const visa of visaTypes) {
    const code = validateCountryCode(visa.destinationCode);
    if (!code) continue;
    const types = visasByDestination.get(code) ?? [];
    types.push(visa.type);
    visasByDestination.set(code, types);
  }

  const urls: SitemapUrlEntry[] = [];

  const listAlternates: Record<string, string> = {};
  languages.forEach(lang => {
    listAlternates[lang] = `${base}/${lang}/d`;
  });
  urls.push({
    loc: `${base}/${locale}/d`,
    changeFrequency: "daily",
    priority: 0.8,
    alternates: listAlternates,
  });

  for (const rawCode of destinationCodes) {
    const code = validateCountryCode(rawCode);
    if (!code) continue;

    const detailAlternates: Record<string, string> = {};
    languages.forEach(lang => {
      detailAlternates[lang] = `${base}/${lang}/d/${code}`;
    });

    urls.push({
      loc: `${base}/${locale}/d/${code}`,
      changeFrequency: "weekly",
      priority: 0.9,
      alternates: detailAlternates,
    });

    if (destinationsWithPosts.has(code)) {
      const blogAlternates: Record<string, string> = {};
      for (const { locale: lang, destinations } of postsByLocale) {
        if (destinations.has(code)) {
          blogAlternates[lang] = `${base}/${lang}/d/${code}/blog`;
        }
      }
      urls.push({
        loc: `${base}/${locale}/d/${code}/blog`,
        changeFrequency: "weekly",
        priority: 0.7,
        alternates: blogAlternates,
      });
    }

    // High-priority passport-destination combinations (/d/[destination]/p/[passport]).
    // The canonical URL uses uppercase ISO codes: a lowercase path answers 301 to
    // the uppercase one, and a sitemap that lists redirects sends crawlers through
    // a second hop for every entry.
    for (const passportCode of HIGH_PRIORITY_PASSPORTS) {
      if (passportCode.toUpperCase() === code.toUpperCase()) continue;
      if (!sourcedPairs.has(`${code.toUpperCase()}:${passportCode}`)) continue;

      const passportAlternates: Record<string, string> = {};
      languages.forEach(lang => {
        passportAlternates[lang] =
          `${base}/${lang}/d/${code}/p/${passportCode}`;
      });

      urls.push({
        loc: `${base}/${locale}/d/${code}/p/${passportCode}`,
        changeFrequency: "weekly",
        priority: 0.8,
        alternates: passportAlternates,
      });
    }

    const visas = visasByDestination.get(code) ?? [];
    for (const visaType of visas) {
      const visaSlug = toVisaSlug(visaType);
      const visaAlternates: Record<string, string> = {};
      languages.forEach(lang => {
        visaAlternates[lang] = `${base}/${lang}/d/${code}/v/${visaSlug}`;
      });

      urls.push({
        loc: `${base}/${locale}/d/${code}/v/${visaSlug}`,
        changeFrequency: "monthly",
        priority: 0.8,
        alternates: visaAlternates,
      });
    }
  }

  return urls;
}
