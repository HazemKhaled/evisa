/**
 * Continent and region labels.
 *
 * `countries.continent` and `countries.region` are English-only columns: the
 * database has no i18n table for them, so the catalog filter, the region
 * grouping and the destination hero would otherwise print "Western Asia" on an
 * Arabic page. The closed set of values is listed here, each one maps to a
 * `common.regions.<key>` entry, and the locale-parity test fails when a value
 * in this list has no label in one of the shipped locales.
 */

export const CONTINENT_VALUES = [
  "Africa",
  "Asia",
  "Europe",
  "North America",
  "South America",
  "Oceania",
] as const;

export const REGION_VALUES = [
  "Australia and New Zealand",
  "Caribbean",
  "Central America",
  "Central Asia",
  "Eastern Africa",
  "Eastern Asia",
  "Eastern Europe",
  "Melanesia",
  "Micronesia",
  "Middle Africa",
  "Northern Africa",
  "Northern America",
  "Northern Europe",
  "Polynesia",
  "South America",
  "South-Eastern Asia",
  "Southern Africa",
  "Southern Asia",
  "Southern Europe",
  "Western Africa",
  "Western Asia",
  "Western Europe",
] as const;

/** Every value the database can return in `continent` or `region`. */
export const GEOGRAPHIC_REGION_VALUES: readonly string[] = Array.from(
  new Set<string>([...CONTINENT_VALUES, ...REGION_VALUES])
);

/**
 * Turns a stored value into its locale key: "South-Eastern Asia" becomes
 * "south-eastern-asia", which is the shape of the `regions` object.
 */
export function regionLabelKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export type Translate = (
  key: string,
  options?: Record<string, unknown>
) => string;

/**
 * Resolves a stored continent/region to its localized label. Unknown values
 * (a new region added to the database) render as stored rather than blank, and
 * the parity test is what keeps that from becoming the normal path.
 */
export function localizeRegion(
  t: Translate,
  value: string | null | undefined
): string | null {
  if (!value) return null;
  return t(`regions.${regionLabelKey(value)}`, { defaultValue: value });
}

/** Builds the raw-value to label map the client catalog filters with. */
export function buildRegionLabels(
  t: Translate,
  values: Iterable<string | null | undefined> = GEOGRAPHIC_REGION_VALUES
): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const value of values) {
    if (!value) continue;
    labels[value] = localizeRegion(t, value) ?? value;
  }
  return labels;
}
