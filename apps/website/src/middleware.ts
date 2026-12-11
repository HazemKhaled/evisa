import { type NextRequest, NextResponse } from "next/server";

import { cookieName, fallbackLng, languages } from "@/app/i18n/settings";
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
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/static") ||
    pathname.startsWith("/.well-known") ||
    knownRootStaticFiles.has(pathname)
  ) {
    return NextResponse.next();
  }

  // Root-level file-like paths (e.g. /foo.txt) must never become [locale]
  // segments. Unknown ones get a real HTTP 404 before the catch-all runs.
  if (/^\/[^/]+\.[^/]+$/.test(pathname)) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  // Nested paths with a file extension (favicon under a folder, etc.)
  if (pathname.includes(".")) {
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

  // Retired blog posts → permanent redirect to the closest live guide.
  // Matches both /{locale}/blog/{slug} and /blog/{slug}; keeps the request
  // locale so one hop reaches the target.
  const blogSlugRedirects: Readonly<Record<string, string>> = {
    "azerbaijan-visa-free-gcc-citizens-guide": "/d/AZ",
    "schengen-visa-guide": "/blog/schengen-visa-requirements",
  };
  const blogMatch = pathname.match(
    /^\/(?:([a-z]{2})\/)?blog\/([a-z0-9-]+)\/?$/
  );
  if (blogMatch) {
    const [, blogLocale, blogSlug] = blogMatch;
    const target = blogSlugRedirects[blogSlug];
    if (target) {
      const url = request.nextUrl.clone();
      url.pathname = `/${blogLocale ?? requestLocale}${target}`;
      return permanentRedirect(url);
    }
  }

  // Path-based catalog pagination: ?page=N → /page/N (and /page/1 → index).
  const catalogIndexMatch = pathname.match(/^\/([a-z]{2})\/(blog|d)\/?$/);
  if (catalogIndexMatch) {
    const [, locale, section] = catalogIndexMatch;
    if (languages.includes(locale)) {
      const pageRaw = request.nextUrl.searchParams.get("page");
      if (pageRaw !== null) {
        const pageNum = Number.parseInt(pageRaw, 10);
        if (!Number.isNaN(pageNum)) {
          const url = request.nextUrl.clone();
          url.searchParams.delete("page");
          if (pageNum <= 1) {
            url.pathname = `/${locale}/${section}`;
          } else {
            url.pathname = `/${locale}/${section}/page/${pageNum}`;
          }
          return permanentRedirect(url);
        }
      }
    }
  }

  const catalogPageMatch = pathname.match(
    /^\/([a-z]{2})\/(blog|d)\/page\/(\d+)\/?$/
  );
  if (catalogPageMatch) {
    const [, locale, section, pageRaw] = catalogPageMatch;
    if (languages.includes(locale)) {
      const pageNum = Number.parseInt(pageRaw, 10);
      if (pageNum <= 1) {
        const url = request.nextUrl.clone();
        url.pathname = `/${locale}/${section}`;
        return permanentRedirect(url);
      }
    }
  }

  // Destination codes must be ISO 3166-1 alpha-2. Reject early with a real
  // HTTP 404 so streamed loading shells cannot commit a soft-200.
  // Skip /d/page/... path-based pagination segments.
  const destinationMatch = pathname.match(
    /^\/([a-z]{2})\/d\/([^/]+)(?:\/.*)?$/
  );
  if (destinationMatch) {
    const [, locale, destinationCode] = destinationMatch;
    if (
      languages.includes(locale) &&
      destinationCode !== "page" &&
      (!/^[A-Z]{2}$/.test(destinationCode) || destinationCode === "ZZ")
    ) {
      // ZZ is ISO user-assigned / "Unknown Region" — never a real destination row.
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
