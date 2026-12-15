import {
  BLOG_POSTS_PER_PAGE,
  buildBlogPagePath,
  buildDestinationsPagePath,
  DESTINATIONS_PER_PAGE,
  parsePageSegment,
  totalPagesFor,
} from "../catalog-pagination";

describe("catalog-pagination", () => {
  it("keeps page 1 on the index path", () => {
    expect(buildBlogPagePath("en", 1)).toBe("/en/blog");
    expect(buildDestinationsPagePath("ar", 1)).toBe("/ar/d");
  });

  it("builds path-based pages for n >= 2", () => {
    expect(buildBlogPagePath("en", 2)).toBe("/en/blog/page/2");
    expect(buildDestinationsPagePath("es", 10)).toBe("/es/d/page/10");
  });

  it("parses positive integer page segments only", () => {
    expect(parsePageSegment("2")).toBe(2);
    expect(parsePageSegment("01")).toBe(1);
    expect(parsePageSegment("0")).toBeNull();
    expect(parsePageSegment("-1")).toBeNull();
    expect(parsePageSegment("abc")).toBeNull();
    expect(parsePageSegment(undefined)).toBeNull();
  });

  it("computes total pages from item counts", () => {
    expect(totalPagesFor(45, BLOG_POSTS_PER_PAGE)).toBe(5);
    expect(totalPagesFor(20, DESTINATIONS_PER_PAGE)).toBe(1);
    expect(totalPagesFor(21, DESTINATIONS_PER_PAGE)).toBe(2);
    expect(totalPagesFor(0, BLOG_POSTS_PER_PAGE)).toBe(1);
  });
});
