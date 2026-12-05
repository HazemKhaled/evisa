import { languages } from "@/app/i18n/settings";

import { resolveLegacyDestinationPath } from "./resolve-legacy-path";

const LOCALE_PREFIX_RE = /^\/([a-z]{2})(?=\/|$)/;

/**
 * Normalize clearly internal blog/destination hrefs for render-time use.
 * - Adds the current locale when a path starts with `/d/` or `/blog/` without one
 * - Rewrites legacy slug / alpha-3 / `/d/.../a/...` paths via the shared maps
 * - Leaves external and non-root-relative links unchanged
 */
export function normalizeInternalMarkdownHref(
  href: string,
  locale: string
): string {
  const trimmed = href.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return href;
  }

  const localeMatch = trimmed.match(LOCALE_PREFIX_RE);
  const hasLocale =
    localeMatch !== null && languages.includes(localeMatch[1] ?? "");

  const isDestOrBlog =
    trimmed === "/d" ||
    trimmed.startsWith("/d/") ||
    trimmed === "/blog" ||
    trimmed.startsWith("/blog/") ||
    (hasLocale &&
      (/^\/[a-z]{2}\/d(\/|$)/.test(trimmed) ||
        /^\/[a-z]{2}\/blog(\/|$)/.test(trimmed)));

  if (!isDestOrBlog) {
    return href;
  }

  const pathForResolve = hasLocale ? trimmed : `/${locale}${trimmed}`;

  const resolved = resolveLegacyDestinationPath(pathForResolve, {
    fallbackLocale: locale,
    locales: languages,
  });
  if (resolved) {
    return resolved.pathname;
  }

  // Already-canonical /d/{ISO2} or /blog/{slug} — ensure locale prefix.
  if (!hasLocale) {
    return `/${locale}${trimmed}`;
  }

  return trimmed;
}
