import { checkContent, countWords } from "../index";
import { RULES } from "../rules.mjs";

const clean = `## What you need

Saudi passport holders can enter Japan visa-free for stays of up to 90 days. The
immigration officer stamps the stay at the airport, and no application is filed in
advance.

## Documents to carry

- Passport valid for the length of the stay
- Return or onward ticket
- Proof of accommodation for the first night

## Sources

- Ministry of Foreign Affairs of Japan, visa exemption list, checked 2026-12-16.
`;

const leaked = `## Metadata (proposed, for packaging)

- **Slug:** japan-visa
- **Meta title (60 chars):** Japan visa for Saudis
- **Primary keyword:** japan visa
- **Secondary keywords:** japan visa requirements

## Quick answer

You qualify if your income is stable. [To verify: current threshold.]

## Sources

- MOFA page [checked: To verify date]
`;

describe("checkContent", () => {
  it("passes a clean article", () => {
    const result = checkContent({
      locale: "en",
      title: "Japan visa",
      content: clean,
    });
    expect(result.ok).toBe(true);
    expect(result.violations.filter(v => v.severity === "block")).toEqual([]);
  });

  it("blocks drafting metadata in the body", () => {
    const result = checkContent({
      locale: "en",
      title: "Japan visa",
      content: leaked,
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map(v => v.id)).toContain("draft-metadata");
  });

  it("blocks verification notes in every language they have appeared in", () => {
    const cases = [
      "[To verify: fee]",
      "[A confirmar: taxa atual]",
      "[Zu prüfen: Fristen]",
      "[À vérifier : délais]",
      "[Da verificare: tempi]",
      "[проверено: дата подтверждения]",
      "[تحتاج التحقق: الرسوم]",
      "[checked: To verify date]",
      "[vérifié : 2026-12-29]",
    ];
    for (const note of cases) {
      const result = checkContent({
        locale: "en",
        title: "Visa",
        content: `## Fees\n\nThe fee is set by the consulate. ${note}\n`,
      });
      expect(result.ok).toBe(false);
      expect(result.violations.map(v => v.id)).toContain("verify-note");
    }
  });

  it("blocks a description that repeats the title as a heading", () => {
    const result = checkContent({
      locale: "en",
      title: "Italy Elective Residence Visa",
      description: "# Italy Elective Residence Visa",
      content: clean,
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map(v => v.id)).toContain(
      "description-is-heading"
    );
  });

  it("blocks English left inside a non-English locale", () => {
    const result = checkContent({
      locale: "ar",
      title: "تأشيرة اليابان",
      content:
        "## ملخص\n\nهذا ملخص. GTV travel and visa specialist covering Italian residency programs.\n",
    });
    expect(result.ok).toBe(false);
    expect(result.violations.map(v => v.id)).toContain("english-in-locale");
  });

  it("does not flag ordinary Latin terms in Arabic copy", () => {
    const result = checkContent({
      locale: "ar",
      title: "تأشيرة اليابان",
      content:
        "## المصادر\n\nوزارة الخارجية اليابانية (MOFA). راجع ETIAS و EES.\n",
    });
    expect(result.violations.map(v => v.id)).not.toContain("english-in-locale");
  });

  it("does not flag a proper name inside Russian copy", () => {
    const result = checkContent({
      locale: "ru",
      title: "Национальные парки США",
      content:
        "## Обзор\n\nЗдесь стоит увидеть Grand Canyon of the Yellowstone и Art Institute of Chicago, а также Old Man of Storr.\n",
    });
    expect(result.violations.map(v => v.id)).not.toContain("english-in-locale");
  });

  it("does not flag an all-capitalised programme name inside Russian copy", () => {
    const result = checkContent({
      locale: "ru",
      title: "Поездки в США",
      content:
        "## Обзор\n\nПеред поездкой нужна Electronic System for Travel Authorization.\n",
    });
    expect(result.violations.map(v => v.id)).not.toContain("english-in-locale");
  });

  it("still blocks an English byline inside Russian copy", () => {
    const result = checkContent({
      locale: "ru",
      title: "Виза в Италию",
      content:
        "## Обзор\n\nGTV visa-requirements specialist for Asia, covering Italian residency.\n",
    });
    expect(result.violations.map(v => v.id)).toContain("english-in-locale");
  });

  it("still blocks an English bio sentence inside Russian copy", () => {
    const result = checkContent({
      locale: "ru",
      title: "Виза в Италию",
      content:
        "## Обзор\n\nShe has worked in visa policy for more than ten years and answers reader questions every week.\n",
    });
    expect(result.violations.map(v => v.id)).toContain("english-in-locale");
  });

  it("still blocks an English headline inside Russian copy", () => {
    const result = checkContent({
      locale: "ru",
      title: "Виза в США",
      content:
        "## Обзор\n\nVenezuela Online Visa Processing and Dependent Sponsorship Eligibility Expanded from next month.\n",
    });
    expect(result.violations.map(v => v.id)).toContain("english-in-locale");
  });

  it("still blocks a heading fragment that spans a line break", () => {
    const result = checkContent({
      locale: "ru",
      title: "Порог зарплаты",
      content:
        "## Обзор\n\nSalary Threshold Structure\nFrom the Home Office guidance.\n",
    });
    expect(result.violations.map(v => v.id)).toContain("english-in-locale");
  });

  it("sees a sources section written in the article's own language", () => {
    const body = `## Requisitos\n\n${"El consulado revisa el expediente y los ingresos declarados. ".repeat(50)}\n\n## Fuentes\n\n- Ministerio de Asuntos Exteriores de Italia, portal de visados.\n`;
    const es = checkContent({
      locale: "es",
      title: "Visado de residencia electiva en Italia",
      content: body,
    });
    expect(es.violations.map(v => v.id)).not.toContain("sources-missing");

    const ru = checkContent({
      locale: "ru",
      title: "Виза элективной резиденции в Италии",
      content: `## Требования\n\n${"Консульство проверяет документы и заявленный доход. ".repeat(50)}\n\n## Источники\n\n- МИД Италии, визовый портал.\n`,
    });
    expect(ru.violations.map(v => v.id)).not.toContain("sources-missing");
  });

  it("counts a tell as a density, not a single hit", () => {
    const body = `## Notes\n\n${"It is genuinely good. ".repeat(40)}`;
    const result = checkContent({
      locale: "en",
      title: "Notes",
      content: body,
    });
    const intensifier = result.violations.find(v => v.id === "intensifier");
    expect(intensifier?.count).toBe(40);
    expect(intensifier?.rate).toBeGreaterThan(0.2);
  });

  it("leaves a single intensifier alone", () => {
    const result = checkContent({
      locale: "en",
      title: "Notes",
      content: `${clean}\n\nThe ramen was genuinely good.\n`,
    });
    expect(result.violations.map(v => v.id)).not.toContain("intensifier");
  });

  it("flags a title dated before the current year", () => {
    const result = checkContent({
      locale: "en",
      title: "UAE Desert Adventures Guide 2025",
      content: clean,
    });
    expect(result.violations.map(v => v.id)).toContain("stale-year");
  });

  it("flags a visa article with no sources", () => {
    const result = checkContent({
      locale: "en",
      title: "Japan visa for Saudis",
      content: `## Rules\n\n${"A sentence about the visa. ".repeat(100)}`,
    });
    expect(result.violations.map(v => v.id)).toContain("sources-missing");
  });

  it("keeps the catalogue free of duplicate ids", () => {
    const ids = RULES.map(rule => rule.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("counts words without markdown noise", () => {
    expect(
      countWords("## Title\n\n- one\n- two [link](https://example.com)")
    ).toBe(4);
  });
});
