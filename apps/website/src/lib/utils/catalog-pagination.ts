/**
 * Path-based catalog pagination helpers (ISR-friendly /blog/page/N).
 * Page 1 lives at the index URL; /page/1 is not a canonical.
 */

export const BLOG_POSTS_PER_PAGE = 9;

/**
 * Build URL for blog pagination: /{locale}/blog (page 1) or /{locale}/blog/page/{N}
 */
export function buildBlogPagePath(locale: string, page: number): string {
  return page > 1 ? `/${locale}/blog/page/${page}` : `/${locale}/blog`;
}

/** Returns a positive integer page number, or null when invalid. */
export function parsePageSegment(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) {
    return null;
  }
  const n = Number.parseInt(value, 10);
  return n >= 1 ? n : null;
}

export function totalPagesFor(itemCount: number, perPage: number): number {
  if (itemCount <= 0 || perPage <= 0) {
    return 1;
  }
  return Math.max(1, Math.ceil(itemCount / perPage));
}
