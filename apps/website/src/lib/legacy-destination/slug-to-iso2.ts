/**
 * Legacy destination URL slugs → ISO 3166-1 alpha-2.
 * Used by middleware 308s and markdown href normalization.
 */
export const SLUG_TO_ISO2: Readonly<Record<string, string>> = {
  japan: "JP",
  "south-korea": "KR",
  "saudi-arabia": "SA",
  "united-arab-emirates": "AE",
  uae: "AE",
  "united-states": "US",
  "united-kingdom": "GB",
  egypt: "EG",
  pakistan: "PK",
} as const;

/** Human labels for raw-path anchor text rewrites. */
export const SLUG_TO_LABEL: Readonly<Record<string, string>> = {
  japan: "Japan",
  "south-korea": "South Korea",
  "saudi-arabia": "Saudi Arabia",
  "united-arab-emirates": "United Arab Emirates",
  uae: "UAE",
  "united-states": "United States",
  "united-kingdom": "United Kingdom",
  egypt: "Egypt",
  pakistan: "Pakistan",
  "schengen-area": "Schengen Area",
} as const;

export const SCHENGEN_BLOG_SLUG = "schengen-visa-requirements";

/** Non-country destination tokens that map to a blog article. */
export const SPECIAL_DESTINATION_TO_BLOG: Readonly<Record<string, string>> = {
  "schengen-area": SCHENGEN_BLOG_SLUG,
  eu: SCHENGEN_BLOG_SLUG,
  EU: SCHENGEN_BLOG_SLUG,
} as const;
