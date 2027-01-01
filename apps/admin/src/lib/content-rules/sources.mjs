/**
 * Turns visa_eligibility rows into Sources entries for a blog article.
 *
 * The rules this module encodes are the ones the editorial rules state in prose:
 *
 *   1. Only rows with source_kind = 'authority' may seed an entry. Aggregate rows are
 *      never a citation.
 *   2. An entry carries the row's own last_verified_at, not the date the generator ran.
 *   3. A row whose status and stay contradict each other, or whose page could not be
 *      read, does not become a silent citation: the contradiction goes to the review
 *      list and the unreadable page is labelled as coming from our records.
 *
 * The module is pure: it takes rows and returns text. Fetching rows and fetching pages
 * live in scripts/sources-from-db.mjs.
 */

export const STATUS_LABELS = {
  visa_free: "visa free",
  visa_on_arrival: "visa on arrival",
  e_visa: "eVisa required",
  eta: "electronic travel authorisation (ETA) required",
  visa_required: "visa required",
  required: "visa required",
};

const REQUIRING = new Set(["required", "visa_required"]);

/** A row marked visa required that still carries a stay is the import defect we look for. */
export function isContradictory(row) {
  return (
    REQUIRING.has(String(row.eligibility_status)) && row.max_stay_days != null
  );
}

export function isAuthority(row) {
  return String(row.source_kind ?? "") === "authority";
}

export function labelOf(row) {
  const base =
    STATUS_LABELS[String(row.eligibility_status)] ??
    String(row.eligibility_status ?? "status unknown");
  const days = row.max_stay_days;
  if (days == null) return base;
  if (REQUIRING.has(String(row.eligibility_status)))
    return `${base} (visa permits ${days} days)`;
  return `${base}, up to ${days} days`;
}

function isoDate(value) {
  if (!value) return null;
  const text = String(value);
  const match = text.match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : null;
}

/**
 * @param {object[]} rows visa_eligibility rows for one passport/destination pair
 * @param {object} options
 * @param {string} options.destinationName human readable destination, e.g. "Thailand"
 * @param {string} options.today ISO date of the run, used only for the unreadable-page note
 * @param {Record<string, {readable: boolean, checkedToday: boolean}>} [options.pages]
 *        what the run learned about each source_url
 */
export function buildEntries(rows, { destinationName, today, pages = {} }) {
  const entries = [];
  const review = [];
  const seen = new Set();

  for (const row of rows) {
    if (!isAuthority(row)) continue;
    const url = row.source_url;
    if (!url || !/^https?:\/\//i.test(url)) continue;
    if (isContradictory(row)) {
      review.push({
        reason: "status and stay contradict each other",
        passport: row.passport_code,
        url,
      });
      continue;
    }
    const verified = isoDate(row.last_verified_at);
    if (!verified) {
      review.push({
        reason: "row carries no verified date",
        passport: row.passport_code,
        url,
      });
      continue;
    }
    const key = `${url}|${labelOf(row)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const page = pages[url];
    let note = `verified ${verified} (from our records)`;
    if (page?.readable) {
      note = page.checkedToday
        ? `checked ${today}`
        : `verified ${verified}, page read ${today}`;
    } else if (page && !page.readable) {
      note = `verified ${verified} from our records; the page did not answer an automated read on ${today}`;
    }

    entries.push({
      text: `- **${destinationName} - ${labelOf(row)}:** ${url} (${note})`,
      url,
      destination: destinationName,
      label: labelOf(row),
      note,
      verified,
    });
  }

  return { entries, review };
}

export function formatSourcesSection({ entries, review }) {
  const lines = [
    `## Sources & Further Reading`,
    ``,
    `Entries below come from GetTravelVisa's own visa database, which cites an official page for each row. Each entry carries the date that row was last verified.`,
  ];
  if (!entries.length) {
    lines.push(
      ``,
      `No authority row covers this pair yet, so there is nothing to cite from the database. Add the official page by hand and say when it was checked.`
    );
  } else {
    lines.push(``, ...entries.map(entry => entry.text));
  }
  if (review.length) {
    lines.push(
      ``,
      `**Held back, not cited (${review.length}):** ${review.map(item => `${item.passport ?? "row"} - ${item.reason}`).join("; ")}. These rows are in the review list rather than on the page, because a row that contradicts its own source is worse than no entry.`
    );
  }
  lines.push(
    ``,
    `Anything the database does not carry - fees, processing times, document lists - needs the authority's own page and its own checked date, added by hand.`
  );
  return lines.join("\n");
}
