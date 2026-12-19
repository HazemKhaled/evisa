import TagPage, { generateMetadata, revalidate } from "../page";

const mockGetAllTagsForLocale = jest.fn();
const mockGetTagDisplayName = jest.fn();
const mockGetBlogPostsByTag = jest.fn();
const mockBlogCatalogServer = jest.fn((_props?: unknown) => null);
const mockNotFound = jest.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

jest.mock("next/navigation", () => ({
  notFound: () => mockNotFound(),
}));

jest.mock("@/components/blog/blog-catalog-server", () => ({
  BlogCatalogServer: (props: unknown) => mockBlogCatalogServer(props),
  decodedOrOriginalTag: (tag: string) => {
    try {
      return decodeURIComponent(tag);
    } catch {
      return tag;
    }
  },
}));

jest.mock("@/lib/services/blog-service", () => ({
  getAllUniqueTagsAcrossLocales: jest.fn(async () => []),
  getAllTagsForLocale: (...args: unknown[]) => mockGetAllTagsForLocale(...args),
  getBlogPostsByTag: (...args: unknown[]) => mockGetBlogPostsByTag(...args),
  getTagDisplayName: (...args: unknown[]) => mockGetTagDisplayName(...args),
  getIndexableTagsForLocale: jest.fn(async () => []),
}));

jest.mock("@/lib/consts", () => ({
  env: { baseUrl: "https://example.com" },
}));

jest.mock("@/app/i18n", () => ({
  getTranslation: jest.fn((locale: string, ns: string) =>
    Promise.resolve({
      t: (key: string, params?: Record<string, string>) => {
        if (ns === "common" && key === "site.name") {
          return "Get Travel Visa";
        }
        if (params?.tag) {
          if (key === "metadata.tag_title_template") {
            return `${params.tag} - ${params.title ?? "title"}`;
          }
          return `${key}:${params.tag}`;
        }
        return key;
      },
    })
  ),
}));

describe("Tag blog page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (globalThis as { DB?: object }).DB = {};
    mockGetAllTagsForLocale.mockResolvedValue(["visa", "travel"]);
    mockGetBlogPostsByTag.mockResolvedValue([{}, {}, {}]);
    mockGetTagDisplayName.mockResolvedValue("Visa Requirements");
  });

  afterAll(() => {
    delete (globalThis as { DB?: object }).DB;
  });

  it("exports daily revalidate TTL", () => {
    expect(revalidate).toBe(86400);
  });

  it("delegates known tags to BlogCatalogServer", async () => {
    await TagPage({
      params: Promise.resolve({ locale: "en", tag: "visa" }),
    });

    expect(mockGetAllTagsForLocale).toHaveBeenCalledWith("en");
    expect(mockBlogCatalogServer).toHaveBeenCalledWith({
      locale: "en",
      tag: "visa",
      tagLabel: "Visa Requirements",
    });
  });

  it("calls notFound for unknown tags", async () => {
    await expect(
      TagPage({
        params: Promise.resolve({ locale: "en", tag: "nonexistent-tag-xyz" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mockNotFound).toHaveBeenCalled();
    expect(mockBlogCatalogServer).not.toHaveBeenCalled();
  });

  it("returns noindex metadata without /en canonical for unknown tags", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", tag: "nonexistent-tag-xyz" }),
    });

    expect(metadata).toMatchObject({
      title: "meta.post_not_found",
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
  });

  it("generates indexable metadata with og:image for tags with enough posts", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", tag: "visa" }),
    });

    // The tag label is asked for in the page's own locale, so a tag with a
    // row in blog_tags_i18n shows the translated name in the title.
    expect(mockGetTagDisplayName).toHaveBeenCalledWith("visa", "en");
    expect(metadata.title).toBe("Visa Requirements - title");
    expect(metadata.robots).toBeUndefined();
    expect(metadata.openGraph).toMatchObject({
      images: [
        {
          url: "https://example.com/icon.svg",
          width: 1200,
          height: 630,
          alt: "Get Travel Visa",
        },
      ],
    });
  });

  it("falls back to a readable slug when the tag has no stored name", async () => {
    mockGetTagDisplayName.mockResolvedValue(null);

    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", tag: "visa" }),
    });

    expect(metadata.title).toBe("Visa - title");
  });

  it("falls back to a readable slug when the name lookup fails without a D1 binding", async () => {
    delete (globalThis as { DB?: object }).DB;
    mockGetTagDisplayName.mockRejectedValue(new Error("no binding"));

    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", tag: "visa" }),
    });

    expect(metadata.title).toBe("Visa - title");
  });

  it("rethrows a name lookup failure when a D1 binding is configured", async () => {
    (globalThis as { DB?: object }).DB = {};
    mockGetTagDisplayName.mockRejectedValue(new Error("db down"));

    await expect(
      generateMetadata({
        params: Promise.resolve({ locale: "en", tag: "visa" }),
      })
    ).rejects.toThrow("db down");
  });

  it("noindexes thin tags with fewer than 3 posts while keeping follow", async () => {
    mockGetBlogPostsByTag.mockResolvedValue([{}]);

    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", tag: "visa" }),
    });

    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it("keeps a tag indexable when the post count fails without a D1 binding", async () => {
    delete (globalThis as { DB?: object }).DB;
    mockGetBlogPostsByTag.mockRejectedValue(new Error("no binding"));

    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", tag: "visa" }),
    });

    expect(metadata.title).toBe("Visa Requirements - title");
    expect(metadata.robots).toBeUndefined();
  });

  it("rethrows tag post-count failures when a D1 binding is configured", async () => {
    mockGetBlogPostsByTag.mockRejectedValue(new Error("count down"));

    await expect(
      generateMetadata({
        params: Promise.resolve({ locale: "en", tag: "visa" }),
      })
    ).rejects.toThrow("count down");
  });

  it("propagates production DB errors instead of treating them as unknown tags", async () => {
    mockGetAllTagsForLocale.mockRejectedValue(new Error("DB unavailable"));

    await expect(
      TagPage({
        params: Promise.resolve({ locale: "en", tag: "visa" }),
      })
    ).rejects.toThrow("DB unavailable");
    expect(mockNotFound).not.toHaveBeenCalled();
  });
});
