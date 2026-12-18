import { render, screen } from "@testing-library/react";

import DestinationBlog, {
  generateMetadata,
  generateStaticParams,
  revalidate,
} from "../page";

const mockGetBlogPostsByDestination = jest.fn();
const mockGetLocalesWithDestinationBlogPosts = jest.fn();
const mockGetDestinationsListWithMetadata = jest.fn();
const mockGetDestinationDetails = jest.fn();
const mockGenerateAlternatesMetadata = jest.fn();
const mockNotFound = jest.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

let mockSearchParams = new URLSearchParams();
const mockPush = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/en/d/US/blog",
  useSearchParams: () => mockSearchParams,
  notFound: () => mockNotFound(),
}));

jest.mock("@/lib/services/blog-service", () => ({
  getBlogPostsByDestination: (...args: unknown[]) =>
    mockGetBlogPostsByDestination(...args),
  getLocalesWithDestinationBlogPosts: (...args: unknown[]) =>
    mockGetLocalesWithDestinationBlogPosts(...args),
  getAllBlogPosts: jest.fn(async () => []),
  getBlogPostsByTag: jest.fn(async () => []),
  getIndexableTagsForLocale: jest.fn(async () => []),
}));

jest.mock("@/lib/utils", () => ({
  generateAlternatesMetadata: (...args: unknown[]) =>
    mockGenerateAlternatesMetadata(...args),
}));

jest.mock("@/lib/services/country-service", () => ({
  getDestinationsListWithMetadata: (...args: unknown[]) =>
    mockGetDestinationsListWithMetadata(...args),
  getDestinationDetails: (...args: unknown[]) =>
    mockGetDestinationDetails(...args),
  validateCountryCode: (code: string) =>
    /^[A-Z]{2}$/.test(code.trim()) ? code.trim() : null,
}));

jest.mock("@/app/i18n", () => ({
  getTranslation: jest.fn(() =>
    Promise.resolve({
      t: (key: string, params?: Record<string, string>) => {
        if (params?.destination) return `${key}:${params.destination}`;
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
  PageBreadcrumb: ({
    items,
  }: {
    items: { label: string; href?: string }[];
  }) => (
    <nav data-testid="page-breadcrumb">
      {items.map((item, i) => (
        <span key={i}>{item.label}</span>
      ))}
    </nav>
  ),
}));

const samplePost = {
  slug: "us-visa-guide",
  title: "US Visa Guide",
  description: "Everything about US visas",
  content: "Content",
  author: "Author",
  publishedAt: "2026-01-01T00:00:00.000Z",
  image: "/img.jpg",
  destinations: ["US"],
  tags: ["visa"],
  related_visas: [],
  isPublished: true,
};

describe("DestinationBlog page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSearchParams = new URLSearchParams();
    (globalThis as { DB?: object }).DB = {};
    mockGetDestinationDetails.mockResolvedValue({
      code: "US",
      localizedName: "United States",
    });
    mockGetBlogPostsByDestination.mockResolvedValue([samplePost]);
    mockGetLocalesWithDestinationBlogPosts.mockResolvedValue(["en"]);
    mockGenerateAlternatesMetadata.mockReturnValue({
      canonical: "https://example.com/en/d/US/blog",
      languages: { en: "https://example.com/en/d/US/blog" },
    });
  });

  afterAll(() => {
    delete (globalThis as { DB?: object }).DB;
  });

  it("exports daily revalidate TTL", () => {
    expect(revalidate).toBe(86400);
  });

  it("renders destination blog posts via BlogCatalogServer without awaiting searchParams", async () => {
    const element = await DestinationBlog({
      params: Promise.resolve({ locale: "en", destination: "US" }),
    });

    render(element);

    expect(mockGetBlogPostsByDestination).toHaveBeenCalledWith("US", "en");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "destination.title:United States"
    );
    expect(screen.getByText("US Visa Guide")).toBeInTheDocument();
  });

  it("renders the page requested by ?page= on the client without a dynamic server render", async () => {
    mockSearchParams = new URLSearchParams("page=2");
    mockGetBlogPostsByDestination.mockResolvedValue(
      Array.from({ length: 10 }, (_, index) => ({
        ...samplePost,
        slug: `post-${index + 1}`,
        title: `Post ${index + 1}`,
      }))
    );

    const element = await DestinationBlog({
      params: Promise.resolve({ locale: "en", destination: "US" }),
    });

    render(element);

    expect(screen.getByText("Post 10")).toBeInTheDocument();
    expect(screen.queryByText("Post 1")).not.toBeInTheDocument();
  });

  it("calls notFound for invalid destination codes", async () => {
    await expect(
      DestinationBlog({
        params: Promise.resolve({ locale: "en", destination: "ZZZ" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mockNotFound).toHaveBeenCalled();
    expect(mockGetDestinationDetails).not.toHaveBeenCalled();
  });

  it("calls notFound for unknown destinations", async () => {
    mockGetDestinationDetails.mockResolvedValue(null);

    await expect(
      DestinationBlog({
        params: Promise.resolve({ locale: "en", destination: "ZZ" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mockNotFound).toHaveBeenCalled();
  });

  it("calls notFound when a real destination has zero posts", async () => {
    mockGetBlogPostsByDestination.mockResolvedValue([]);

    await expect(
      DestinationBlog({
        params: Promise.resolve({ locale: "en", destination: "US" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mockNotFound).toHaveBeenCalled();
  });

  it("treats a destination lookup failure without a D1 binding as a miss", async () => {
    delete (globalThis as { DB?: object }).DB;
    mockGetDestinationDetails.mockRejectedValue(new Error("no binding"));

    await expect(
      DestinationBlog({
        params: Promise.resolve({ locale: "en", destination: "US" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mockNotFound).toHaveBeenCalled();
  });

  it("propagates production DB errors instead of treating them as empty", async () => {
    mockGetBlogPostsByDestination.mockRejectedValue(
      new Error("Neon HTTP 402 quota exceeded")
    );

    await expect(
      DestinationBlog({
        params: Promise.resolve({ locale: "en", destination: "US" }),
      })
    ).rejects.toThrow("Neon HTTP 402 quota exceeded");
    expect(mockNotFound).not.toHaveBeenCalled();
  });

  it("degrades generateStaticParams to empty list when country service rejects", async () => {
    mockGetDestinationsListWithMetadata.mockRejectedValue(
      new Error("DB unavailable")
    );

    await expect(generateStaticParams()).resolves.toEqual([]);
  });

  it("generates localized metadata for destination blog route", async () => {
    mockGetDestinationDetails.mockResolvedValue({
      code: "SA",
      localizedName: "Saudi Arabia",
    });
    mockGetBlogPostsByDestination.mockResolvedValue([samplePost]);
    mockGetLocalesWithDestinationBlogPosts.mockResolvedValue(["en", "fr"]);

    const saMetadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", destination: "SA" }),
    });

    expect(saMetadata.title).toBe("destination.title:Saudi Arabia");
    expect(saMetadata.description).toBe("destination.subtitle:Saudi Arabia");
    expect(saMetadata.robots).toBeUndefined();
    expect(mockGenerateAlternatesMetadata).toHaveBeenCalledWith(
      expect.any(String),
      "d/SA/blog",
      "en",
      ["en", "fr"]
    );
  });

  it("falls back to the current locale when destination locales lookup fails without a D1 binding", async () => {
    delete (globalThis as { DB?: object }).DB;
    mockGetDestinationDetails.mockResolvedValue({
      code: "SA",
      localizedName: "Saudi Arabia",
    });
    mockGetBlogPostsByDestination.mockResolvedValue([samplePost]);
    mockGetLocalesWithDestinationBlogPosts.mockRejectedValue(
      new Error("D1 binding is not available")
    );

    await generateMetadata({
      params: Promise.resolve({ locale: "en", destination: "SA" }),
    });

    expect(mockGenerateAlternatesMetadata).toHaveBeenCalledWith(
      expect.any(String),
      "d/SA/blog",
      "en",
      ["en"]
    );
  });

  it("falls back to the current locale when locales lookup returns empty", async () => {
    mockGetDestinationDetails.mockResolvedValue({
      code: "SA",
      localizedName: "Saudi Arabia",
    });
    mockGetBlogPostsByDestination.mockResolvedValue([samplePost]);
    mockGetLocalesWithDestinationBlogPosts.mockResolvedValue([]);

    await generateMetadata({
      params: Promise.resolve({ locale: "en", destination: "SA" }),
    });

    expect(mockGenerateAlternatesMetadata).toHaveBeenCalledWith(
      expect.any(String),
      "d/SA/blog",
      "en",
      ["en"]
    );
  });

  it("rethrows destination locales lookup failures when a D1 binding is configured", async () => {
    mockGetDestinationDetails.mockResolvedValue({
      code: "SA",
      localizedName: "Saudi Arabia",
    });
    mockGetBlogPostsByDestination.mockResolvedValue([samplePost]);
    mockGetLocalesWithDestinationBlogPosts.mockRejectedValue(
      new Error("Database connection failed")
    );

    await expect(
      generateMetadata({
        params: Promise.resolve({ locale: "en", destination: "SA" }),
      })
    ).rejects.toThrow("Database connection failed");
  });

  it("falls back to Intl country name when localizedName is the ISO code", async () => {
    mockGetDestinationDetails.mockResolvedValue({
      code: "SA",
      localizedName: "SA",
    });
    mockGetBlogPostsByDestination.mockResolvedValue([samplePost]);

    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", destination: "SA" }),
    });

    expect(metadata.title).toBe("destination.title:Saudi Arabia");
    expect(metadata.description).toBe("destination.subtitle:Saudi Arabia");
  });

  it("returns noindex metadata without /en canonical for invalid destinations", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", destination: "japan" }),
    });

    expect(metadata).toMatchObject({
      title: "meta.post_not_found",
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
  });

  it("returns noindex metadata for unknown destinations", async () => {
    mockGetDestinationDetails.mockResolvedValue(null);

    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", destination: "ZZ" }),
    });

    expect(metadata).toMatchObject({
      title: "meta.post_not_found",
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
  });
});
