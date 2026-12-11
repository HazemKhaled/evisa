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

describe("retired blog slug redirects", () => {
  it.each([
    ["/en/blog/azerbaijan-visa-free-gcc-citizens-guide", "/en/d/AZ"],
    ["/blog/azerbaijan-visa-free-gcc-citizens-guide", "/en/d/AZ"],
    ["/es/blog/azerbaijan-visa-free-gcc-citizens-guide", "/es/d/AZ"],
    ["/en/blog/schengen-visa-guide", "/en/blog/schengen-visa-requirements"],
    ["/blog/schengen-visa-guide", "/en/blog/schengen-visa-requirements"],
  ])("308-redirects %s → %s", (from, to) => {
    const response = middleware(request(from));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      `https://gettravelvisa.com${to}`
    );
  });

  it("does not redirect live blog slugs", () => {
    const response = middleware(request("/en/blog/schengen-visa-requirements"));
    expect(response.headers.get("location")).toBeNull();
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

  it("308-redirects /en/d?page=2 to /en/d/page/2", () => {
    const response = middleware(request("/en/d?page=2"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/d/page/2"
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

  it("preserves other query params when redirecting page", () => {
    const response = middleware(request("/en/d?page=3&search=japan"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://gettravelvisa.com/en/d/page/3?search=japan"
    );
  });

  it("allows /d/page/N through destination ISO2 validation", () => {
    const response = middleware(request("/en/d/page/2"));
    expect(response.status).not.toBe(404);
    expect(response.headers.get("location")).toBeNull();
  });
});
