import { unstable_noStore } from "next/cache";

import BlogPost, { revalidate } from "../page";

const mockGetBlogPost = jest.fn();
const mockNotFound = jest.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

jest.mock("next/navigation", () => ({
  notFound: () => mockNotFound(),
}));

jest.mock("../../../../../components/blog/blog-post-detail", () => ({
  BlogPostDetail: () => null,
}));
jest.mock("../../../../../components/json-ld", () => ({
  MultipleJsonLd: () => null,
}));
jest.mock("../../../../../components/static-page-layout", () => ({
  StaticPageLayout: ({ children }: { children: unknown }) => children,
}));

jest.mock("../../../../../lib/services/blog-service", () => ({
  getAllBlogPostSlugsLimited: jest.fn(async () => []),
  getBlogPost: (...args: unknown[]) => mockGetBlogPost(...args),
  getPublishedLocalesForBlogSlug: jest.fn(async () => ["en"]),
  getRelatedBlogPostsOptimized: jest.fn(async () => []),
}));

jest.mock("../../../../i18n", () => ({
  getTranslation: jest.fn(async () => ({
    t: (key: string) => key,
  })),
}));

jest.mock("../../../../../lib/consts", () => ({
  env: { baseUrl: "https://example.com" },
}));

describe("Blog slug page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("keeps the 30-day TTL for a published post", () => {
    expect(revalidate).toBe(2592000);
  });

  it("does not cache an App Router notFound miss for the page TTL", async () => {
    mockGetBlogPost.mockResolvedValue(null);

    await expect(
      BlogPost({
        params: Promise.resolve({
          locale: "en",
          slug: "uae-golden-visa-requirements-2027",
        }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");

    expect(mockNotFound).toHaveBeenCalledTimes(1);
    expect(unstable_noStore).toHaveBeenCalled();
  });

  it("leaves a published post on the ISR cache", async () => {
    mockGetBlogPost.mockResolvedValue({
      slug: "visa-usa-turista",
      title: "Visa USA",
      description: "Guide",
      tags: [],
      destinations: [],
      passports: [],
      author: "Editor",
      image: null,
      publishedAt: "2024-01-01",
      lastUpdated: "2024-01-02",
    });

    await BlogPost({
      params: Promise.resolve({ locale: "en", slug: "visa-usa-turista" }),
    });

    expect(mockNotFound).not.toHaveBeenCalled();
    expect(unstable_noStore).not.toHaveBeenCalled();
  });
});
