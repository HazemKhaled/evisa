import { ALPHA3_TO_ISO2 } from "./alpha3-to-iso2";
import {
  SCHENGEN_BLOG_SLUG,
  SLUG_TO_ISO2,
  SPECIAL_DESTINATION_TO_BLOG,
} from "./slug-to-iso2";

const LOCALE_RE = /^\/([a-z]{2})(?=\/|$)/;
const ISO2_RE = /^[A-Z]{2}$/;
const ALPHA3_RE = /^[A-Za-z]{3}$/;
const SLUG_RE = /^[a-z][a-z0-9-]*$/;

export interface ResolveLegacyPathOptions {
  /** Locale to use when the pathname has no locale prefix. */
  fallbackLocale: string;
  /** Supported locale codes (e.g. en, es, ar). */
  locales: readonly string[];
}

export interface LegacyPathResolution {
  /** Absolute path to redirect to (includes locale). */
  pathname: string;
}

function splitLocale(
  pathname: string,
  locales: readonly string[]
): { locale: string | null; rest: string } {
  const match = pathname.match(LOCALE_RE);
  if (!match) {
    return { locale: null, rest: pathname };
  }
  const code = match[1];
  if (!locales.includes(code)) {
    return { locale: null, rest: pathname };
  }
  const rest = pathname.slice(match[0].length) || "/";
  return { locale: code, rest };
}

/**
 * Resolve a legacy destination / article path to its canonical locale-prefixed
 * form. Returns null when no redirect is needed (already canonical, or not a
 * destination path). Unknown legacy tokens also return null so callers can
 * fall through to a real 404.
 */
export function resolveLegacyDestinationPath(
  pathname: string,
  options: ResolveLegacyPathOptions
): LegacyPathResolution | null {
  const { fallbackLocale, locales } = options;
  const { locale: pathLocale, rest } = splitLocale(pathname, locales);
  const locale = pathLocale ?? fallbackLocale;

  // /d/{x}/a/{slug} → /{locale}/blog/{slug}
  const articleMatch = rest.match(/^\/d\/[^/]+\/a\/([a-z0-9-]+)\/?$/);
  if (articleMatch) {
    return { pathname: `/${locale}/blog/${articleMatch[1]}` };
  }

  // /d/{token}(/rest)?
  const destMatch = rest.match(/^\/d\/([^/]+)(\/.*)?$/);
  if (!destMatch) {
    return null;
  }

  const token = destMatch[1];
  const trailing = destMatch[2] ?? "";

  const specialBlog =
    SPECIAL_DESTINATION_TO_BLOG[token] ??
    SPECIAL_DESTINATION_TO_BLOG[token.toLowerCase()];
  if (specialBlog) {
    // Non-country destinations have no /d/{ISO2} page — send to the article.
    return { pathname: `/${locale}/blog/${specialBlog}` };
  }

  // Already a valid ISO2 destination — do not redirect.
  if (ISO2_RE.test(token) && token !== "ZZ") {
    return null;
  }

  // Prefer explicit slug aliases (e.g. "uae") over alpha-3 of the same length.
  if (SLUG_RE.test(token) && SLUG_TO_ISO2[token]) {
    return { pathname: `/${locale}/d/${SLUG_TO_ISO2[token]}${trailing}` };
  }

  if (ALPHA3_RE.test(token)) {
    const iso2 = ALPHA3_TO_ISO2[token.toUpperCase()];
    if (!iso2) {
      return null;
    }
    return { pathname: `/${locale}/d/${iso2}${trailing}` };
  }

  if (SLUG_RE.test(token)) {
    // Unknown slug — fall through to 404
    return null;
  }

  return null;
}

/** Exported for tests / markdown rewrite helpers. */
export function mapDestinationTokenToIso2(token: string): string | null {
  if (ISO2_RE.test(token) && token !== "ZZ") {
    return token;
  }
  if (SLUG_RE.test(token) && SLUG_TO_ISO2[token]) {
    return SLUG_TO_ISO2[token];
  }
  if (ALPHA3_RE.test(token)) {
    return ALPHA3_TO_ISO2[token.toUpperCase()] ?? null;
  }
  return null;
}

export function isSchengenDestinationToken(token: string): boolean {
  return (
    token === "EU" ||
    token === "eu" ||
    token.toLowerCase() === "schengen-area" ||
    SPECIAL_DESTINATION_TO_BLOG[token] === SCHENGEN_BLOG_SLUG
  );
}
