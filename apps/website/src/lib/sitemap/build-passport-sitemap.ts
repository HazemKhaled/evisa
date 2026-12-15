import { languages } from "@/app/i18n/settings";
import { env } from "@/lib/consts";

import { HIGH_PRIORITY_PASSPORTS } from "./build-destination-sitemap";
import type { SitemapUrlEntry } from "./xml";

/**
 * Build passport hub sitemap entries for a single locale.
 * Hub URLs are served at /[locale]/p/[passport] (lowercase, matching the
 * page canonical) for the high-priority passports.
 */
export async function buildPassportSitemapEntries(
  locale: string
): Promise<SitemapUrlEntry[]> {
  const base = env.baseUrl;

  const urls: SitemapUrlEntry[] = [];

  for (const passportCode of HIGH_PRIORITY_PASSPORTS) {
    const passLower = passportCode.toLowerCase();

    const alternates: Record<string, string> = {};
    languages.forEach(lang => {
      alternates[lang] = `${base}/${lang}/p/${passLower}`;
    });

    urls.push({
      loc: `${base}/${locale}/p/${passLower}`,
      changeFrequency: "weekly",
      priority: 0.8,
      alternates,
    });
  }

  return urls;
}
