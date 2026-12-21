/**
 * @jest-environment node
 */

import {
  ENGLISH_SECTION_HEADINGS,
  findEnglishSectionHeadings,
  logEnglishSectionHeadings,
} from "../content-warnings";

describe("findEnglishSectionHeadings", () => {
  const arabicArticle = [
    "## هل أحتاج إلى تأشيرة؟",
    "",
    "## Quick Summary",
    "",
    "## متطلبات التأشيرة",
    "",
    "### Common Mistakes to Avoid",
  ].join("\n");

  it("finds the English headings inside a non-English article", () => {
    expect(findEnglishSectionHeadings(arabicArticle, "ar")).toEqual([
      "Quick Summary",
      "Common Mistakes to Avoid",
    ]);
  });

  it("leaves English content alone", () => {
    expect(findEnglishSectionHeadings(arabicArticle, "en")).toEqual([]);
  });

  it("accepts a bare heading and a trailing colon", () => {
    const content = "Sources:\n\nsome text\n\nFAQ\n";
    expect(findEnglishSectionHeadings(content, "de")).toEqual([
      "Sources",
      "FAQ",
    ]);
  });

  it("ignores a heading mentioned inside a sentence", () => {
    const content = "اقرأ قسم Quick Summary قبل البدء.\n";
    expect(findEnglishSectionHeadings(content, "ar")).toEqual([]);
  });

  it("reports each heading once", () => {
    const content = "## FAQ\n\ntext\n\n## FAQ\n";
    expect(findEnglishSectionHeadings(content, "ru")).toEqual(["FAQ"]);
  });

  it("returns nothing for empty content", () => {
    expect(findEnglishSectionHeadings("", "ar")).toEqual([]);
  });

  it("covers every heading the publisher is known to send", () => {
    const content = ENGLISH_SECTION_HEADINGS.map(h => `## ${h}`).join("\n");
    expect(findEnglishSectionHeadings(content, "pt")).toEqual([
      ...ENGLISH_SECTION_HEADINGS,
    ]);
  });
});

describe("logEnglishSectionHeadings", () => {
  it("logs the tool, post, locale and headings", () => {
    const info = jest.spyOn(console, "info").mockImplementation(jest.fn());
    try {
      logEnglishSectionHeadings({
        actor: "gtv-publisher",
        tool: "upsert_blog_post_locale",
        postId: 42,
        locale: "ar",
        headings: ["Quick Summary", "FAQ"],
      });

      expect(info).toHaveBeenCalledTimes(1);
      const line = JSON.parse(String(info.mock.calls[0]?.[0]));
      expect(line).toMatchObject({
        type: "mcp_audit",
        actor: "gtv-publisher",
        tool: "upsert_blog_post_locale",
        entity: "blog_post_locale",
        id: 42,
        result: "ok",
        warning: "english_section_headings_in_non_english_locale",
        postId: 42,
        locale: "ar",
        headings: ["Quick Summary", "FAQ"],
      });
      expect(typeof line.ts).toBe("string");
    } finally {
      info.mockRestore();
    }
  });
});
