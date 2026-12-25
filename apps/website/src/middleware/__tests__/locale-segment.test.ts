/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";

import { isSupportedLocale } from "../../app/i18n/settings";
import { assertSupportedLocale } from "../../lib/system/locale-guard";
import { middleware } from "../../middleware";

// The guard's contract is "call notFound() when the segment is not a locale".
// next/navigation needs a server request store, so that boundary is mocked.
jest.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

function request(path: string): NextRequest {
  return new NextRequest(`https://gettravelvisa.com${path}`);
}

/**
 * These are the production paths that cost the most CPU per request: each one
 * reached the [locale] route with a junk locale, threw "Invalid language tag"
 * inside localeCompare and ran to the Worker's CPU limit before answering 503
 * (measured on 2026-12-25: GET /api/d/CY answered 503 after 34.98s).
 */
describe("a dotted first segment is never a locale", () => {
  it.each([
    "/news-sitemap.xml/d/MU",
    "/news-sitemap.xml/d/AU",
    "/sitemap.txt/d/AZ",
    "/sitemap.html/d/GF",
    "/sitemap_index.xml/d/DE",
  ])("answers a real 404 for %s", (path: string) => {
    const response = middleware(request(path));
    expect(response.status).toBe(404);
    expect(response.headers.get("location")).toBeNull();
  });
});

describe("every root file the repo serves still passes through", () => {
  // Enumerated from the app router and public/, not from memory:
  //   app/sitemap.ts -> /sitemap.xml, app/robots.ts -> /robots.txt,
  //   app/sitemap-index.xml/route.ts, app/ads.txt/route.ts,
  //   app/favicon.ico, app/icon.svg, app/apple-icon.png,
  //   public/llms.txt, public/llms-full.txt, public/openapi.json,
  //   app/.well-known/* and public/.well-known/*
  it.each([
    "/sitemap.xml",
    "/sitemap-index.xml",
    "/robots.txt",
    "/ads.txt",
    "/favicon.ico",
    "/icon.svg",
    "/apple-icon.png",
    "/llms.txt",
    "/llms-full.txt",
    "/openapi.json",
    "/.well-known/api-catalog",
  ])("does not 404 %s", (path: string) => {
    const response = middleware(request(path));
    expect(response.status).not.toBe(404);
    expect(response.headers.get("location")).toBeNull();
  });
});

describe("a real locale keeps its own routing", () => {
  it.each(["/en/d/EG", "/ar/passport/IS", "/en/d/EG/p/US"])(
    "lets %s through untouched",
    (path: string) => {
      const response = middleware(request(path));
      expect(response.headers.get("location")).toBeNull();
      expect(response.status).not.toBe(404);
    }
  );

  it("still prefixes a locale-less path instead of 404ing it", () => {
    const response = middleware(request("/blog"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("/en/blog");
  });

  it("leaves a real locale with an unknown path to the locale's own 404", () => {
    const response = middleware(request("/en/not-a-page"));
    expect(response.headers.get("location")).toBeNull();
    expect(response.status).not.toBe(404);
  });
});

describe("assertSupportedLocale", () => {
  it.each(["api", "news-sitemap.xml", "sitemap.txt", "SiteMap.aspx", "EN", ""])(
    "rejects %p before anything renders",
    (code: string) => {
      expect(() => assertSupportedLocale(code)).toThrow("NEXT_NOT_FOUND");
    }
  );

  it.each(["en", "ar", "de", "es", "fr", "it", "pt", "ru"])(
    "lets the shipped locale %p through",
    (code: string) => {
      expect(() => assertSupportedLocale(code)).not.toThrow();
    }
  );
});

describe("isSupportedLocale", () => {
  it("accepts every shipped locale", () => {
    for (const code of ["en", "es", "ar", "pt", "ru", "de", "fr", "it"]) {
      expect(isSupportedLocale(code)).toBe(true);
    }
  });

  it("rejects the segments that reach the [locale] route as junk", () => {
    for (const code of [
      "api",
      "news-sitemap.xml",
      "sitemap.txt",
      "sitemap.html",
      "SiteMap.aspx",
      "EN",
      "",
      "xx",
    ]) {
      expect(isSupportedLocale(code)).toBe(false);
    }
  });
});
