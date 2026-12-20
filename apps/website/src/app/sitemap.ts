import type { MetadataRoute } from "next";

import { languages } from "@/app/i18n/settings";
import { env } from "@/lib/consts";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = env.baseUrl;

  // Static pages that exist in all languages
  const staticPages = [
    "", // Home page
    "contact", // Contact page
    "about", // About us
    "terms", // Terms and conditions
    "privacy", // Privacy policy
    "data-sources", // Data sources and licences
    "d", // Destinations
    "passport", // Passport hub
  ];

  const urls: MetadataRoute.Sitemap = [];

  // Generate localized URLs for each static page
  staticPages.forEach(page => {
    // Home must be /en (not bare origin) so crawlers do not land on a redirect
    const primaryUrl = page === "" ? `${baseUrl}/en` : `${baseUrl}/en/${page}`;

    const alternates: Record<string, string> = {};
    languages.forEach(lang => {
      alternates[lang] =
        page === "" ? `${baseUrl}/${lang}` : `${baseUrl}/${lang}/${page}`;
    });
    alternates["x-default"] =
      page === "" ? `${baseUrl}/en` : `${baseUrl}/en/${page}`;

    urls.push({
      url: primaryUrl,
      lastModified: new Date(
        new Date().getFullYear(),
        new Date().getMonth(),
        1
      ),
      changeFrequency: page === "" ? "daily" : "monthly",
      priority: page === "" ? 1 : 0.8,
      alternates: {
        languages: alternates,
      },
    });
  });

  return urls;
}
