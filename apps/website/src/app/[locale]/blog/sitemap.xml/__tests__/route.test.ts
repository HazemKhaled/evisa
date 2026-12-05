/**
 * @jest-environment node
 */
import { SITEMAP_CONTENT_TYPE } from "@/lib/sitemap/xml";

import { GET } from "../route";

jest.mock("@/lib/sitemap/build-blog-sitemap", () => ({
  buildBlogSitemapEntries: jest.fn(async () => [
    {
      loc: "https://gettravelvisa.com/en/blog",
      changeFrequency: "daily",
      priority: 0.8,
    },
  ]),
}));

describe("blog sitemap.xml route", () => {
  it("returns application/xml for a supported locale", async () => {
    const response = await GET(
      new Request("https://gettravelvisa.com/en/blog/sitemap.xml"),
      {
        params: Promise.resolve({ locale: "en" }),
      }
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(SITEMAP_CONTENT_TYPE);
    const body = await response.text();
    expect(body).toContain("<loc>https://gettravelvisa.com/en/blog</loc>");
  });

  it("404s for unsupported locales", async () => {
    const response = await GET(
      new Request("https://gettravelvisa.com/xx/blog/sitemap.xml"),
      {
        params: Promise.resolve({ locale: "xx" }),
      }
    );
    expect(response.status).toBe(404);
  });
});
