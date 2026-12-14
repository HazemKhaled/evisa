import type { Metadata } from "next";

import { env } from "@/lib/consts";
import { buildTagUrl } from "@/lib/utils/urls";

/** Soft SERP limit used when fitting `title | brand` document titles. */
export const DOCUMENT_TITLE_MAX_LENGTH = 65;

/** Tag archives below this post count are noindex and omitted from sitemaps. */
export const MIN_INDEXABLE_TAG_POSTS = 3;

/**
 * Resolve a tag chip's link target in the given locale.
 * Returns null when the tag is not indexable there (fewer than
 * MIN_INDEXABLE_TAG_POSTS posts), so templates can render the chip as a
 * non-link badge instead of linking to a noindex archive.
 * Without an indexable set the tag is treated as linkable.
 */
export function resolveTagLinkHref(
  tag: string,
  locale: string,
  indexableTags?: string[]
): string | null {
  if (indexableTags && !indexableTags.includes(tag)) {
    return null;
  }
  return buildTagUrl(locale, tag);
}

type OpenGraphImages = NonNullable<
  NonNullable<Metadata["openGraph"]>["images"]
>;

function truncateAtWordBoundary(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  const ellipsis = "...";
  const budget = Math.max(1, maxLength - ellipsis.length);
  const clipped = text
    .substring(0, budget)
    .replace(/\s+\S*$/, "")
    .trimEnd();
  return `${clipped || text.substring(0, budget)}${ellipsis}`;
}

/**
 * Fit the page-title segment so `segment | brand` stays within maxLength.
 */
export function fitPageTitleSegment(
  pageTitle: string,
  brandName: string,
  maxLength: number = DOCUMENT_TITLE_MAX_LENGTH
): string {
  const overhead = ` | ${brandName}`.length;
  const maxSegment = Math.max(12, maxLength - overhead);
  if (pageTitle.length <= maxSegment) {
    return pageTitle;
  }
  return truncateAtWordBoundary(pageTitle, maxSegment);
}

/**
 * Full document title that bypasses the layout title template when needed.
 */
export function buildDocumentTitle(
  pageTitle: string,
  brandName: string,
  maxLength: number = DOCUMENT_TITLE_MAX_LENGTH
): string {
  return `${fitPageTitleSegment(pageTitle, brandName, maxLength)} | ${brandName}`;
}

/**
 * Default Open Graph image used when a page or entity has no hero/cover.
 */
export function defaultOpenGraphImages(alt: string): OpenGraphImages {
  return [
    {
      url: `${env.baseUrl}/icon.svg`,
      width: 1200,
      height: 630,
      alt,
    },
  ];
}

/**
 * Prefer a primary image URL; fall back to the site default OG image.
 */
export function resolveOpenGraphImages(
  primary: string | null | undefined,
  alt: string
): OpenGraphImages {
  if (primary) {
    return [
      {
        url: primary,
        width: 1200,
        height: 630,
        alt,
      },
    ];
  }
  return defaultOpenGraphImages(alt);
}

/**
 * Twitter `images` expects a string list; mirror the OG primary/default URL.
 */
export function resolveTwitterImages(
  primary: string | null | undefined
): string[] {
  return [primary || `${env.baseUrl}/icon.svg`];
}
