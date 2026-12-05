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

describe("destination code validation", () => {
  it("rejects non-ISO2 destination segments with HTTP 404", () => {
    const response = middleware(request("/en/d/japan"));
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
