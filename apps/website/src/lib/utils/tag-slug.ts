/**
 * A tag slug is a URL key, not a label. Prefer the stored name and only fall
 * back to a readable form of the slug when the row is missing.
 */
export function humanizeTagSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
