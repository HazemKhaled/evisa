/**
 * BreadcrumbList schema.
 */

export interface BreadcrumbList {
  itemListElement: {
    "@type": "ListItem";
    position: number;
    name: string;
    item: string;
  }[];
}

/**
 * Generate breadcrumb list JSON-LD
 */
export function generateBreadcrumbListJsonLd(breadcrumb: BreadcrumbList) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumb.itemListElement,
  };
}

/**
 * Generate breadcrumb data with translations
 */
export function generateBreadcrumbData(
  items: { name: string; url: string }[]
): BreadcrumbList {
  return {
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}
