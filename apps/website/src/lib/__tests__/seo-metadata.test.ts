import {
  buildDocumentTitle,
  defaultOpenGraphImages,
  DOCUMENT_TITLE_MAX_LENGTH,
  fitPageTitleSegment,
  MIN_INDEXABLE_TAG_POSTS,
  resolveOpenGraphImages,
  resolveTagLinkHref,
  resolveTwitterImages,
} from "../seo-metadata";

jest.mock("@/lib/consts", () => ({
  env: { baseUrl: "https://gettravelvisa.com" },
}));

describe("seo-metadata", () => {
  it("exports the thin-tag indexing threshold", () => {
    expect(MIN_INDEXABLE_TAG_POSTS).toBe(3);
  });

  describe("resolveTagLinkHref", () => {
    it("links to indexable tags", () => {
      expect(
        resolveTagLinkHref("tourist-visa", "en", ["tourist-visa", "visa-fee"])
      ).toBe("/en/blog/t/tourist-visa");
    });

    it("returns null for tags outside the indexable set", () => {
      expect(resolveTagLinkHref("usa", "en", ["tourist-visa"])).toBeNull();
    });

    it("encodes the tag in the URL", () => {
      expect(resolveTagLinkHref("saudi arabia", "en", ["saudi arabia"])).toBe(
        "/en/blog/t/saudi%20arabia"
      );
    });

    it("falls back to always-linkable when no set is provided", () => {
      expect(resolveTagLinkHref("usa", "en")).toBe("/en/blog/t/usa");
      expect(resolveTagLinkHref("usa", "en", undefined)).toBe("/en/blog/t/usa");
    });
  });

  it("keeps short page titles unchanged", () => {
    expect(fitPageTitleSegment("Travel Blog", "Get Travel Visa")).toBe(
      "Travel Blog"
    );
  });

  it("truncates long page titles so the full document title fits", () => {
    const brand = "Get Travel Visa";
    const longTitle =
      "UAE Food Dining Culture Guide for First-Time Visitors Planning a Long Trip";
    const segment = fitPageTitleSegment(longTitle, brand);
    const full = `${segment} | ${brand}`;
    expect(full.length).toBeLessThanOrEqual(DOCUMENT_TITLE_MAX_LENGTH);
    expect(segment.endsWith("...")).toBe(true);
  });

  it("keeps truncated titles within maxLength even without word boundaries", () => {
    const brand = "Get Travel Visa";
    const segment = fitPageTitleSegment("A".repeat(80), brand);
    expect(`${segment} | ${brand}`.length).toBeLessThanOrEqual(
      DOCUMENT_TITLE_MAX_LENGTH
    );
  });

  it("builds an absolute document title with brand suffix", () => {
    expect(buildDocumentTitle("Travel Blog", "Get Travel Visa")).toBe(
      "Travel Blog | Get Travel Visa"
    );
  });

  it("returns the default OG image", () => {
    expect(defaultOpenGraphImages("Get Travel Visa")).toEqual([
      {
        url: "https://gettravelvisa.com/icon.svg",
        width: 1200,
        height: 630,
        alt: "Get Travel Visa",
      },
    ]);
  });

  it("prefers a primary OG image and falls back to the default", () => {
    expect(
      resolveOpenGraphImages("https://cdn.example/hero.jpg", "Alt")
    ).toEqual([
      {
        url: "https://cdn.example/hero.jpg",
        width: 1200,
        height: 630,
        alt: "Alt",
      },
    ]);
    expect(resolveOpenGraphImages(null, "Alt")).toEqual(
      defaultOpenGraphImages("Alt")
    );
    expect(resolveTwitterImages(undefined)).toEqual([
      "https://gettravelvisa.com/icon.svg",
    ]);
    expect(resolveTwitterImages("https://cdn.example/hero.jpg")).toEqual([
      "https://cdn.example/hero.jpg",
    ]);
  });
});
