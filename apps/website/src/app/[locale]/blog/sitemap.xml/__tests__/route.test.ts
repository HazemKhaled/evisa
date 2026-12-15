/**
 * @jest-environment node
 */
import { buildBlogSitemapEntries } from "@/lib/sitemap/build-blog-sitemap";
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

const mockedBuild = buildBlogSitemapEntries as jest.MockedFunction<
  typeof buildBlogSitemapEntries
>;

describe("blog sitemap.xml route", () => {
  beforeEach(() => {
    mockedBuild.mockReset();
    mockedBuild.mockResolvedValue([
      {
        loc: "https://gettravelvisa.com/en/blog",
        changeFrequency: "daily",
        priority: 0.8,
      },
    ]);
  });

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

  it("returns a generic 500 without query text when the builder throws", async () => {
    mockedBuild.mockRejectedValue(
      new Error(
        'Failed query: select distinct "countries"."code" from "countries"'
      )
    );

    const response = await GET(
      new Request("https://gettravelvisa.com/en/blog/sitemap.xml"),
      {
        params: Promise.resolve({ locale: "en" }),
      }
    );

    expect(response.status).toBe(500);
    expect(response.headers.get("Content-Type")).toBe(
      "text/plain; charset=utf-8"
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.text();
    expect(body).toBe("Sitemap unavailable");
    expect(body).not.toMatch(/select|countries|Failed query/i);
  });
});
