import { renderToStaticMarkup } from "react-dom/server";

import {
  domainOf,
  formatMonthYear,
  formatVerifiedDate,
  normaliseUrls,
  resolveProvenance,
  toDate,
} from "@/lib/system/provenance";

import { describeProvenance, SourceBadge, type ProvenanceLabels } from "../source-badge";

const enLabels: ProvenanceLabels = {
  verified: "Verified by us against government sources",
  verifiedWithDate: "Verified by us against government sources on {{date}}",
  compiled:
    "Compiled from aggregated datasets, not checked against a government source",
  compiledWithDate:
    "Compiled from aggregated datasets, not checked against a government source, updated {{date}}",
};
const arLabels: ProvenanceLabels = {
  verified: "تم التحقق من طرفنا مع الجهات الحكومية",
  verifiedWithDate:
    "تم التحقق من طرفنا مع الجهات الحكومية بتاريخ {{date}}",
  compiled: "معلومة من بيانات مجمّعة، لم نتحقق منها من جهة حكومية",
  compiledWithDate:
    "معلومة من بيانات مجمّعة، لم نتحقق منها من جهة حكومية، آخر تحديث {{date}}",
};

/**
 * The rules that matter, and why this file exists:
 *
 *  1. No date, no claim. An authority row with a source_url but no
 *     last_verified_at is unverified, not verified.
 *  2. An aggregate row can never print a verification date. It has an update,
 *     not a verification, and the sentence says "updated".
 *  3. Unverified renders nothing at all: no icon, no dot, no dash.
 *  4. The words are gone from the row but not from the accessible name, so a
 *     screen reader still hears the provenance.
 */
const DATE_SHAPE =
  /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)/;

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
    expect(authority.date).toBe("Dec 14, 2026");
  });

  it("never reads last_verified_at on an aggregate row", () => {
    expect(aggregateMany.date).toBe("Mar 2026");
    expect(aggregateMany.dateLabel).toBe("updated");
    expect(aggregateMany.date).not.toBe("Dec 14, 2026");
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
    expect(formatVerifiedDate("2026-12-14", "en")).toBe("Dec 14, 2026");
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
    expect(describeProvenance(authority, enLabels)).toBe(
      "Verified by us against government sources on Dec 14, 2026"
    );
  });

  it("says the same thing whether the row rests on one dataset or two", () => {
    const many = describeProvenance(aggregateMany, enLabels);
    expect(many).toBe(
      "Compiled from aggregated datasets, not checked against a government source, updated Mar 2026"
    );
    // one dataset and two are the same state: neither is verified
    expect(describeProvenance(aggregateOne, enLabels)).toBe(many);
    expect(many).not.toMatch(/multiple|verified/i);
  });

  it("drops the update clause when the row holds no update date", () => {
    const undated = resolveProvenance(
      { sourceKind: "aggregate", sourceUrls: ["https://a.gov"] },
      "en"
    );
    expect(describeProvenance(undated, enLabels)).toBe(
      "Compiled from aggregated datasets, not checked against a government source"
    );
  });

  it("has no sentence at all for an unverified row", () => {
    expect(describeProvenance(unverified, enLabels)).toBe("");
    expect(describeProvenance(unverified, arLabels)).toBe("");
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
    expect(describeProvenance(ar, arLabels)).toBe(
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
    expect(describeProvenance(arMany, arLabels)).toBe(
      "معلومة من بيانات مجمّعة، لم نتحقق منها من جهة حكومية، آخر تحديث مارس 2026"
    );
  });
});

describe("SourceBadge", () => {
  it("renders nothing at all when unverified", () => {
    expect(renderToStaticMarkup(<SourceBadge provenance={unverified} labels={enLabels} />)).toBe(
      ""
    );
  });

  it("carries the sentence as the accessible name of the trigger", () => {
    const html = renderToStaticMarkup(<SourceBadge provenance={authority} labels={enLabels} />);
    expect(html).toMatch(/<button[^>]*type="button"/);
    expect(html).toContain(
      'aria-label="Verified by us against government sources on Dec 14, 2026"'
    );
  });

  it("keeps the sentence hidden until the trigger is hovered or focused", () => {
    const html = renderToStaticMarkup(<SourceBadge provenance={authority} labels={enLabels} />);
    // in the DOM, so the link is real, but invisible until revealed
    expect(html).toContain('role="tooltip"');
    expect(html).toContain("invisible");
    expect(html).toContain("opacity-0");
    expect(html).toContain("pointer-events-none");
    // revealed by hover for a pointer and by focus for a keyboard or a tap
    expect(html).toContain("group-hover/source:visible");
    expect(html).toContain("group-focus-within/source:visible");
  });

  it("puts the source link inside the revealed panel", () => {
    const html = renderToStaticMarkup(<SourceBadge provenance={authority} labels={enLabels} />);
    expect(html).toContain('href="https://www.auswaertiges-amt.de/x"');
  });

  it("is not a details element, and has no always-open mode", () => {
    const html = renderToStaticMarkup(<SourceBadge provenance={authority} labels={enLabels} />);
    expect(html).not.toContain("<details");
    // the sentence appears once, in the accessible name, not as visible text
    expect(
      (html.match(/Verified by us against government sources/g) ?? []).length
    ).toBe(2); // aria-label + the hidden panel
  });

  it("scrims the panel on a photograph and grounds it on paper", () => {
    const photo = renderToStaticMarkup(
      <SourceBadge provenance={authority} labels={enLabels} tone="photo" />
    );
    const paper = renderToStaticMarkup(<SourceBadge provenance={authority} labels={enLabels} />);
    expect(photo).toContain("bg-black/60");
    expect(photo).toContain("text-emerald-200");
    expect(paper).toContain("bg-ground");
    expect(paper).toContain("text-ok");
    expect(paper).not.toContain("bg-black/60");
  });

  it("never puts a verification date on an aggregate row", () => {
    const html = renderToStaticMarkup(
      <SourceBadge provenance={aggregateMany} labels={enLabels} />
    );
    expect(html).toContain("Mar 2026");
    // The aggregate row names its update month, never a day of verification.
    expect(html).not.toMatch(/\d{1,2}[^0-9]{0,8}(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/);
    expect(html).toContain("updated Mar 2026");
  });

  it("carries the Arabic sentence as the accessible name", () => {
    const ar = resolveProvenance(
      {
        sourceKind: "authority",
        sourceUrls: ["https://www.auswaertiges-amt.de/x"],
        lastVerifiedAt: "2026-12-14",
      },
      "ar"
    );
    const html = renderToStaticMarkup(
      <SourceBadge provenance={ar} labels={arLabels} />
    );
    expect(html).toContain(
      "تم التحقق من طرفنا مع الجهات الحكومية بتاريخ 14 ديسمبر 2026"
    );
  });
});
