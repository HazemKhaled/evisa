import { isDatabaseConfigured } from "@repo/database";
import { unstable_noStore } from "next/cache";

/**
 * Every page here reads D1, and D1 only exists inside the Worker.
 *
 * `next build` runs without the binding, so a page that prerenders at build
 * time bakes whatever an empty database returned and the edge then serves that
 * for the whole revalidate window. That shipped the catalogue as "Showing 0 of
 * 0 destinations", the blog index as "No blog posts available yet", and cost
 * the homepage its destination, visa type and blog sections, which render
 * nothing at all for an empty list. An empty page is a valid-looking page, so
 * nothing surfaced as an error.
 *
 * Call this first in a database-backed page. Without a binding it halts the
 * static render and marks the page dynamic, so the page is produced per request
 * inside the Worker, where the data is real. With a binding it does nothing and
 * the page still prerenders with live rows.
 */
export function requireDatabaseBackedRender(): void {
  if (!isDatabaseConfigured()) {
    unstable_noStore();
  }
}

/**
 * A page must not turn a failed query into an empty list. Without a binding
 * there is nothing to read and the caller falls back to its empty state; with a
 * binding the error belongs to the user as a 5xx, not to them as "0 of 0".
 */
export function rethrowIfDatabaseConfigured(error: unknown): void {
  if (isDatabaseConfigured()) {
    throw error;
  }
}
