/**
 * @jest-environment node
 */

import { formatViolations, isAnchorlessParagraph, lintArticle } from "../content-lint";

const article = (body: string) =>
  lintArticle({ locale: "en", title: "Thailand visa", content: body });

const rules = (body: string) => article(body).map(violation => violation.rule);

describe("lintArticle", () => {
  it("passes an article that carries facts and no tells", () => {
    const clean = [
      "Thailand's Non-Immigrant O-A visa requires an applicant to be 50 or older.",
      "",
      "The Immigration Bureau lists the fee as THB 2,000, checked 2 January 2027.",
    ].join("\n");
    expect(article(clean)).toEqual([]);
  });

  it("catches the internal labels that leaked onto published pages", () => {
    const leaked = [
      "## English version: Thailand Retirement Visa",
      "Subtitle: Everything you need to know",
      "Meta description: Retirement in Thailand",
      "Lokales Hauptkeyword: thailand retiro visa",
      "## Versión en español: Visa de Retiro",
    ].join("\n");
    expect(rules(leaked).filter(rule => rule === "label-leak")).toHaveLength(5);
  });

  it("catches ;. left behind by a find-and-replace", () => {
    expect(rules("The fee varies by nationality and circumstance;.")).toContain(
      "semicolon-dot"
    );
  });

  it("budgets about one em dash per 300 words", () => {
    const words = Array.from({ length: 300 }, () => "word").join(" ");
    expect(rules(`${words} — one dash is fine.`)).not.toContain("em-dash-cap");
    expect(rules(`${words} — one — two — three — four.`)).toContain("em-dash-cap");
  });

  it("catches the stock constructions", () => {
    expect(rules("It is not just a visa, it is a journey.")).toContain("not-just");
    expect(rules("This guide covers everything you need.")).toContain("this-guide");
    expect(rules("## Bottom Line Up Front\n\nApply early.")).toContain("bluf-heading");
    expect(rules("Picture this: you land in Bangkok.")).toContain("marketing-voice");
    expect(rules("## 🎉 Celebration time")).toContain("emoji-heading");
  });

  it("reports the locale and the offending text", () => {
    const violations = lintArticle({
      locale: "de",
      title: "Visum",
      content: "## Deutsche Version: Visum für Thailand",
    });
    const message = formatViolations(violations, "de");
    expect(message).toContain("(de)");
    expect(message).toContain("label-leak");
  });
});

describe("isAnchorlessParagraph", () => {
  it("flags a long paragraph that names nothing", () => {
    expect(
      isAnchorlessParagraph(
        "Europe knows how to celebrate and the whole continent turns out for it every single year without fail and it is wonderful to watch."
      )
    ).toBe(true);
  });

  it("accepts a paragraph with a number", () => {
    expect(
      isAnchorlessParagraph(
        "The application costs 2,000 baht and the office opens every weekday morning for applicants who arrive early enough to queue."
      )
    ).toBe(false);
  });

  it("accepts a paragraph that names something", () => {
    expect(
      isAnchorlessParagraph(
        "The Immigration Bureau publishes the requirements and the Thai embassy in Riyadh confirms them before any application is accepted."
      )
    ).toBe(false);
  });

  it("stays silent on scripts without letter case", () => {
    expect(
      isAnchorlessParagraph(
        "هذا هو الدرس الأساسي للسياحة المتحفية في أوروبا: المؤسسات الأكثر شهرة تحتوي على روائع لا تُحصى، ومعرفة أين تنظر ومتى تصنع كل الفرق."
      )
    ).toBe(false);
  });

  it("ignores headings and short lines", () => {
    expect(isAnchorlessParagraph("## Quick summary")).toBe(false);
    expect(isAnchorlessParagraph("Apply early.")).toBe(false);
  });
});
