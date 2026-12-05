import { render, screen } from "@testing-library/react";

import TagPage, { generateMetadata, revalidate } from "../page";

const mockGetAllTagsForLocale = jest.fn();
const mockGetBlogPostsByTag = jest.fn();
const mockNotFound = jest.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

let mockSearchParams = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => "/en/blog/t/visa",
  useSearchParams: () => mockSearchParams,
  notFound: () => mockNotFound(),
}));

jest.mock("@/lib/services/blog-service", () => ({
  getAllUniqueTagsAcrossLocales: jest.fn(async () => []),
  getAllTagsForLocale: (...args: unknown[]) => mockGetAllTagsForLocale(...args),
  getBlogPostsByTag: (...args: unknown[]) => mockGetBlogPostsByTag(...args),
  getAllBlogPosts: jest.fn(async () => []),
  getBlogPostsByDestination: jest.fn(async () => []),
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

jest.mock("@/app/i18n/client", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

jest.mock("@/components/json-ld", () => ({
  MultipleJsonLd: () => <div data-testid="multiple-json-ld" />,
}));

jest.mock("@/components/ui/page-breadcrumb", () => ({
  PageBreadcrumb: () => <nav data-testid="page-breadcrumb" />,
}));

const samplePost = {
  slug: "visa-guide",
  title: "Visa Guide",
  description: "Visa tips",
  content: "Content",
  author: "Author",
  publishedAt: "2026-01-01T00:00:00.000Z",
  image: "/img.jpg",
  destinations: ["US"],
  tags: ["visa"],
  related_visas: [],
  isPublished: true,
};

describe("Tag blog page", () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSearchParams = new URLSearchParams();
    process.env.DATABASE_URL = "postgres://test";
    mockGetAllTagsForLocale.mockResolvedValue(["visa", "travel"]);
    mockGetBlogPostsByTag.mockResolvedValue([samplePost]);
  });

  afterAll(() => {
    process.env.DATABASE_URL = originalDatabaseUrl;
  });

  it("exports daily revalidate TTL", () => {
    expect(revalidate).toBe(86400);
  });

  it("renders posts for a known tag", async () => {
    const element = await TagPage({
      params: Promise.resolve({ locale: "en", tag: "visa" }),
    });

    render(element);

    expect(mockGetAllTagsForLocale).toHaveBeenCalledWith("en");
    expect(mockGetBlogPostsByTag).toHaveBeenCalledWith("visa", "en");
    expect(screen.getByText("Visa Guide")).toBeInTheDocument();
  });

  it("calls notFound for unknown tags", async () => {
    await expect(
      TagPage({
        params: Promise.resolve({ locale: "en", tag: "nonexistent-tag-xyz" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mockNotFound).toHaveBeenCalled();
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
