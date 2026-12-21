/**
 * @jest-environment jsdom
 */
import type { BlogPostData } from "@/lib/types/blog";

import { buildBlogSitemapEntries } from "../build-blog-sitemap";
import {
  buildDestinationSitemapEntries,
  HIGH_PRIORITY_PASSPORTS,
} from "../build-destination-sitemap";
import { escapeXml, sitemapEntriesToXml } from "../xml";

jest.mock("@/lib/consts", () => ({
  env: { baseUrl: "https://gettravelvisa.com" },
}));

const mockBaseUrl = "https://gettravelvisa.com";

jest.mock("@/app/i18n/settings", () => ({
  languages: ["en", "es", "ar"],
  fallbackLng: "en",
  cookieName: "i18next",
}));

const mockGetBlogPostsForSitemap = jest.fn();
const mockGetActiveVisaTypesForSitemap = jest.fn();
const mockGetDestinationsForSitemap = jest.fn();
const mockGetSourcedEligibilityPairs = jest.fn();

jest.mock("../loaders", () => ({
  getBlogPostsForSitemap: (...args: unknown[]) =>
    mockGetBlogPostsForSitemap(...args),
  getActiveVisaTypesForSitemap: (...args: unknown[]) =>
    mockGetActiveVisaTypesForSitemap(...args),
}));

jest.mock("@/lib/services/visa-service", () => ({
  getSourcedEligibilityPairs: (...args: unknown[]) =>
    mockGetSourcedEligibilityPairs(...args),
}));

jest.mock("@/lib/services/country-service", () => ({
  getDestinationsForSitemap: (...args: unknown[]) =>
    mockGetDestinationsForSitemap(...args),
  validateCountryCode: (code: string) => {
    const sanitized = code?.trim();
    if (!sanitized || !/^[A-Z]{2}$/.test(sanitized)) return null;
    return sanitized;
  },
}));

function parseLocs(xml: string): string[] {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const parseError = doc.querySelector("parsererror");
  expect(parseError).toBeNull();
  return Array.from(doc.querySelectorAll("loc")).map(
    node => node.textContent ?? ""
  );
}

function post(
  partial: Partial<BlogPostData> & Pick<BlogPostData, "slug">
): BlogPostData {
  return {
    title: partial.title ?? partial.slug,
    description: partial.description ?? "",
    content: partial.content ?? "",
    author: partial.author ?? "author",
    publishedAt: partial.publishedAt ?? "2024-01-01T00:00:00.000Z",
    lastUpdated: partial.lastUpdated,
    image: partial.image ?? "",
    destinations: partial.destinations ?? [],
    tags: partial.tags ?? [],
    slug: partial.slug,
  };
}

describe("sitemap builders", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetSourcedEligibilityPairs.mockResolvedValue(new Set());
  });

  describe("buildBlogSitemapEntries", () => {
    it("emits locale-prefixed locs, omits thin tags, and uses real lastModified", async () => {
      mockGetBlogPostsForSitemap.mockImplementation(async (locale: string) => {
        if (locale === "en") {
          return [
            post({
              slug: "visa-guide",
              tags: ["travel", "thin-tag"],
              publishedAt: "2024-02-01T00:00:00.000Z",
              lastUpdated: "2024-03-01T00:00:00.000Z",
            }),
            post({
              slug: "travel-tips",
              tags: ["travel"],
              publishedAt: "2024-02-10T00:00:00.000Z",
            }),
            post({
              slug: "travel-packing",
              tags: ["travel"],
              publishedAt: "2024-02-20T00:00:00.000Z",
            }),
            post({
              slug: "untagged",
              tags: [],
              publishedAt: "2024-01-15T00:00:00.000Z",
            }),
          ];
        }
        if (locale === "es") {
          return [
            post({
              slug: "visa-guide",
              tags: ["travel"],
              publishedAt: "2024-02-01T00:00:00.000Z",
            }),
            post({
              slug: "travel-tips",
              tags: ["travel"],
              publishedAt: "2024-02-10T00:00:00.000Z",
            }),
            post({
              slug: "travel-packing",
              tags: ["travel"],
              publishedAt: "2024-02-20T00:00:00.000Z",
            }),
          ];
        }
        return [];
      });

      const entries = await buildBlogSitemapEntries("en");
      const xml = sitemapEntriesToXml(entries);
      const locs = parseLocs(xml);

      expect(locs.every(loc => loc.startsWith(`${mockBaseUrl}/en/`))).toBe(
        true
      );
      expect(locs).toContain(`${mockBaseUrl}/en/blog`);
      expect(locs).toContain(`${mockBaseUrl}/en/blog/visa-guide`);
      expect(locs).toContain(`${mockBaseUrl}/en/blog/t/travel`);
      expect(locs).not.toContain(`${mockBaseUrl}/en/blog/t/thin-tag`);
      expect(
        locs.some(loc => loc.includes("/blog/t/") && !loc.endsWith("/travel"))
      ).toBe(false);

      const travelEntry = entries.find(e => e.loc.endsWith("/blog/t/travel"));
      expect(travelEntry?.lastModified).toEqual(
        new Date("2024-03-01T00:00:00.000Z")
      );
    });
  });

  describe("buildDestinationSitemapEntries", () => {
    it("skips destination-blog URLs with zero posts and invalid codes", async () => {
      mockGetDestinationsForSitemap.mockResolvedValue([
        "SA",
        "ZZ",
        "AGO",
        "xx",
      ]);
      // Loader already filters to verified visas; builder only emits what it receives.
      mockGetActiveVisaTypesForSitemap.mockResolvedValue([
        { destinationCode: "SA", type: "tourist" },
        { destinationCode: "bad", type: "tourist" },
      ]);
      mockGetBlogPostsForSitemap.mockImplementation(async (locale: string) => {
        if (locale !== "en") return [];
        return [
          post({
            slug: "saudi-tips",
            destinations: ["SA"],
            publishedAt: "2024-04-01T00:00:00.000Z",
          }),
        ];
      });

      const entries = await buildDestinationSitemapEntries("en");
      const xml = sitemapEntriesToXml(entries);
      const locs = parseLocs(xml);

      expect(locs.every(loc => loc.startsWith(`${mockBaseUrl}/en/`))).toBe(
        true
      );
      expect(locs).toContain(`${mockBaseUrl}/en/d/SA`);
      expect(locs).toContain(`${mockBaseUrl}/en/d/SA/blog`);
      expect(locs).toContain(`${mockBaseUrl}/en/d/SA/v/tourist`);
      const blogEntry = entries.find(e => e.loc.endsWith("/d/SA/blog"));
      expect(blogEntry?.alternates).toEqual({
        en: `${mockBaseUrl}/en/d/SA/blog`,
      });
      // ZZ is format-valid but has zero posts → detail yes, blog no
      expect(locs).toContain(`${mockBaseUrl}/en/d/ZZ`);
      expect(locs).not.toContain(`${mockBaseUrl}/en/d/ZZ/blog`);
      // Invalid codes (alpha-3 / lowercase) must not appear
      expect(locs.filter(loc => loc.includes("/d/AGO"))).toEqual([]);
      expect(locs.filter(loc => loc.includes("/d/xx"))).toEqual([]);
      expect(locs.filter(loc => loc.includes("/d/bad"))).toEqual([]);
    });

    it("omits visa URLs when the verified-visa loader returns none", async () => {
      mockGetDestinationsForSitemap.mockResolvedValue(["US"]);
      mockGetActiveVisaTypesForSitemap.mockResolvedValue([]);
      mockGetBlogPostsForSitemap.mockResolvedValue([]);

      const entries = await buildDestinationSitemapEntries("en");
      const locs = entries.map(entry => entry.loc);

      expect(locs).toContain(`${mockBaseUrl}/en/d/US`);
      expect(locs.filter(loc => loc.includes("/v/"))).toEqual([]);
    });

    it("propagates DB errors instead of returning an empty sitemap", async () => {
      mockGetDestinationsForSitemap.mockRejectedValue(
        new Error("db unavailable")
      );
      mockGetActiveVisaTypesForSitemap.mockResolvedValue([]);
      mockGetBlogPostsForSitemap.mockResolvedValue([]);

      await expect(buildDestinationSitemapEntries("en")).rejects.toThrow(
        "db unavailable"
      );
    });

    it("includes high-priority passport-destination URLs with localized alternates", async () => {
      mockGetDestinationsForSitemap.mockResolvedValue(["AE", "US"]);
      mockGetActiveVisaTypesForSitemap.mockResolvedValue([]);
      mockGetBlogPostsForSitemap.mockResolvedValue([]);
      // Every pair in this fixture has a sourced eligibility row.
      mockGetSourcedEligibilityPairs.mockResolvedValue(
        new Set(
          ["AE", "US"].flatMap(destination =>
            HIGH_PRIORITY_PASSPORTS.filter(
              passport => passport !== destination
            ).map(passport => `${destination}:${passport}`)
          )
        )
      );

      const entries = await buildDestinationSitemapEntries("en");

      expect(HIGH_PRIORITY_PASSPORTS.length).toBeGreaterThan(0);

      const usToAe = entries.find(e => e.loc.endsWith("/en/d/AE/p/US"));
      expect(usToAe).toBeDefined();
      for (const lang of ["en", "es", "ar"]) {
        expect(usToAe?.alternates?.[lang]).toBe(
          `${mockBaseUrl}/${lang}/d/AE/p/US`
        );
      }

      // Should not generate self-pair (ae -> ae or us -> us)
      const selfPair = entries.find(e => e.loc.endsWith("/en/d/AE/p/AE"));
      expect(selfPair).toBeUndefined();

      // A pair with no sourced eligibility row is not published, so it must not
      // be advertised here either.
      const unsourced = await (async () => {
        mockGetSourcedEligibilityPairs.mockResolvedValue(new Set(["AE:US"]));
        const narrowed = await buildDestinationSitemapEntries("en");
        return narrowed.map(entry => entry.loc);
      })();
      expect(unsourced).toContain(`${mockBaseUrl}/en/d/AE/p/US`);
      expect(unsourced).not.toContain(`${mockBaseUrl}/en/d/AE/p/GB`);

      // The canonical form is uppercase; a lowercase path 301s, so the sitemap
      // must not list one.
      const lowercasePassport = entries.find(e =>
        /\/d\/[a-z]{2}\/p\/[a-z]{2}$/.test(e.loc)
      );
      expect(lowercasePassport).toBeUndefined();
    });
  });

  describe("sitemapEntriesToXml", () => {
    it("produces valid XML and escapes special characters", () => {
      const xml = sitemapEntriesToXml([
        {
          loc: `${mockBaseUrl}/en/blog/t/a&b`,
          changeFrequency: "weekly",
          priority: 0.5,
          alternates: { en: `${mockBaseUrl}/en/blog/t/a&b` },
        },
      ]);

      const doc = new DOMParser().parseFromString(xml, "application/xml");
      expect(doc.querySelector("parsererror")).toBeNull();
      expect(xml).toContain(escapeXml(`${mockBaseUrl}/en/blog/t/a&b`));
      expect(xml).toContain("xhtml:link");
    });
  });
});

describe("static sitemap home URL", () => {
  it("uses /en home loc and never bare origin", async () => {
    const sitemap = (await import("@/app/sitemap")).default;
    const entries = sitemap();
    const home = entries.find(
      e => e.url.endsWith("/en") && !e.url.includes("/en/")
    );

    expect(home).toBeDefined();
    expect(home?.url).toBe(`${mockBaseUrl}/en`);
    expect(entries.some(e => e.url === mockBaseUrl)).toBe(false);
    expect(home?.alternates?.languages?.["x-default"]).toBe(
      `${mockBaseUrl}/en`
    );
    expect(home?.alternates?.languages?.en).toBe(`${mockBaseUrl}/en`);
    expect(home?.alternates?.languages?.es).toBe(`${mockBaseUrl}/es`);
  });
});
