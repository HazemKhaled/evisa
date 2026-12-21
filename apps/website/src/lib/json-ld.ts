/**
 * JSON-LD structured data utilities for SEO
 *
 * One module per schema type lives in `./json-ld`. This file keeps the
 * canonical-URL helper and re-exports every schema, so callers keep
 * importing from `@/lib/json-ld`.
 */

export * from "./json-ld/article";
export * from "./json-ld/blog";
export * from "./json-ld/breadcrumb";
export * from "./json-ld/collection-page";
export * from "./json-ld/destination";
export * from "./json-ld/faq";
export * from "./json-ld/government-service";
export * from "./json-ld/organization";
export * from "./json-ld/service";
export * from "./json-ld/visa-service";
export * from "./json-ld/webpage";
export * from "./json-ld/website";

/**
 * Get canonical blog URL based on filter state
 * Returns the primary/preferred URL for filtered blog pages
 */
export function getCanonicalBlogUrl(
  baseUrl: string,
  locale: string,
  options?: {
    search?: string;
    tag?: string;
    destination?: string;
  }
): string {
  if (options?.search) {
    return `${baseUrl}/${locale}/blog?search=${encodeURIComponent(options.search)}`;
  }
  if (options?.tag) {
    return `${baseUrl}/${locale}/blog/t/${encodeURIComponent(options.tag)}`;
  }
  if (options?.destination) {
    return `${baseUrl}/${locale}/d/${encodeURIComponent(options.destination)}/blog`;
  }
  return `${baseUrl}/${locale}/blog`;
}
