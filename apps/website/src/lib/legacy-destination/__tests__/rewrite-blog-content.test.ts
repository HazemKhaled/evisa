/**
 * @jest-environment node
 */
import { rewriteBlogContentLinks } from "../rewrite-blog-content";

describe("rewriteBlogContentLinks", () => {
  it("rewrites slug, alpha-3, and /d/x/a/slug hrefs", () => {
    const input = [
      "[Japan](/d/japan)",
      "[Saudi](/en/d/SAU)",
      "[Guide](/d/egypt/a/egyptian-passport-global-visa-guide)",
      "[Schengen](/d/schengen-area)",
      "[EU](/en/d/EU)",
    ].join("\n");

    const { content, changes } = rewriteBlogContentLinks(input, "en");

    expect(content).toContain("[Japan](/en/d/JP)");
    expect(content).toContain("[Saudi](/en/d/SA)");
    expect(content).toContain(
      "[Guide](/en/blog/egyptian-passport-global-visa-guide)"
    );
    expect(content).toContain(
      "[Schengen](/en/blog/schengen-visa-requirements)"
    );
    expect(content).toContain("[EU](/en/blog/schengen-visa-requirements)");
    expect(changes.length).toBeGreaterThanOrEqual(5);
  });

  it("unlinks missing blog posts", () => {
    const { content, changes } = rewriteBlogContentLinks(
      "See [Business](/blog/business-travel-guide) and [Docs](/en/blog/visa-document-checklist).",
      "en"
    );
    expect(content).toBe("See Business and Docs.");
    expect(changes.filter(c => c.action === "unlink")).toHaveLength(2);
  });

  it("humanizes raw-path anchor text", () => {
    const { content } = rewriteBlogContentLinks("[/d/japan](/d/japan)", "en");
    expect(content).toBe("[Japan](/en/d/JP)");
  });

  it("is idempotent on already-canonical links", () => {
    const input = "[Japan](/en/d/JP)";
    const once = rewriteBlogContentLinks(input, "en");
    const twice = rewriteBlogContentLinks(once.content, "en");
    expect(twice.content).toBe(input);
    expect(twice.changes).toHaveLength(0);
  });
});
