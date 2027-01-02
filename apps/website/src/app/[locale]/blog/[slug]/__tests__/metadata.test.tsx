import { unstable_noStore } from "next/cache";

import { generateMetadata } from "../page";

jest.mock("../../../../../components/blog/blog-post-detail", () => ({
  BlogPostDetail: () => null,
}));
jest.mock("../../../../../components/json-ld", () => ({
  MultipleJsonLd: () => null,
}));
jest.mock("../../../../../components/static-page-layout", () => ({
  StaticPageLayout: ({ children }: { children: unknown }) => children,
}));

const mockGetBlogPost = jest.fn();
const mockGetPublishedLocalesForBlogSlug = jest.fn();
const mockGetTranslation = jest.fn();
const mockGenerateAlternatesMetadata = jest.fn();

jest.mock("../../../../../lib/services/blog-service", () => ({
  getAllBlogPostSlugsLimited: jest.fn(async () => []),
  getBlogPost: (...args: unknown[]) => mockGetBlogPost(...args),
  getPublishedLocalesForBlogSlug: (...args: unknown[]) =>
    mockGetPublishedLocalesForBlogSlug(...args),
  getRelatedBlogPostsOptimized: jest.fn(async () => []),
}));

jest.mock("../../../../i18n", () => ({
  getTranslation: (...args: unknown[]) => mockGetTranslation(...args),
}));

jest.mock("../../../../../lib/consts", () => ({
  env: { baseUrl: "https://example.com" },
}));

jest.mock("../../../../../lib/utils", () => ({
  generateAlternatesMetadata: (...args: unknown[]) =>
    mockGenerateAlternatesMetadata(...args),
}));

describe("Blog slug generateMetadata", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (globalThis as { DB?: object }).DB = {};
    mockGetTranslation.mockResolvedValue({
      t: (key: string) => key,
    });
    mockGenerateAlternatesMetadata.mockReturnValue({
      canonical: "https://example.com/es/blog/visa-usa-turista",
      languages: {
        es: "https://example.com/es/blog/visa-usa-turista",
        "x-default": "https://example.com/es/blog/visa-usa-turista",
      },
    });
  });

  it("returns noindex metadata without /en canonical for misses", async () => {
    mockGetBlogPost.mockResolvedValue(null);
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", slug: "missing" }),
    });
    expect(metadata).toMatchObject({
      title: "meta.post_not_found",
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
    expect(mockGetPublishedLocalesForBlogSlug).not.toHaveBeenCalled();
    // App Router stores this miss as type "app" with status 404, which
    // cachePagesNotFound does not skip. Opt the miss out of the 30-day TTL.
    expect(unstable_noStore).toHaveBeenCalled();
  });

  it("passes only existing translation locales into alternates", async () => {
    mockGetBlogPost.mockResolvedValue({
      slug: "visa-usa-turista",
      title: "Visa USA",
      description: "Guía",
      tags: ["visa"],
      author: "Editor",
      image: null,
      publishedAt: "2024-01-01",
      lastUpdated: "2024-01-02",
    });
    mockGetPublishedLocalesForBlogSlug.mockResolvedValue(["es"]);

    await generateMetadata({
      params: Promise.resolve({ locale: "es", slug: "visa-usa-turista" }),
    });

    expect(mockGetPublishedLocalesForBlogSlug).toHaveBeenCalledWith(
      "visa-usa-turista"
    );
    expect(mockGenerateAlternatesMetadata).toHaveBeenCalledWith(
      "https://example.com",
      "blog/visa-usa-turista",
      "es",
      ["es"]
    );
    expect(unstable_noStore).not.toHaveBeenCalled();
  });

  it("falls back to the current locale when locales lookup returns empty", async () => {
    mockGetBlogPost.mockResolvedValue({
      slug: "guide",
      title: "Guide",
      description: "Desc",
      tags: [],
      author: null,
      image: null,
      publishedAt: "2024-01-01",
      lastUpdated: undefined,
    });
    mockGetPublishedLocalesForBlogSlug.mockResolvedValue([]);

    await generateMetadata({
      params: Promise.resolve({ locale: "en", slug: "guide" }),
    });

    expect(mockGenerateAlternatesMetadata).toHaveBeenCalledWith(
      "https://example.com",
      "blog/guide",
      "en",
      ["en"]
    );
  });

  it("rethrows locales lookup failures when a D1 binding is configured", async () => {
    mockGetBlogPost.mockResolvedValue({
      slug: "guide",
      title: "Guide",
      description: "Desc",
      tags: [],
      author: null,
      image: null,
      publishedAt: "2024-01-01",
      lastUpdated: undefined,
    });
    mockGetPublishedLocalesForBlogSlug.mockRejectedValue(
      new Error("Database connection failed")
    );

    await expect(
      generateMetadata({
        params: Promise.resolve({ locale: "en", slug: "guide" }),
      })
    ).rejects.toThrow("Database connection failed");
  });

  it("falls back to the current locale when preview has no database", async () => {
    delete (globalThis as { DB?: object }).DB;
    mockGetBlogPost.mockResolvedValue({
      slug: "guide",
      title: "Guide",
      description: "Desc",
      tags: [],
      author: null,
      image: null,
      publishedAt: "2024-01-01",
      lastUpdated: undefined,
    });
    mockGetPublishedLocalesForBlogSlug.mockRejectedValue(
      new Error("D1 binding is not available")
    );
    mockGenerateAlternatesMetadata.mockReturnValue({
      canonical: "https://example.com/en/blog/guide",
      languages: {
        en: "https://example.com/en/blog/guide",
        "x-default": "https://example.com/en/blog/guide",
      },
    });

    await generateMetadata({
      params: Promise.resolve({ locale: "en", slug: "guide" }),
    });

    expect(mockGenerateAlternatesMetadata).toHaveBeenCalledWith(
      "https://example.com",
      "blog/guide",
      "en",
      ["en"]
    );
  });

  it("uses an absolute fitted title and default og:image when the post has none", async () => {
    mockGetTranslation.mockImplementation(
      async (_locale: string, ns: string) => ({
        t: (key: string) =>
          ns === "common" && key === "site.name" ? "Get Travel Visa" : key,
      })
    );
    mockGetBlogPost.mockResolvedValue({
      slug: "long-guide",
      title:
        "UAE Food Dining Culture Guide for First-Time Visitors Planning a Long Trip Abroad",
      description: "Desc",
      tags: ["food"],
      author: "Editor",
      image: null,
      publishedAt: "2024-01-01",
      lastUpdated: "2024-01-02",
    });
    mockGetPublishedLocalesForBlogSlug.mockResolvedValue(["en"]);
    mockGenerateAlternatesMetadata.mockReturnValue({
      canonical: "https://example.com/en/blog/long-guide",
      languages: {
        en: "https://example.com/en/blog/long-guide",
        "x-default": "https://example.com/en/blog/long-guide",
      },
    });

    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", slug: "long-guide" }),
    });

    expect(metadata.title).toEqual({
      absolute: expect.stringMatching(/ \| Get Travel Visa$/),
    });
    expect(
      (metadata.title as { absolute: string }).absolute.length
    ).toBeLessThanOrEqual(65);
    expect(metadata.openGraph?.images).toEqual([
      {
        url: "https://example.com/icon.svg",
        width: 1200,
        height: 630,
        alt: "UAE Food Dining Culture Guide for First-Time Visitors Planning a Long Trip Abroad",
      },
    ]);
  });
});
