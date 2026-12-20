import { languages } from "@/app/i18n/settings";
import { env } from "@/lib/consts";
import { getPassportCodesWithEligibility } from "@/lib/services/visa-service";

import type { SitemapUrlEntry } from "./xml";

/**
 * Build passport hub sitemap entries for a single locale.
 * Hub URLs are served at /[locale]/passport/[iso] (UPPERCASE ISO-2, matching
 * the page canonical and site convention). Every passport with at least one
 * active eligibility row is listed - no hand-picked subset.
 */
export async function buildPassportSitemapEntries(
  locale: string
): Promise<SitemapUrlEntry[]> {
  const base = env.baseUrl;

  const urls: SitemapUrlEntry[] = [];

  const passportCodes = await getPassportCodesWithEligibility();

  for (const passportCode of passportCodes) {
    const alternates: Record<string, string> = {};
    languages.forEach(lang => {
      alternates[lang] = `${base}/${lang}/passport/${passportCode}`;
    });

    urls.push({
      loc: `${base}/${locale}/passport/${passportCode}`,
      changeFrequency: "weekly",
      priority: 0.8,
      alternates,
    });
  }

  return urls;
}
