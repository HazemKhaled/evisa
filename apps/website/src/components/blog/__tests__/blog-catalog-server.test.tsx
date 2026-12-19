/**
 * @jest-environment node
 */
import { getAllBlogPosts } from "@/lib/services/blog-service";

import { BlogCatalogServer } from "../blog-catalog-server";

const mockBreadcrumbJsonLd = jest.fn(
  (items: { name: string; url: string }[]) => items
);

jest.mock("@/app/i18n", () => ({
  getTranslation: jest.fn(async () => ({
    t: (key: string, params?: Record<string, string>) =>
      params?.tag ? `${key}:${params.tag}` : key,
  })),
}));

jest.mock("@/lib/services/blog-service", () => ({
  getAllBlogPosts: jest.fn(async () => []),
  getBlogPostsByTag: jest.fn(async () => []),
  getBlogPostsByDestination: jest.fn(async () => []),
  getIndexableTagsForLocale: jest.fn(async () => []),
}));

jest.mock("@/lib/json-ld", () => ({
  getCanonicalBlogUrl: () => "https://example.com/en/blog",
  generateBlogJsonLd: () => ({}),
  generateBreadcrumbData: (items: { name: string; url: string }[]) => {
    mockBreadcrumbJsonLd(items);
    return { itemListElement: [] };
  },
  generateBreadcrumbListJsonLd: () => ({}),
  generateCollectionPageJsonLd: () => ({}),
}));

jest.mock("@/lib/consts", () => ({
  env: { baseUrl: "https://example.com" },
  getBaseUrl: jest.fn(async () => "https://example.com"),
}));

jest.mock("@/components/static-page-layout", () => ({
  StaticPageLayout: ({ children }: { children: unknown }) => children,
}));

jest.mock("@/components/json-ld", () => ({
  MultipleJsonLd: () => null,
}));

jest.mock("@/components/blog/blog-catalog-client", () => ({
  BlogCatalogView: () => null,
  BlogCatalogClient: () => null,
}));

function breadcrumbLabels(): string[] {
  const call = mockBreadcrumbJsonLd.mock.calls.at(-1);
  const items = call?.[0] ?? [];
  return items.map(item => item.name);
}

describe("BlogCatalogServer tag breadcrumbs", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("uses the tag name in the breadcrumb when a label is provided", async () => {
    await BlogCatalogServer({
      locale: "en",
      tag: "indian-passport",
      tagLabel: "Indian Passport",
    });

    expect(breadcrumbLabels()).toContain("Indian Passport");
    expect(breadcrumbLabels()).not.toContain("indian-passport");
  });

  it("falls back to the route tag when no label is provided", async () => {
    await BlogCatalogServer({ locale: "en", tag: "indian-passport" });

    expect(breadcrumbLabels()).toContain("indian-passport");
  });
});

describe("BlogCatalogServer database failures", () => {
  const globalWithDb = globalThis as { DB?: unknown };

  beforeEach(() => {
    jest.clearAllMocks();
    delete globalWithDb.DB;
  });

  afterAll(() => {
    delete globalWithDb.DB;
  });

  it("surfaces a blog query failure when the database is configured", async () => {
    globalWithDb.DB = {};
    (getAllBlogPosts as jest.Mock).mockRejectedValueOnce(
      new Error("blog query failed")
    );

    await expect(BlogCatalogServer({ locale: "en" })).rejects.toThrow(
      "blog query failed"
    );
  });

  it("falls back to the empty state without a D1 binding", async () => {
    (getAllBlogPosts as jest.Mock).mockRejectedValueOnce(
      new Error("no D1 binding")
    );

    await expect(BlogCatalogServer({ locale: "en" })).resolves.toBeTruthy();
  });
});
