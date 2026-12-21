/**
 * CollectionPage schema.
 */

export interface CollectionPageItem {
  name: string;
  url: string;
  image?: string;
  description?: string;
}

/**
 * Generate collection page JSON-LD with ItemList
 */
export function generateCollectionPageJsonLd(page: {
  name: string;
  description?: string;
  url: string;
  items: CollectionPageItem[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: page.name,
    ...(page.description && { description: page.description }),
    url: page.url,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: page.items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        url: item.url,
        ...(item.image && { image: item.image }),
        ...(item.description && { description: item.description }),
      })),
    },
  };
}
