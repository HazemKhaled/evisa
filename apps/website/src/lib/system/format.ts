/**
 * Numbers and stays, one way, everywhere.
 *
 * Latin digits in every locale, Arabic included: the same figure sits next to
 * an ISO code, a passport rank and a URL slug, and Arabic-Indic digits break
 * column scanning and copy-paste. `ar-SA-u-nu-latn` gives Arabic formatting
 * (separators, RTL embedding) with Latin numerals.
 */
export function formatCount(value: number, locale: string): string {
  const tag = locale === "ar" ? "ar-SA-u-nu-latn" : locale;
  try {
    return new Intl.NumberFormat(tag).format(value);
  } catch {
    return new Intl.NumberFormat("en").format(value);
  }
}

/** "90 days", "6 months", "—" when we have no figure. Never "0 days". */
export function formatStay(days: number | undefined, locale: string): string {
  if (days === undefined || days === null || days <= 0) return "—";
  if (days >= 365) {
    const years = Math.round(days / 365);
    return locale === "ar"
      ? `${years} سنة`
      : `${years} ${years === 1 ? "year" : "years"}`;
  }
  if (days >= 60 && days % 30 === 0) {
    const months = days / 30;
    return locale === "ar" ? `${months} أشهر` : `${months} months`;
  }
  return locale === "ar" ? `${days} يوم` : `${days} days`;
}

/** Rank as the source publishes it: "#119 of 190". */
export function formatRank(
  rank: number,
  total: number,
  locale: string
): string {
  return locale === "ar"
    ? `#${formatCount(rank, locale)} من ${formatCount(total, locale)}`
    : `#${formatCount(rank, locale)} of ${formatCount(total, locale)}`;
}
