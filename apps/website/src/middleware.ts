import * as Sentry from "@sentry/nextjs";
import { type NextRequest, NextResponse } from "next/server";

import { cookieName, fallbackLng, languages } from "@/app/i18n/settings";
import { env } from "@/lib/consts/env";
import { resolveLegacyDestinationPath } from "@/lib/legacy-destination";

function localeRedirect(url: URL, status: 307 | 308): NextResponse {
  const response = NextResponse.redirect(url, status);
  // Locale choice depends on Cookie + Accept-Language; never let a shared
  // cache replay / → /en for a later visitor with different signals.
  response.headers.set("Vary", "Cookie, Accept-Language");
  response.headers.set("Cache-Control", "private, no-cache");
  return response;
}

function permanentRedirect(url: URL): NextResponse {
  const response = NextResponse.redirect(url, 308);
  response.headers.set("Cache-Control", "public, max-age=86400");
  return response;
}

/**
 * Normalizes ISO 3166-1 alpha-2 country codes in URL paths to uppercase.
 * Matches route segments that hold country codes (destination, passport, etc.)
 * and redirects non-canonical case to the uppercase canonical URL.
 * Returns a 301 redirect response if normalization is needed, null otherwise.
 */
function normalizeCountryCodes(
  pathname: string,
  url: URL
): NextResponse | null {
  // Patterns for route segments that contain ISO country codes:
  // - /d/{code} or /{locale}/d/{code} - destination
  // - /d/{dest}/p/{passport} or /{locale}/d/{dest}/p/{passport} - passport
  // We match any 2-letter segment in these positions and normalize to uppercase.
  const patterns = [
    // /d/{code} or /{locale}/d/{code} - destination code
    /^(\/[a-z]{2})?\/d\/([a-zA-Z]{2})(?:\/|$)/,
    // /d/{dest}/p/{passport} or /{locale}/d/{dest}/p/{passport} - passport code
    /^(\/[a-z]{2})?\/d\/[A-Z]{2}\/p\/([a-zA-Z]{2})(?:\/|$)/,
  ];

  let newPathname = pathname;
  let hasChanges = false;

  for (const pattern of patterns) {
    const match = newPathname.match(pattern);
    if (match) {
      const fullMatch = match[0];
      // For destination pattern: group 1 is locale (optional), group 2 is code
      // For passport pattern: group 1 is locale (optional), group 2 is passport
      const codeGroup = match[2];
      if (codeGroup && codeGroup !== codeGroup.toUpperCase()) {
        const upperCode = codeGroup.toUpperCase();
        // Skip normalization if the result would be ZZ (explicitly invalid per ISO 3166)
        if (upperCode === "ZZ") {
          continue;
        }
        // Replace only the specific code segment in the matched portion
        const replaced = fullMatch.replace(codeGroup, upperCode);
        newPathname = newPathname.replace(fullMatch, replaced);
        hasChanges = true;
      }
    }
  }

  if (hasChanges && newPathname !== pathname) {
    const redirectUrl = new URL(url.href);
    redirectUrl.pathname = newPathname;
    const response = NextResponse.redirect(redirectUrl, 301);
    response.headers.set("Cache-Control", "public, max-age=86400");
    return response;
  }

  return null;
}

function resolveRequestLocale(request: NextRequest): string {
  const localeCookie = request.cookies.get(cookieName)?.value;
  if (localeCookie && languages.includes(localeCookie)) {
    return localeCookie;
  }

  const acceptLanguage = request.headers.get("accept-language") || "";
  const candidates = acceptLanguage
    .split(",")
    .map(part => part.trim().split(";")[0]?.toLowerCase())
    .filter((part): part is string => Boolean(part));

  for (const candidate of candidates) {
    const primary = candidate.split("-")[0] ?? "";
    if (languages.includes(primary)) {
      return primary;
    }
  }

  return fallbackLng;
}

export function middleware(request: NextRequest) {
  // Set Sentry environment tag and request context for every request.
  // This ensures Sentry events carry the correct environment and request details.
  const sentryEnv =
    env.sentryEnvironment ??
    (env.NODE_ENV === "development" ? "development" : "production");
  Sentry.setTag("environment", sentryEnv);

  // Attach CF-Ray and request method/path as Sentry context for debugging
  const cfRay = request.headers?.get("cf-ray");
  if (cfRay) {
    Sentry.setTag("cf-ray", cfRay);
  }

  Sentry.setContext("request", {
    method: request.method,
    path: request.nextUrl.pathname,
  });

  // Check if there is any supported locale in the pathname
  const pathname = request.nextUrl.pathname;

  // Skip if it's a static file, API route, or well-known metadata.
  // Keep every real App Router / public root asset here so the root-dot
  // 404 below never shadows sitemap-index.xml, icons, etc.
  const knownRootStaticFiles = new Set([
    "/openapi.json",
    "/llms.txt",
    "/llms-full.txt",
    "/auth.md",
    "/ads.txt",
    "/sitemap-index.xml",
    "/sitemap.xml",
    "/robots.txt",
    "/favicon.ico",
    "/icon.svg",
    "/apple-icon.png",
  ]);

  // Bot/crawler paths that should return 404 without locale processing.
  // These are common bot paths that are not valid site assets and would
  // otherwise trigger "Invalid language tag" errors during locale parsing.
  const botPathsReturning404 = new Set([
    "/SiteMap.aspx",
    "/sitemap_index.xml",
    "/sitemap.html",
    "/news_sitemap.xml",
  ]);

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/static") ||
    pathname.startsWith("/.well-known") ||
    knownRootStaticFiles.has(pathname)
  ) {
    return NextResponse.next();
  }

  // Bot paths that should return a real 404 before locale middleware runs
  if (botPathsReturning404.has(pathname)) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  // Root-level file-like paths (e.g. /foo.txt) must never become [locale]
  // segments. Unknown ones get a real HTTP 404 before the catch-all runs.
  if (/^\/[^/]+\.[^/]+$/.test(pathname)) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  // A first segment that starts with a dot is never a locale and never a page.
  // The file-like guard above needs at least one character before the dot, so
  // paths like /.env used to fall through to the [locale] route and render the
  // site shell with `<html lang=".env">` and HTTP 200 - a soft 404 for any junk
  // path a scanner invents. /.well-known is handled by the pass-through above,
  // so ACME challenge paths still reach their handler.
  if (pathname.slice(1).split("/")[0].startsWith(".")) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  // A first segment with a dot in it, and more path after it, is never a locale
  // route. `/news-sitemap.xml/d/MU`, `/sitemap.txt/d/AZ` and
  // `/sitemap.html/d/GF` used to fall through to the [locale] route, reach
  // `localeCompare(..., locale)` inside the page render and throw
  // "Invalid language tag"; the request then ran to the Worker's CPU limit
  // (~32s) and answered 503. They get a real 404 here instead.
  //
  // The second segment is what makes it junk. A dotted ROOT file is served as
  // it is, and none of them may 404 here: every root path this repo actually
  // answers with is listed in `knownRootStaticFiles` above, and
  // `/.well-known/*` returns earlier. Only a dotted first segment with a path
  // after it is rejected.
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length > 1 && segments[0].includes(".")) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  // A dotted LAST segment is a file route under a folder: /en/d/sitemap.xml,
  // /en/blog/sitemap.xml and the per-locale passport sitemap. The rule this
  // replaced returned early for any path containing a dot, so removing it let
  // these fall through to the destination ISO2 gate below, which answered 404
  // for the destination sitemap of every locale.
  const lastSegment = segments[segments.length - 1] ?? "";
  if (lastSegment.includes(".")) {
    return NextResponse.next();
  }

  // Intercept requests containing the Accept: text/markdown header for GET/HEAD only
  const acceptHeader = request.headers.get("accept") || "";
  const isGetOrHead = request.method === "GET" || request.method === "HEAD";
  if (isGetOrHead && acceptHeader.includes("text/markdown")) {
    const url = request.nextUrl.clone();
    url.pathname = "/api/markdown-negotiation";
    url.searchParams.set("url", pathname + request.nextUrl.search);
    return NextResponse.rewrite(url);
  }

  // Normalize country codes in URL paths to uppercase (ISO 3166-1 alpha-2).
  // Must run before the ISO2 404 gate so lowercase codes get redirected
  // instead of returning 404.
  const countryNormalization = normalizeCountryCodes(pathname, request.nextUrl);
  if (countryNormalization) {
    return countryNormalization;
  }

  // Legacy destination / article paths → permanent redirect to ISO2 or blog.
  // Runs before the ISO2 404 gate and locale prefixing so one hop is enough.
  const requestLocale = resolveRequestLocale(request);
  const legacy = resolveLegacyDestinationPath(pathname, {
    fallbackLocale: requestLocale,
    locales: languages,
  });
  if (legacy && legacy.pathname !== pathname) {
    const url = request.nextUrl.clone();
    url.pathname = legacy.pathname;
    return permanentRedirect(url);
  }

  // Path-based pagination: ?page=N → /page/N for blog only (destinations are now single-page)
  const blogIndexMatch = pathname.match(/^\/([a-z]{2})\/blog\/?$/);
  if (blogIndexMatch) {
    const [, locale] = blogIndexMatch;
    if (languages.includes(locale)) {
      const pageRaw = request.nextUrl.searchParams.get("page");
      if (pageRaw !== null) {
        const pageNum = Number.parseInt(pageRaw, 10);
        if (!Number.isNaN(pageNum)) {
          const url = request.nextUrl.clone();
          url.searchParams.delete("page");
          if (pageNum <= 1) {
            url.pathname = `/${locale}/blog`;
          } else {
            url.pathname = `/${locale}/blog/page/${pageNum}`;
          }
          return permanentRedirect(url);
        }
      }
    }
  }

  // Destinations index: ?page=N → /d (strip meaningless page param; all on single page)
  const destinationsIndexMatch = pathname.match(/^\/([a-z]{2})\/d\/?$/);
  if (destinationsIndexMatch) {
    const [, locale] = destinationsIndexMatch;
    if (languages.includes(locale)) {
      const pageRaw = request.nextUrl.searchParams.get("page");
      if (pageRaw !== null) {
        const pageNum = Number.parseInt(pageRaw, 10);
        if (!Number.isNaN(pageNum)) {
          const url = request.nextUrl.clone();
          url.searchParams.delete("page");
          url.pathname = `/${locale}/d`;
          return permanentRedirect(url);
        }
      }
    }
  }

  // Legacy destinations pagination: /d/page/N → /d (single-page catalog)
  const legacyDestinationsPageMatch = pathname.match(
    /^\/([a-z]{2})\/d\/page\/(\d+)\/?$/
  );
  if (legacyDestinationsPageMatch) {
    const [, locale, pageRaw] = legacyDestinationsPageMatch;
    if (languages.includes(locale)) {
      const pageNum = Number.parseInt(pageRaw, 10);
      if (!Number.isNaN(pageNum) && pageNum > 1) {
        const url = request.nextUrl.clone();
        url.pathname = `/${locale}/d`;
        return permanentRedirect(url);
      }
      if (pageNum <= 1) {
        const url = request.nextUrl.clone();
        url.pathname = `/${locale}/d`;
        return permanentRedirect(url);
      }
    }
  }

  // Blog page path: /blog/page/N (N<=1) → /blog index
  const blogPageMatch = pathname.match(/^\/([a-z]{2})\/blog\/page\/(\d+)\/?$/);
  if (blogPageMatch) {
    const [, locale, pageRaw] = blogPageMatch;
    if (languages.includes(locale)) {
      const pageNum = Number.parseInt(pageRaw, 10);
      if (!Number.isNaN(pageNum) && pageNum <= 1) {
        const url = request.nextUrl.clone();
        url.pathname = `/${locale}/blog`;
        return permanentRedirect(url);
      }
    }
  }

  // Destination codes must be ISO 3166-1 alpha-2. Reject early with a real
  // HTTP 404 so streamed loading shells cannot commit a soft-200.
  const destinationMatch = pathname.match(
    /^\/([a-z]{2})\/d\/([^/]+)(?:\/.*)?$/
  );
  if (destinationMatch) {
    const [, locale, destinationCode] = destinationMatch;
    if (
      languages.includes(locale) &&
      (!/^[A-Z]{2}$/.test(destinationCode) || destinationCode === "ZZ")
    ) {
      // ZZ is ISO user-assigned / "Unknown Region" — never a real destination row.
      return new NextResponse("Not Found", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
  }

  // Passport codes must be ISO 3166-1 alpha-2. Reject early with a real
  // HTTP 404 for invalid passport codes in /d/{dest}/p/{passport} paths.
  const passportMatch = pathname.match(
    /^\/([a-z]{2})\/d\/[A-Z]{2}\/p\/([^/]+)(?:\/.*)?$/
  );
  if (passportMatch) {
    const [, locale, passportCode] = passportMatch;
    if (
      languages.includes(locale) &&
      (!/^[A-Z]{2}$/.test(passportCode) || passportCode === "ZZ")
    ) {
      return new NextResponse("Not Found", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
  }

  // Check if the pathname already has a supported locale
  const pathnameIsMissingLocale = languages.every(
    locale => !pathname.startsWith(`/${locale}/`) && pathname !== `/${locale}`
  );

  // Redirect if there is no locale
  if (pathnameIsMissingLocale) {
    // Try to get locale from cookie first
    const localeCookie = request.cookies.get(cookieName)?.value;
    const locale =
      localeCookie && languages.includes(localeCookie)
        ? localeCookie
        : fallbackLng;

    // Try to get locale from Accept-Language header as fallback
    if (!localeCookie) {
      const acceptLanguage = request.headers.get("accept-language") || "";
      for (const lang of languages) {
        if (acceptLanguage.toLowerCase().includes(lang.toLowerCase())) {
          return localeRedirect(
            new URL(`/${lang}${pathname === "/" ? "" : pathname}`, request.url),
            307
          );
        }
      }
    }

    // Permanent only for bare `/` with no cookie / Accept-Language signal
    const status =
      pathname === "/" && !localeCookie && locale === fallbackLng ? 308 : 307;

    return localeRedirect(
      new URL(`/${locale}${pathname === "/" ? "" : pathname}`, request.url),
      status
    );
  }

  return NextResponse.next();
}

export const config = {
  // Matcher ignoring `/_next/`, `/api/`, and static files
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|robots.txt|sitemap.xml|sitemap-index.xml|ads.txt).*)",
  ],
};
