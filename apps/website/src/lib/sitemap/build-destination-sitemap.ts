import { languages } from "@/app/i18n/settings";
import { env } from "@/lib/consts";
import {
  getDestinationsForSitemap,
  validateCountryCode,
} from "@/lib/services/country-service";
import { toVisaSlug } from "@/lib/utils/visa-type-utils";

import {
  getActiveVisaTypesForSitemap,
  getBlogPostsForSitemap,
} from "./loaders";
import type { SitemapUrlEntry } from "./xml";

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
  const blogPosts = await getBlogPostsForSitemap(locale);

  const visasByDestination = new Map<string, string[]>();
  for (const visa of visaTypes) {
    const code = validateCountryCode(visa.destinationCode);
    if (!code) continue;
    const types = visasByDestination.get(code) ?? [];
    types.push(visa.type);
    visasByDestination.set(code, types);
  }

  const destinationsWithPosts = new Set<string>();
  for (const post of blogPosts) {
    for (const raw of post.destinations ?? []) {
      const code = validateCountryCode(raw.trim().toUpperCase());
      if (code) destinationsWithPosts.add(code);
    }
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
      languages.forEach(lang => {
        blogAlternates[lang] = `${base}/${lang}/d/${code}/blog`;
      });
      urls.push({
        loc: `${base}/${locale}/d/${code}/blog`,
        changeFrequency: "weekly",
        priority: 0.7,
        alternates: blogAlternates,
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
