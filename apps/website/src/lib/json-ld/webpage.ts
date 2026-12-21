/**
 * WebPage schema.
 */

export interface WebPage {
  name: string;
  description?: string;
  url: string;
  isPartOf?: {
    name: string;
    url: string;
  };
  breadcrumb?: {
    itemListElement: {
      position: number;
      name: string;
      item: string;
    }[];
  };
  mainEntity?: Record<string, unknown>;
}

/**
 * Generate webpage JSON-LD
 */
export function generateWebPageJsonLd(webpage: WebPage) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: webpage.name,
    ...(webpage.description && { description: webpage.description }),
    url: webpage.url,
    ...(webpage.isPartOf && { isPartOf: webpage.isPartOf }),
    ...(webpage.breadcrumb && { breadcrumb: webpage.breadcrumb }),
    ...(webpage.mainEntity && { mainEntity: webpage.mainEntity }),
  };
}
