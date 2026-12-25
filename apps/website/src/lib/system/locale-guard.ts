import { notFound } from "next/navigation";

import { isSupportedLocale } from "@/app/i18n/settings";

/**
 * Reject a `[locale]` segment that is not one of the locales this site ships.
 *
 * `[locale]` is a dynamic segment, so it matches anything: `/api/d/CY` reached
 * the destination page with `locale = "api"`, threw "Invalid language tag"
 * inside `localeCompare`, and ran to the Worker's CPU limit before answering
 * 503 after ~35s. `isSupportedLocale` is the rule; this is the one place that
 * acts on it, so the layout and the pages cannot drift apart.
 *
 * Call it before the first data read in a page or layout.
 */
export function assertSupportedLocale(locale: string): void {
  if (!isSupportedLocale(locale)) {
    notFound();
  }
}
