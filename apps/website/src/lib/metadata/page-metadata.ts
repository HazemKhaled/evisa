import { type Metadata } from "next";

import { defaultOpenGraphImages } from "@/lib/seo-metadata";

/**
 * Miss metadata for a page that has nothing to show.
 *
 * A miss must not keep the layout's canonical and must not be indexed, and
 * every miss in this app answers with the same two fields. They live here so a
 * change to the rule lands on all of them at once.
 */
export function notFoundMetadata(
  title: string,
  description?: string
): Metadata {
  return {
    title,
    ...(description ? { description } : {}),
    robots: { index: false, follow: false },
    alternates: { canonical: null },
  };
}

interface BlogListingMetadataArgs {
  title: string;
  description: string;
  keywords: string;
  /** Canonical and language alternates for the page. */
  alternates: { canonical?: string; languages?: Record<string, string> };
  /** Site name, used as the alt text of the default Open Graph image. */
  brandName: string;
  /** Set when the social card should say something other than the page title. */
  openGraphTitle?: string;
  robots?: Metadata["robots"];
}

/**
 * Metadata for the blog listings: the index, its paginated pages, the tag
 * archives and a destination's blog.
 *
 * They share one description, keyword and Open Graph treatment, and differ
 * only in how their title and canonical are built, which the caller passes in.
 */
export function blogListingMetadata({
  title,
  description,
  keywords,
  alternates,
  brandName,
  openGraphTitle,
  robots,
}: BlogListingMetadataArgs): Metadata {
  return {
    title,
    description,
    keywords,
    ...(robots ? { robots } : {}),
    alternates,
    openGraph: {
      ...(openGraphTitle ? { title: openGraphTitle } : {}),
      url: alternates.canonical,
      images: defaultOpenGraphImages(brandName),
    },
  };
}
