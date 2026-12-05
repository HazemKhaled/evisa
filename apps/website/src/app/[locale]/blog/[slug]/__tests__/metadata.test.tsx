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
const mockGetTranslation = jest.fn();

jest.mock("../../../../../lib/services/blog-service", () => ({
  getAllBlogPostSlugsLimited: jest.fn(async () => []),
  getBlogPost: (...args: unknown[]) => mockGetBlogPost(...args),
  getRelatedBlogPostsOptimized: jest.fn(async () => []),
}));

jest.mock("../../../../i18n", () => ({
  getTranslation: (...args: unknown[]) => mockGetTranslation(...args),
}));

jest.mock("../../../../../lib/consts", () => ({
  env: { baseUrl: "https://example.com" },
}));

jest.mock("../../../../../lib/utils", () => ({
  generateAlternatesMetadata: () => ({
    canonical: "https://example.com/en/blog/slug",
  }),
}));

describe("Blog slug generateMetadata", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetTranslation.mockResolvedValue({
      t: (key: string) => key,
    });
  });

  it("returns noindex metadata without /en canonical for misses", async () => {
    mockGetBlogPost.mockResolvedValue(null);
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", slug: "missing" }),
    });
    expect(metadata).toMatchObject({
      title: "blog.meta.post_not_found",
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
  });
});
