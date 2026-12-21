/**
 * WebSite schema.
 */

import { env } from "../consts";

export interface WebSite {
  name: string;
  url: string;
  description?: string;
  potentialAction?: {
    "@type": "SearchAction";
    target:
      | string
      | {
          "@type": "EntryPoint";
          urlTemplate: string;
        };
    "query-input": string;
  };
}

/**
 * Generate website JSON-LD
 */
export function generateWebSiteJsonLd(website: WebSite) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: website.name,
    url: website.url,
    ...(website.description && { description: website.description }),
    ...(website.potentialAction && {
      potentialAction: website.potentialAction,
    }),
  };
}

/**
 * Generate website data with translations
 */
export function generateWebSiteData(t: (key: string) => string): WebSite {
  const baseUrl = env.baseUrl;
  return {
    name: t("jsonld.website.name"),
    url: baseUrl,
    description: t("jsonld.website.description"),
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${baseUrl}/search?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}
