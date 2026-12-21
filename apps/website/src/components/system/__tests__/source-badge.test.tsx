import { renderToStaticMarkup } from "react-dom/server";

import {
  domainOf,
  formatMonthYear,
  formatVerifiedDate,
  normaliseUrls,
  resolveProvenance,
  toDate,
} from "@/lib/system/provenance";

import { describeProvenance, SourceBadge } from "../source-badge";

/**
 * The rules that matter, and why this file exists:
 *
 *  1. No date, no claim. An authority row with a source_url but no
 *     last_verified_at is unverified, not verified.
 *  2. An aggregate row can never print a verification date. It has an update,
 *     not a verification, and the sentence says "dated".
 *  3. Unverified renders nothing at all: no icon, no dot, no dash.
 *  4. The words are gone from the row but not from the accessible name, so a
 *     screen reader still hears the provenance.
 */
const DATE_SHAPE =
  /\d{1,2}\s(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)\s\d{4}/;

const authority = resolveProvenance(
  {
    sourceKind: "authority",
    sourceUrls: ["https://www.auswaertiges-amt.de/x"],
    lastVerifiedAt: "2026-12-14",
  },
  "en"
);
const aggregateOne = resolveProvenance(
  {
    sourceKind: "aggregate",
    sourceUrls: ["https://passportindex.org/x"],
    lastUpdatedAt: "2026-03-01",
  },
  "en"
);
const aggregateMany = resolveProvenance(
  {
    sourceKind: "aggregate",
    sourceUrls: ["https://www.mfa.gov.tr/x", "https://www.iata.org/y"],
    lastVerifiedAt: "2026-12-14",
    lastUpdatedAt: "2026-03-01",
  },
  "en"
);
const unverified = resolveProvenance(
  {
    sourceKind: "authority",
    sourceUrls: ["https://example.gov/x"],
    lastVerifiedAt: null,
  },
  "en"
);

describe("resolveProvenance", () => {
  it("is unverified when an authority row has a URL but no verification date", () => {
    expect(unverified.kind).toBe("unverified");
    expect(unverified.date).toBeNull();
    expect(unverified.dateLabel).toBeNull();
  });

  it("is unverified when there is no kind, whatever the URL", () => {
    expect(
      resolveProvenance({ sourceUrls: ["https://a.gov"] }, "en").kind
    ).toBe("unverified");
  });

  it("verifies an authority row that holds a date, and names the domain", () => {
    expect(authority.kind).toBe("verified");
    expect(authority.authorities).toEqual(["auswaertiges-amt.de"]);
    expect(authority.date).toBe("14 Dec 2026");
  });

  it("never reads last_verified_at on an aggregate row", () => {
    expect(aggregateMany.date).toBe("Mar 2026");
    expect(aggregateMany.dateLabel).toBe("updated");
    expect(aggregateMany.date).not.toBe("14 Dec 2026");
  });

  it("counts the sources an aggregate row holds", () => {
    expect(aggregateOne.count).toBe(1);
    expect(aggregateMany.count).toBe(2);
  });

  it("keeps an aggregate row undated when it holds no update date", () => {
    const p = resolveProvenance(
      { sourceKind: "aggregate", sourceUrls: ["https://a.gov"] },
      "en"
    );
    expect(p.kind).toBe("multiple");
    expect(p.date).toBeNull();
  });

  it("accepts the column in every shape it arrives in", () => {
    expect(normaliseUrls(["https://a.gov", "https://b.org"])).toHaveLength(2);
    expect(normaliseUrls('["https://a.gov","https://b.org"]')).toHaveLength(2);
    expect(normaliseUrls("https://a.gov, https://b.org")).toHaveLength(2);
    expect(normaliseUrls(null)).toEqual([]);
    expect(normaliseUrls("[not json")).toEqual([]);
  });

  it("reads the timestamp column whether it holds seconds, milliseconds, ISO or a Date", () => {
    const want = "2026-03-01T00:00:00.000Z";
    expect(toDate(1772323200)?.toISOString()).toBe(want);
    expect(toDate(1772323200000)?.toISOString()).toBe(want);
    expect(toDate("2026-03-01")?.toISOString()).toBe(want);
    expect(toDate(new Date(want))?.toISOString()).toBe(want);
    expect(toDate("nope")).toBeNull();
  });

  it("formats dates in both locales, month and year for aggregates", () => {
    expect(formatVerifiedDate("2026-12-14", "en")).toBe("14 Dec 2026");
    expect(formatVerifiedDate("2026-12-14", "ar")).toBe("14 ديسمبر 2026");
    expect(formatMonthYear("2026-03-01", "en")).toBe("Mar 2026");
    expect(formatMonthYear("2026-03-01", "ar")).toBe("مارس 2026");
    expect(formatVerifiedDate("not a date", "en")).toBeNull();
  });

  it("returns null for a URL that is not a URL", () => {
    expect(domainOf("not-a-url")).toBeNull();
  });
});

describe("describeProvenance", () => {
  it("says we verified it against government sources, with the date", () => {
    expect(describeProvenance(authority, false)).toBe(
      "Verified by us against government sources on 14 Dec 2026"
    );
  });

  it("says information from multiple sources, dated", () => {
    expect(describeProvenance(aggregateMany, false)).toBe(
      "Information from multiple sources, dated Mar 2026"
    );
  });

  it("names the single source instead of saying multiple", () => {
    expect(describeProvenance(aggregateOne, false)).toBe(
      "Information from passportindex.org, dated Mar 2026"
    );
    expect(describeProvenance(aggregateOne, false)).not.toMatch(/multiple/i);
  });

  it("has no sentence at all for an unverified row", () => {
    expect(describeProvenance(unverified, false)).toBe("");
    expect(describeProvenance(unverified, true)).toBe("");
  });

  it("speaks Arabic", () => {
    const ar = resolveProvenance(
      {
        sourceKind: "authority",
        sourceUrls: ["https://www.auswaertiges-amt.de/x"],
        lastVerifiedAt: "2026-12-14",
      },
      "ar"
    );
    expect(describeProvenance(ar, true)).toBe(
      "تم التحقق من طرفنا مع الجهات الحكومية بتاريخ 14 ديسمبر 2026"
    );
    const arMany = resolveProvenance(
      {
        sourceKind: "aggregate",
        sourceUrls: ["https://a.gov", "https://b.org"],
        lastUpdatedAt: "2026-03-01",
      },
      "ar"
    );
    expect(describeProvenance(arMany, true)).toBe(
      "معلومة من مصادر متعددة بتاريخ مارس 2026"
    );
  });
});

describe("SourceBadge", () => {
  it("renders nothing at all when unverified", () => {
    expect(renderToStaticMarkup(<SourceBadge provenance={unverified} />)).toBe(
      ""
    );
  });

  it("renders an icon button with no visible word", () => {
    const html = renderToStaticMarkup(<SourceBadge provenance={authority} />);
    expect(html).toContain("<button");
    expect(html).toContain("<svg");
    // the sentence exists only in the accessible name until it is opened
    expect(html).toContain(
      'aria-label="Verified by us against government sources on 14 Dec 2026"'
    );
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain(">Verified<");
  });

  it("carries the same sentence as its accessible name in Arabic", () => {
    const ar = resolveProvenance(
      {
        sourceKind: "authority",
        sourceUrls: ["https://www.auswaertiges-amt.de/x"],
        lastVerifiedAt: "2026-12-14",
      },
      "ar"
    );
    const html = renderToStaticMarkup(
      <SourceBadge provenance={ar} locale="ar" />
    );
    expect(html).toContain(
      "تم التحقق من طرفنا مع الجهات الحكومية بتاريخ 14 ديسمبر 2026"
    );
  });

  it("never puts a verification date on an aggregate row", () => {
    const html = renderToStaticMarkup(
      <SourceBadge provenance={aggregateMany} />
    );
    expect(html).toContain("Mar 2026");
    expect(html).not.toMatch(DATE_SHAPE);
  });

  it("keeps the sentence out of the visible text in a row, and in the accessible name", () => {
    const html = renderToStaticMarkup(<SourceBadge provenance={authority} />);
    expect(html).toContain(
      'aria-label="Verified by us against government sources on 14 Dec 2026"'
    );
    expect(html).toContain("<button");
    // once, in the attribute: the row is scanned, not read
    expect(
      (html.match(/Verified by us against government sources/g) ?? []).length
    ).toBe(1);
  });

  it("shows the sentence with no interaction when it is a claim", () => {
    const html = renderToStaticMarkup(
      <SourceBadge provenance={authority} alwaysOpen />
    );
    expect(html).not.toContain("<button");
    expect(html).not.toContain("<details");
    expect(html).toContain(
      "Verified by us against government sources on 14 Dec 2026"
    );
    expect(html).toContain('href="https://www.auswaertiges-amt.de/x"');
  });

  it("shows nothing at all for an unverified claim", () => {
    expect(
      renderToStaticMarkup(<SourceBadge provenance={unverified} alwaysOpen />)
    ).toBe("");
  });

  it("uses the light tone on a photograph, and the paper tone by default", () => {
    const photo = renderToStaticMarkup(
      <SourceBadge provenance={authority} alwaysOpen tone="photo" />
    );
    const paper = renderToStaticMarkup(
      <SourceBadge provenance={authority} alwaysOpen />
    );
    expect(photo).toContain("text-emerald-200");
    expect(photo).toContain("text-white/85");
    expect(paper).toContain("text-ok");
    expect(paper).not.toContain("text-emerald-200");
  });

  it("is a real button, so it can be reached by keyboard", () => {
    expect(
      renderToStaticMarkup(<SourceBadge provenance={authority} />)
    ).toMatch(/<button[^>]*type="button"/);
  });
});
