import TagPage, { generateMetadata, revalidate } from "../page";

const mockGetAllTagsForLocale = jest.fn();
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
}));

jest.mock("@/app/i18n", () => ({
  getTranslation: jest.fn(() =>
    Promise.resolve({
      t: (key: string, params?: Record<string, string>) => {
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
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.DATABASE_URL = "postgres://test";
    mockGetAllTagsForLocale.mockResolvedValue(["visa", "travel"]);
  });

  afterAll(() => {
    process.env.DATABASE_URL = originalDatabaseUrl;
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

  it("generates indexable metadata for known tags", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", tag: "visa" }),
    });

    expect(metadata.title).toBe("visa - title");
    expect(metadata.robots).toBeUndefined();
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
