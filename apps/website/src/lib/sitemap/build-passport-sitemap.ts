import { languages } from "@/app/i18n/settings";
import { env } from "@/lib/consts";

import { HIGH_PRIORITY_PASSPORTS } from "./build-destination-sitemap";
import type { SitemapUrlEntry } from "./xml";

/**
 * Build passport hub sitemap entries for a single locale.
 * Hub URLs are served at /[locale]/p/[passport] (UPPERCASE ISO-2,
 * matching the page canonical and site convention).
 */
export async function buildPassportSitemapEntries(
  locale: string
): Promise<SitemapUrlEntry[]> {
  const base = env.baseUrl;

  const urls: SitemapUrlEntry[] = [];

  for (const passportCode of HIGH_PRIORITY_PASSPORTS) {
    const alternates: Record<string, string> = {};
    languages.forEach(lang => {
      alternates[lang] = `${base}/${lang}/p/${passportCode}`;
    });

    urls.push({
      loc: `${base}/${locale}/p/${passportCode}`,
      changeFrequency: "weekly",
      priority: 0.8,
      alternates,
    });
  }

  return urls;
}
