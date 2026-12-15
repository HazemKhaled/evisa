import { render, screen } from "@testing-library/react";

import { getAllBlogPosts } from "@/lib/services/blog-service";

import BlogPaginatedPage, {
  generateMetadata,
  generateStaticParams,
  revalidate,
} from "../page";

const mockGetAllBlogPosts = getAllBlogPosts as jest.MockedFunction<
  typeof getAllBlogPosts
>;

const mockRedirect = jest.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockNotFound = jest.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => "/en/blog/page/2",
  useSearchParams: () => new URLSearchParams(),
  redirect: (url: string) => mockRedirect(url),
  notFound: () => mockNotFound(),
}));

jest.mock("@/app/i18n", () => ({
  getTranslation: jest.fn(async (_locale: string, ns: string) => ({
    t: (key: string) => {
      if (ns === "common") {
        const commonMap: Record<string, string> = {
          "pagination.page": "Page",
          "pagination.of": "of",
          "pagination.previous": "Previous",
          "pagination.next": "Next",
        };
        return commonMap[key] || key;
      }
      const blogMap: Record<string, string> = {
        title: "Travel Blog",
        subtitle: "Expert travel guides",
        keywords: "travel, visa",
        empty_state: "No blog posts available yet.",
        "search.placeholder": "Search blog posts...",
        "search.heading": "Search Results",
        "pagination.showing": "Showing",
        "pagination.post": "post",
        "pagination.posts": "posts",
        "pagination.on": "on",
        "pagination.page": "Page",
        "pagination.of": "of",
        "pagination.previous": "Previous",
        "pagination.next": "Next",
      };
      return blogMap[key] || key;
    },
  })),
}));

jest.mock("@/app/i18n/client", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const mockPosts = Array.from({ length: 12 }, (_, idx) => ({
  id: idx + 1,
  slug: `post-${idx + 1}`,
  title: idx === 0 ? "schengen visa guide" : `Blog Post ${idx + 1}`,
  description: `Description for post ${idx + 1}`,
  content: `Content for post ${idx + 1}`,
  author: "Editor",
  publishedAt: "2026-01-15T00:00:00.000Z",
  image: "/images/test.jpg",
  destinations: ["US"],
  tags: ["visa"],
  isPublished: true,
}));

jest.mock("@/lib/services/blog-service", () => ({
  getAllBlogPosts: jest.fn(async () => mockPosts),
  getBlogPostsByDestination: jest.fn(async () => []),
  getBlogPostsByTag: jest.fn(async () => []),
  getIndexableTagsForLocale: jest.fn(async () => ["visa"]),
}));

describe("Blog path-based pagination page", () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    mockRedirect.mockClear();
    mockNotFound.mockClear();
    mockGetAllBlogPosts.mockResolvedValue(mockPosts);
    process.env.DATABASE_URL = "postgres://test";
  });

  afterAll(() => {
    process.env.DATABASE_URL = originalDatabaseUrl;
  });

  it("exports daily revalidate TTL", () => {
    expect(revalidate).toBe(86400);
  });

  it("generateStaticParams includes page 2+ only", async () => {
    const params = await generateStaticParams();
    expect(params).toEqual(expect.arrayContaining([{ locale: "en", n: "2" }]));
    expect(params.some(p => p.n === "1")).toBe(false);
  });

  it("metadata includes Page N and self-canonical", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", n: "2" }),
    });
    expect(metadata.title).toBe("Travel Blog – Page 2");
    expect(metadata.alternates?.canonical).toContain("/en/blog/page/2");
  });

  it("renders page 2 post slugs distinct from page 1", async () => {
    const ui = await BlogPaginatedPage({
      params: Promise.resolve({ locale: "en", n: "2" }),
    });
    render(ui);

    expect(screen.getByText("Blog Post 10")).toBeInTheDocument();
    expect(screen.getByText("Blog Post 12")).toBeInTheDocument();
    expect(screen.queryByText("schengen visa guide")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "1" })).toHaveAttribute(
      "href",
      "/en/blog"
    );
    expect(screen.getByRole("link", { name: "2" })).toHaveAttribute(
      "href",
      "/en/blog/page/2"
    );
  });

  it("redirects /page/1 to the blog index", async () => {
    await expect(
      BlogPaginatedPage({
        params: Promise.resolve({ locale: "en", n: "1" }),
      })
    ).rejects.toThrow("NEXT_REDIRECT:/en/blog");
    expect(mockRedirect).toHaveBeenCalledWith("/en/blog");
  });

  it("notFounds invalid page segments", async () => {
    await expect(
      BlogPaginatedPage({
        params: Promise.resolve({ locale: "en", n: "abc" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("notFounds pages past the last published page", async () => {
    // 12 posts / 9 per page => 2 pages; page 3 and 999 are out of range.
    await expect(
      BlogPaginatedPage({
        params: Promise.resolve({ locale: "en", n: "3" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(
      BlogPaginatedPage({
        params: Promise.resolve({ locale: "en", n: "999" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mockNotFound).toHaveBeenCalled();
  });

  it("generateMetadata notFounds out-of-range pages (no soft-200 canonical)", async () => {
    await expect(
      generateMetadata({
        params: Promise.resolve({ locale: "en", n: "999" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("rethrows DB errors when DATABASE_URL is set instead of 404ing", async () => {
    mockGetAllBlogPosts.mockRejectedValueOnce(new Error("db down"));
    await expect(
      BlogPaginatedPage({
        params: Promise.resolve({ locale: "en", n: "2" }),
      })
    ).rejects.toThrow("db down");
    expect(mockNotFound).not.toHaveBeenCalled();
  });
});
