/**
 * URL building utilities to eliminate duplication across the application
 * Provides consistent URL generation for different parts of the app
 */

import { env } from "../consts";

/**
 * Get the base URL for the application from environment variables
 * Falls back to the default domain if SITE_URL is not set
 */
export function getBaseUrl(): string {
  return env.baseUrl;
}

export interface BlogSearchParams {
  page?: string | number;
  tag?: string;
  destination?: string;
}

/**
 * Build a localized URL path with optional trailing slash
 */
export function buildLocalePath(locale: string, path = ""): string {
  const cleanPath = path.startsWith("/") ? path.slice(1) : path;
  return `/${locale}${cleanPath ? `/${cleanPath}` : ""}`;
}

/**
 * Build URL for blog pages with search parameters
 */
export function buildBlogUrl(
  locale: string,
  searchParams?: BlogSearchParams
): string {
  const pageNum = searchParams?.page != null ? Number(searchParams.page) : 1;
  const usePagePath = Number.isFinite(pageNum) && pageNum > 1;
  const basePath = usePagePath
    ? buildLocalePath(locale, `blog/page/${pageNum}`)
    : buildLocalePath(locale, "blog");

  if (!searchParams || Object.keys(searchParams).length === 0) {
    return basePath;
  }

  const urlSearchParams = new URLSearchParams();

  if (searchParams.tag) {
    urlSearchParams.set("tag", searchParams.tag);
  }

  if (searchParams.destination) {
    urlSearchParams.set("destination", searchParams.destination);
  }

  const queryString = urlSearchParams.toString();
  return queryString ? `${basePath}?${queryString}` : basePath;
}

/**
 * Build URL for destinations catalog with path-based pagination
 */
export function buildDestinationsUrl(
  locale: string,
  options?: { page?: string | number; search?: string; continent?: string }
): string {
  const pageNum = options?.page != null ? Number(options.page) : 1;
  const usePagePath = Number.isFinite(pageNum) && pageNum > 1;
  const basePath = usePagePath
    ? buildLocalePath(locale, `d/page/${pageNum}`)
    : buildLocalePath(locale, "d");

  if (!options) {
    return basePath;
  }

  const urlSearchParams = new URLSearchParams();
  if (options.search?.trim()) {
    urlSearchParams.set("search", options.search.trim());
  }
  if (options.continent?.trim() && options.continent.trim() !== "all") {
    urlSearchParams.set("continent", options.continent.trim());
  }
  const queryString = urlSearchParams.toString();
  return queryString ? `${basePath}?${queryString}` : basePath;
}

/**
 * Build URL for blog post by slug
 */
export function buildBlogPostUrl(locale: string, slug: string): string {
  return buildLocalePath(locale, `blog/${slug}`);
}

/**
 * Build URL for tag filtering
 */
export function buildTagUrl(locale: string, tag: string): string {
  return buildLocalePath(locale, `blog/t/${encodeURIComponent(tag)}`);
}

/**
 * Build URL for destination filtering
 */
export function buildDestinationFilterUrl(
  locale: string,
  destination: string
): string {
  return buildBlogUrl(locale, { destination });
}

/**
 * Build navigation URLs for header and footer
 */
export const buildNavUrls = (locale: string) => ({
  home: buildLocalePath(locale),
  destinations: buildLocalePath(locale, "destinations"),
  blog: buildLocalePath(locale, "blog"),
  contact: buildLocalePath(locale, "contact"),
  about: buildLocalePath(locale, "p/about-us"),
  terms: buildLocalePath(locale, "p/terms-n-conditions"),
  privacy: buildLocalePath(locale, "p/privacy-policy"),
});

/**
 * Parse search parameters from URL for blog pages
 */
export function parseBlogSearchParams(
  searchParams: Record<string, string | string[] | undefined>
): BlogSearchParams {
  const parsed: BlogSearchParams = {};

  if (searchParams.page && typeof searchParams.page === "string") {
    parsed.page = searchParams.page;
  }

  if (searchParams.tag && typeof searchParams.tag === "string") {
    parsed.tag = searchParams.tag;
  }

  if (
    searchParams.destination &&
    typeof searchParams.destination === "string"
  ) {
    parsed.destination = searchParams.destination;
  }

  return parsed;
}
