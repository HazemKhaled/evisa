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

describe("bot paths return 404 without RangeError", () => {
  it.each([
    "/SiteMap.aspx",
    "/sitemap_index.xml",
    "/sitemap.html",
    "/news_sitemap.xml",
  ])("returns 404 for %s", (path: string) => {
    const response = middleware(request(path));
    expect(response.status).toBe(404);
    expect(response.headers.get("location")).toBeNull();
  });
});
