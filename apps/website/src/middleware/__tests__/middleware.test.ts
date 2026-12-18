/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";

import { middleware } from "../../middleware";

function request(
  path: string,
  init?: { cookie?: string; acceptLanguage?: string }
): NextRequest {
  const headers = new Headers();
  if (init?.acceptLanguage) {
    headers.set("accept-language", init.acceptLanguage);
  }
  if (init?.cookie) {
    headers.set("cookie", init.cookie);
  }
  return new NextRequest(`https://gettravelvisa.com${path}`, { headers });
}

describe("locale middleware redirects", () => {
  it("308-redirects bare / to /en when there are no locale signals", () => {
    const response = middleware(request("/"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/en"
    );
    expect(response.headers.get("vary")).toBe("Cookie, Accept-Language");
    expect(response.headers.get("cache-control")).toBe("private, no-cache");
  });

  it("does not loop on /en", () => {
    const response = middleware(request("/en"));
    expect(response.headers.get("location")).toBeNull();
  });

  it("prefers Accept-Language over fallback with a temporary redirect", () => {
    const response = middleware(
      request("/", { acceptLanguage: "es-ES,es;q=0.9" })
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/es"
    );
  });

  it("prefers the locale cookie over Accept-Language", () => {
    const response = middleware(
      request("/", {
        cookie: "i18next=ar",
        acceptLanguage: "es-ES,es;q=0.9",
      })
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/ar"
    );
  });
});

describe("legacy destination redirects", () => {
  it.each([
    ["/d/japan", "/en/d/JP"],
    ["/en/d/japan", "/en/d/JP"],
    ["/en/d/south-korea", "/en/d/KR"],
    ["/en/d/saudi-arabia", "/en/d/SA"],
    ["/en/d/united-arab-emirates", "/en/d/AE"],
    ["/en/d/uae", "/en/d/AE"],
    ["/en/d/united-states", "/en/d/US"],
    ["/en/d/united-kingdom", "/en/d/GB"],
    ["/en/d/egypt", "/en/d/EG"],
    ["/en/d/pakistan", "/en/d/PK"],
    ["/en/d/SAU", "/en/d/SA"],
    ["/en/d/JPN", "/en/d/JP"],
    [
      "/d/japan/a/japan-visa-for-indians-guide",
      "/en/blog/japan-visa-for-indians-guide",
    ],
    ["/d/schengen-area", "/en/blog/schengen-visa-requirements"],
    ["/en/d/EU", "/en/blog/schengen-visa-requirements"],
  ])("308-redirects %s → %s", (from, to) => {
    const response = middleware(request(from));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      `https://gettravelvisa.com${to}`
    );
  });

  it("uses Accept-Language for locale-less slug redirects", () => {
    const response = middleware(
      request("/d/japan", { acceptLanguage: "ar,en;q=0.8" })
    );
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/ar/d/JP"
    );
  });

  it("does not redirect already-correct ISO2 destinations", () => {
    const response = middleware(request("/en/d/SA"));
    expect(response.status).not.toBe(308);
    expect(response.headers.get("location")).toBeNull();
  });

  it("does not create redirect loops on canonical ISO2 paths", () => {
    const first = middleware(request("/en/d/JP"));
    expect(first.headers.get("location")).toBeNull();
    const second = middleware(request("/en/d/SA/v/tourist"));
    expect(second.headers.get("location")).toBeNull();
  });
});

describe("destination code validation", () => {
  it("rejects unmapped non-ISO2 destination segments with HTTP 404", () => {
    const response = middleware(request("/en/d/not-a-real-place"));
    expect(response.status).toBe(404);
    expect(response.headers.get("location")).toBeNull();
  });

  it("rejects user-assigned ZZ destination segments with HTTP 404", () => {
    const response = middleware(request("/en/d/ZZ"));
    expect(response.status).toBe(404);
    expect(response.headers.get("location")).toBeNull();
  });

  it("allows real ISO2 destination segments through", () => {
    const response = middleware(request("/en/d/SA"));
    expect(response.status).not.toBe(404);
    expect(response.headers.get("location")).toBeNull();
  });

  it("allows ISO2 destination visa paths through", () => {
    const response = middleware(request("/en/d/SA/v/tourist"));
    expect(response.status).not.toBe(404);
    expect(response.headers.get("location")).toBeNull();
  });
});

describe("country code case normalization", () => {
  it.each([
    // Destination code lowercase -> uppercase
    ["/ar/d/ad", "/ar/d/AD"],
    ["/en/d/ad", "/en/d/AD"],
    // Passport code lowercase -> uppercase
    ["/ar/d/nl/p/us", "/ar/d/NL/p/US"],
    ["/ar/d/nl/p/US", "/ar/d/NL/p/US"],
    ["/ar/d/Nl/p/uS", "/ar/d/NL/p/US"],
    // Mixed case destination + passport
    ["/en/d/fr/p/us", "/en/d/FR/p/US"],
    ["/es/d/de/p/ca", "/es/d/DE/p/CA"],
    // Without locale prefix (should still work, locale will be added by locale middleware)
    ["/d/ad", "/d/AD"],
    ["/d/nl/p/us", "/d/NL/p/US"],
  ])("301-redirects %s → %s", (from, to) => {
    const response = middleware(request(from));
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe(
      `https://gettravelvisa.com${to}`
    );
    expect(response.headers.get("cache-control")).toBe("public, max-age=86400");
  });

  it("preserves query strings through the redirect", () => {
    const response = middleware(request("/en/d/ad?foo=bar&baz=qux"));
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/d/AD?foo=bar&baz=qux"
    );
  });

  it("preserves query strings through passport redirect", () => {
    const response = middleware(request("/en/d/nl/p/us?source=search"));
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/d/NL/p/US?source=search"
    );
  });

  it("does not redirect already-canonical uppercase destination", () => {
    const response = middleware(request("/en/d/AD"));
    expect(response.status).not.toBe(301);
    expect(response.headers.get("location")).toBeNull();
  });

  it("does not redirect already-canonical uppercase passport", () => {
    const response = middleware(request("/en/d/NL/p/US"));
    expect(response.status).not.toBe(301);
    expect(response.headers.get("location")).toBeNull();
  });

  it("does not create redirect loops on canonical paths", () => {
    const first = middleware(request("/en/d/AD"));
    expect(first.headers.get("location")).toBeNull();
    const second = middleware(request("/en/d/NL/p/US"));
    expect(second.headers.get("location")).toBeNull();
  });

  it("invalid (non-2-letter) destination codes still return 404", () => {
    const response = middleware(request("/en/d/abc"));
    expect(response.status).toBe(404);
    expect(response.headers.get("location")).toBeNull();
  });

  it("invalid (non-2-letter) passport codes still return 404", () => {
    const response = middleware(request("/en/d/US/p/abc"));
    expect(response.status).toBe(404);
    expect(response.headers.get("location")).toBeNull();
  });

  it("ZZ destination still returns 404 (not redirected)", () => {
    const response = middleware(request("/en/d/zz"));
    expect(response.status).toBe(404);
    expect(response.headers.get("location")).toBeNull();
  });
});

describe("root static files vs locale catch-all", () => {
  it.each([
    "/sitemap-index.xml",
    "/sitemap.xml",
    "/robots.txt",
    "/llms.txt",
    "/openapi.json",
    "/ads.txt",
  ])("passes %s through without locale redirect or 404", path => {
    const response = middleware(request(path));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it.each(["/foo.txt", "/app-ads.txt", "/unknown.txt"])(
    "returns HTTP 404 for unknown root file %s",
    path => {
      const response = middleware(request(path));
      expect(response.status).toBe(404);
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("content-type")).toMatch(/text\/plain/);
    }
  );
});

describe("catalog pagination redirects", () => {
  it("308-redirects /en/blog?page=2 to /en/blog/page/2", () => {
    const response = middleware(request("/en/blog?page=2"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/blog/page/2"
    );
  });

  it("308-redirects /en/d?page=2 to /en/d (single-page catalog)", () => {
    const response = middleware(request("/en/d?page=2"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/d"
    );
  });

  it("308-redirects ?page=1 to the catalog index", () => {
    const blog = middleware(request("/en/blog?page=1"));
    expect(blog.status).toBe(308);
    expect(blog.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/blog"
    );
    const destinations = middleware(request("/en/d?page=1"));
    expect(destinations.status).toBe(308);
    expect(destinations.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/d"
    );
  });

  it("308-redirects /page/1 to the catalog index", () => {
    const blog = middleware(request("/en/blog/page/1"));
    expect(blog.status).toBe(308);
    expect(blog.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/blog"
    );
    const destinations = middleware(request("/en/d/page/1"));
    expect(destinations.status).toBe(308);
    expect(destinations.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/d"
    );
  });

  it("preserves other query params when redirecting page for destinations", () => {
    const response = middleware(request("/en/d?page=3&search=japan"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/d?search=japan"
    );
  });

  it("308-redirects legacy /en/d/page/2 to /en/d (single-page catalog)", () => {
    const response = middleware(request("/en/d/page/2"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/d"
    );
  });

  it("308-redirects /en/d?page=3&continent=Asia to /en/d?continent=Asia", () => {
    const response = middleware(request("/en/d?page=3&continent=Asia"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/d?continent=Asia"
    );
  });

  it("blog pagination still works: /en/blog?page=2 redirects to /en/blog/page/2", () => {
    const response = middleware(request("/en/blog?page=2"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/blog/page/2"
    );
  });
});
