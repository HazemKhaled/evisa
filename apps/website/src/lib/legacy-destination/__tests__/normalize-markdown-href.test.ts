/**
 * @jest-environment node
 */
import { normalizeInternalMarkdownHref } from "../normalize-markdown-href";

describe("normalizeInternalMarkdownHref", () => {
  it("prefixes locale on bare /d/ and /blog/ paths", () => {
    expect(normalizeInternalMarkdownHref("/d/SA", "en")).toBe("/en/d/SA");
    expect(normalizeInternalMarkdownHref("/blog/foo", "es")).toBe(
      "/es/blog/foo"
    );
  });

  it("rewrites legacy slug and alpha-3 hrefs", () => {
    expect(normalizeInternalMarkdownHref("/d/japan", "en")).toBe("/en/d/JP");
    expect(normalizeInternalMarkdownHref("/en/d/JPN", "en")).toBe("/en/d/JP");
  });

  it("rewrites retired article paths", () => {
    expect(
      normalizeInternalMarkdownHref(
        "/d/japan/a/japan-visa-for-indians-guide",
        "en"
      )
    ).toBe("/en/blog/japan-visa-for-indians-guide");
  });

  it("leaves external links unchanged", () => {
    expect(
      normalizeInternalMarkdownHref("https://example.com/d/japan", "en")
    ).toBe("https://example.com/d/japan");
  });
});
