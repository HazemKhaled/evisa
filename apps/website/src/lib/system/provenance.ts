/**
 * Where a visa status came from.
 *
 * Reads three inputs and nothing else: visa_eligibility.source_kind
 * ('authority' | 'aggregate' | 'proposal'), visa_eligibility.source_urls (a
 * list) and, per kind, the date we are allowed to print — last_verified_at for
 * an authority row, last_updated_at for an aggregate one.
 *
 * A 'proposal' row is a value the consensus ingest proposed and no editor has
 * confirmed against a government page. It carries no source and no date, so it
 * resolves as unverified by falling through: a proposal is a routing signal,
 * never a source, and it must never render as verified.
 *
 * Two rules are load-bearing and both are tested:
 *  1. No date, no claim. A row with a source_url but no verification date is
 *     unverified, not verified.
 *  2. An aggregate row can never render a verification date. It has no
 *     verification; it has an update, and the sentence says so.
 *
 * A badge that claims more than the row knows is worse than no badge at all.
 */
export type ProvenanceKind = "verified" | "multiple" | "unverified";
export type SourceKind = "authority" | "aggregate" | "proposal";
/** What the date in the sentence means. Never mixed. */
export type DateLabel = "verified" | "updated" | null;

/** The columns arrive in more than one shape; the resolver normalises them. */
export type UrlInput = string | string[] | null | undefined;
/** Drizzle's `{ mode: "timestamp" }` gives a Date or epoch seconds, not ISO. */
export type DateInput = string | number | Date | null | undefined;

export interface ProvenanceInput {
  sourceKind?: SourceKind | null;
  /** text[] in Postgres, a JSON text column in D1, or one bare URL. */
  sourceUrls?: UrlInput;
  /** Authority rows only. Ignored for aggregate rows, by rule. */
  lastVerifiedAt?: DateInput;
  /** Aggregate rows only: when we last collected the row. */
  lastUpdatedAt?: DateInput;
}

/** One URL, a JSON array, a comma-separated list or a real array. */
export function normaliseUrls(input: UrlInput): string[] {
  if (!input) return [];
  if (Array.isArray(input)) return input.filter(Boolean);
  const raw = input.trim();
  if (!raw) return [];
  if (raw.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter(
            (u): u is string => typeof u === "string" && u.length > 0
          )
        : [];
    } catch {
      return [];
    }
  }
  return raw
    .split(",")
    .map(u => u.trim())
    .filter(Boolean);
}

/** A Date, an ISO string, or epoch seconds as SQLite stores them. */
export function toDate(input: DateInput): Date | null {
  if (!input) return null;
  if (input instanceof Date)
    return Number.isNaN(input.getTime()) ? null : input;
  if (typeof input === "number") {
    // Drizzle's timestamp mode stores seconds; anything smaller than 1e12 is
    // seconds, not milliseconds.
    const ms = input < 1e12 ? input * 1000 : input;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

export interface Provenance {
  kind: ProvenanceKind;
  /** How many sources the row holds. The sentence and the badge word use it. */
  count: number;
  /** The domains, never invented authority names. One per source. */
  authorities: string[];
  /** Already formatted for the locale, or null when there is no date to show. */
  date: string | null;
  dateLabel: DateLabel;
  urls: string[];
}

/**
 * Latin digits in every locale: the date sits next to ISO codes and counts.
 *
 * Month names come from `Intl` rather than a hardcoded pair of month tables,
 * which used to hand every locale other than Arabic and English an English
 * month name ("21 Dec 2026" on a German page).
 */
function dateFormatter(locale: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(`${locale}-u-nu-latn`, {
    ...options,
    timeZone: "UTC",
  });
}

export function formatVerifiedDate(
  iso: DateInput,
  locale: string
): string | null {
  const d = toDate(iso);
  if (!d) return null;
  return dateFormatter(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

/**
 * A snapshot is a period, not an instant: an aggregate row's date reads
 * "Mar 2026", not "14 Mar 2026". Saying the day would claim a precision the
 * dataset does not have.
 */
export function formatMonthYear(iso: DateInput, locale: string): string | null {
  const d = toDate(iso);
  if (!d) return null;
  return dateFormatter(locale, { month: "short", year: "numeric" }).format(d);
}

export function domainOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function resolveProvenance(
  input: ProvenanceInput,
  locale: string
): Provenance {
  const urls = normaliseUrls(input.sourceUrls);
  const authorities = urls.map(domainOf).filter((d): d is string => Boolean(d));

  // Rule 2: an aggregate row has no verification date, so it is never read.
  if (input.sourceKind === "aggregate") {
    const date = formatMonthYear(input.lastUpdatedAt, locale);
    return {
      kind: "multiple",
      count: urls.length,
      authorities,
      date,
      dateLabel: date ? "updated" : null,
      urls,
    };
  }

  // Rule 1: authority needs a date. A URL alone is not a verification.
  if (input.sourceKind === "authority") {
    const date = formatVerifiedDate(input.lastVerifiedAt, locale);
    if (date) {
      return {
        kind: "verified",
        count: urls.length,
        authorities,
        date,
        dateLabel: "verified",
        urls,
      };
    }
  }

  // No kind, or a kind that cannot back its claim: unverified, and no date.
  return {
    kind: "unverified",
    count: 0,
    authorities: [],
    date: null,
    dateLabel: null,
    urls,
  };
}
