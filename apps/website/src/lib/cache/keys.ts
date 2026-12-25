/**
 * Every `unstable_cache` key and tag the public site builds, in one place.
 *
 * Two things live here because nothing else should be inventing them:
 *
 * 1. **Keys.** A key is the identity of a cached entry. Two entries with the
 *    same key parts collide; two with different parts never share a slot. The
 *    builders below are the only place those tuples are written down, so a
 *    change to one is a reviewable change in one file rather than a hunt
 *    through four.
 * 2. **Tags.** Tags are what a purge expires. The admin worker sends tag
 *    strings to `/api/cache/purge`; that route can only check that a string is
 *    well formed, so a tag that nobody builds expires nothing and still reports
 *    success. `isKnownTag` closes that hole by checking against the vocabulary
 *    below, which every builder draws from.
 *
 * ## Tags that cross service boundaries
 *
 * Three tags are shared, and expiring one takes down entries that belong to a
 * different service. That is deliberate today, but it is the kind of fact that
 * turns into a bug when someone assumes a tag is scoped to one service:
 *
 * - `countries` is written by `country-service` (`allCountries`) and by four
 *   `visa-service` entries: visa eligibility, passport mobility, passport index
 *   stats and passport index. Expiring `countries` drops all of them.
 * - `visas` is written by ten `visa-service` entries and by the sitemap
 *   loader's `sitemap-verified-visa-types`. Expiring `visas` drops the sitemap
 *   entry too. The passport index stats used to be one of the ten and is now
 *   on its own `passport-stats` tag, so a visa purge leaves it alone.
 * - `blog` is written by all fifteen `blog-service` entries and by the sitemap
 *   loader's `sitemap-blog-posts-v2`. Expiring `blog` drops the sitemap entry
 *   too.
 *
 * The admin worker is the other consumer of these strings: it sends tags, not
 * keys. Renaming a tag here without renaming it there leaves a purge that
 * silently does nothing.
 */

/**
 * Cache life for the passport aggregates: every active passport crossed with
 * every active destination, which is a read over the whole eligibility table.
 * They change only when the ingest or the admin writes eligibility rows, and
 * both purge the `visas` tag when they do, so the TTL is a backstop rather than
 * the mechanism that keeps them correct. A day was too short to survive the
 * traffic a cold entry attracts: one deploy made the index query run thirty
 * times in an hour.
 */
const PASSPORT_AGGREGATE_CACHE_SECONDS = 604800;

/**
 * Cache life for the passport index totals.
 *
 * Deliberately not tagged `visas`. Every visa purge - the nightly ingest's and
 * every admin edit's - used to cold this entry, and a cold entry under
 * concurrent traffic is recomputed by each request that misses: one ingest
 * purge on 22 December produced eleven recomputes of a 80,000-row aggregate in
 * one hour, 881,661 rows. Its own tag plus a day-long window means a purge
 * costs nothing here and the entry refreshes on its own cadence instead.
 *
 * The cost is staleness: the counts can lag the eligibility rows by up to a
 * day. They are a statistic - how many destinations a passport can reach
 * visa-free - not a status claim, which is the trade this constant encodes.
 */
const PASSPORT_STATS_CACHE_SECONDS = 86400;

/**
 * Cache life for a lookup keyed by the codes a page happens to show.
 *
 * Country pills ask for the same handful of codes on every destination page,
 * and the answer only changes when somebody edits a country, which purges the
 * `countries` tag. A day was short enough that the pills query ran 48,066 times
 * today for 151 rows a call; the key set is bounded by destinations times
 * locales, so a week of life is a small cache rather than a large one.
 */
const COUNTRY_LOOKUP_CACHE_SECONDS = 604800;

/** Options `unstable_cache` accepts, restricted to what this site uses. */
export interface CacheEntryOptions {
  tags: string[];
  revalidate?: number;
}

/** A key-parts tuple and its options, ready to spread into `unstable_cache`. */
export type CacheEntry = readonly [
  keyParts: string[],
  options: CacheEntryOptions,
];

/**
 * The tag vocabulary. Every tag a builder below produces starts with one of
 * these, so `isKnownTag` can tell a real tag from a typo. A builder must use
 * these constants rather than its own strings: that is what keeps the
 * vocabulary and the tags in step.
 */
const T = {
  affiliatePartners: "affiliate-partners",
  blog: "blog",
  blogByDestination: "blog-by-destination",
  blogByTag: "blog-by-tag",
  blogDestinations: "blog-destinations",
  blogFeatured: "blog-featured",
  blogRelated: "blog-related",
  blogSlugs: "blog-slugs",
  blogTags: "blog-tags",
  blogTagsAllLocales: "blog-tags-all-locales",
  continents: "continents",
  countries: "countries",
  destinations: "destinations",
  passportStats: "passport-stats",
  sitemapBlog: "sitemap-blog",
  sitemapDestinations: "sitemap-destinations",
  sitemapVisas: "sitemap-visas",
  visas: "visas",
} as const;

const P = {
  blog: "blog-",
  countries: "countries-",
  destination: "destination-",
  destinations: "destinations-",
  passportIndex: "passport-index-",
  passportMobility: "passport-mobility-",
  visaEligibility: "visa-eligibility-",
  visaRequirements: "visa-requirements-",
  visaType: "visa-type-",
  visaTypes: "visa-types-",
  visas: "visas-",
} as const;

/**
 * Cache entries, one builder per cached function. Call as
 * `cached(fn, ...cacheEntry.<name>(args))`.
 *
 * `revalidate` is omitted where the original call omitted it: those entries
 * keep the framework default rather than a number this file invented.
 */
/**
 * TTL for the pair page's own copies of the readers it renders with.
 *
 * `unstable_cache` lowers a render's revalidate to the lowest entry it reads,
 * so a pair page that read a shared one-day entry is capped at a day however
 * long its own `revalidate` is. These entries are read only by the pair page,
 * which lets it hold for 30 days without ageing the data behind the
 * destination, visa-type and blog pages.
 */
const PAIR_PAGE_CACHE_SECONDS = 2592000;

export const cacheEntry = {
  visaEligibility: (
    normalizedPassport: string,
    normalizedDestination: string,
    locale: string
  ): CacheEntry => [
    ["visa-eligibility", normalizedPassport, normalizedDestination, locale],
    {
      tags: [
        T.visas,
        `${P.visaEligibility}${normalizedPassport}-${normalizedDestination}`,
        `${P.visas}${locale}`,
      ],
      revalidate: 86400,
    },
  ],
  passportCodesWithEligibility: (): CacheEntry => [
    ["passport-codes-with-eligibility"],
    {
      tags: [T.visas, T.countries],
      revalidate: PASSPORT_AGGREGATE_CACHE_SECONDS,
    },
  ],
  passportMobility: (
    normalizedPassport: string,
    locale: string
  ): CacheEntry => [
    ["passport-mobility", normalizedPassport, locale],
    {
      tags: [
        T.visas,
        T.countries,
        `${P.passportMobility}${normalizedPassport}`,
        `${P.visas}${locale}`,
      ],
      revalidate: PASSPORT_AGGREGATE_CACHE_SECONDS,
    },
  ],
  passportIndexStats: (): CacheEntry => [
    ["passport-index-stats"],
    {
      tags: [T.passportStats, T.countries],
      revalidate: PASSPORT_STATS_CACHE_SECONDS,
    },
  ],
  countriesByCodes: (codesKey: string, locale: string): CacheEntry => [
    ["countries-by-codes", codesKey, locale],
    {
      tags: [T.countries, `${P.countries}${locale}`],
      revalidate: COUNTRY_LOOKUP_CACHE_SECONDS,
    },
  ],
  activeCountryNames: (): CacheEntry => [
    ["active-country-names"],
    {
      tags: [T.countries],
      revalidate: 86400,
    },
  ],
  passportIndex: (locale: string): CacheEntry => [
    ["passport-index", locale],
    {
      tags: [T.visas, T.countries, `${P.passportIndex}${locale}`],
      revalidate: PASSPORT_AGGREGATE_CACHE_SECONDS,
    },
  ],
  visaRequirements: (destinationCode: string, locale: string): CacheEntry => [
    ["visa-requirements", destinationCode, locale],
    {
      tags: [
        T.visas,
        `${P.visaRequirements}${destinationCode}`,
        `${P.visas}${locale}`,
      ],
      revalidate: 86400,
    },
  ],
  randomVisaTypes: (locale: string, limitKey: string): CacheEntry => [
    ["random-visa-types", locale, limitKey],
    {
      tags: [T.visas, `${P.visas}${locale}`],
      revalidate: 86400,
    },
  ],
  visaTypesDestination: (
    destinationCode: string,
    locale: string
  ): CacheEntry => [
    ["visa-types-destination", destinationCode, locale],
    {
      tags: [
        T.visas,
        `${P.visaTypes}${destinationCode}`,
        `${P.visas}${locale}`,
      ],
      revalidate: 86400,
    },
  ],
  allVisaTypes: (locale: string): CacheEntry => [
    ["all-visa-types", locale],
    {
      tags: [T.visas, `${P.visas}${locale}`],
      revalidate: 86400,
    },
  ],
  visaTypeById: (visaTypeId: string, locale: string): CacheEntry => [
    ["visa-type-by-id", visaTypeId, locale],
    {
      tags: [T.visas, `${P.visaType}${visaTypeId}`, `${P.visas}${locale}`],
      revalidate: 86400,
    },
  ],
  affiliatePartnersVisaType: (visaTypeIdKey: string): CacheEntry => [
    ["affiliate-partners-visa-type", visaTypeIdKey],
    {
      tags: [T.affiliatePartners],
      revalidate: 86400,
    },
  ],
  allCountries: (locale: string): CacheEntry => [
    ["all-countries", locale],
    {
      tags: [T.countries, `${P.countries}${locale}`],
      revalidate: 86400,
    },
  ],
  destinations: (
    locale: string,
    validatedLimitKey: string,
    validatedSortBy: string,
    continentKey: string
  ): CacheEntry => [
    ["destinations", locale, validatedLimitKey, validatedSortBy, continentKey],
    {
      tags: [T.destinations, `${P.destinations}${locale}`],
      revalidate: 86400,
    },
  ],
  catalogDestinations: (locale: string): CacheEntry => [
    ["catalog-destinations", locale],
    {
      tags: [T.destinations, `${P.destinations}${locale}`],
      revalidate: 86400,
    },
  ],
  destinationsPaginated: (
    locale: string,
    validatedLimitKey: string,
    validatedOffsetKey: string,
    validatedSortBy: string,
    searchKey: string,
    continentKey: string
  ): CacheEntry => [
    [
      "destinations-paginated",
      locale,
      validatedLimitKey,
      validatedOffsetKey,
      validatedSortBy,
      searchKey,
      continentKey,
    ],
    {
      tags: [T.destinations, `${P.destinations}${locale}`],
      revalidate: 86400,
    },
  ],
  continents: (): CacheEntry => [
    ["continents"],
    {
      tags: [T.destinations, T.continents],
      revalidate: 86400,
    },
  ],
  destination: (destinationCode: string, locale: string): CacheEntry => [
    ["destination", destinationCode, locale],
    {
      tags: [
        T.destinations,
        `${P.destination}${destinationCode}`,
        `${P.destinations}${locale}`,
      ],
      revalidate: 86400,
    },
  ],
  sitemapDestinations: (): CacheEntry => [
    ["sitemap-destinations"],
    {
      tags: [T.destinations, T.sitemapDestinations],
      revalidate: 86400,
    },
  ],
  blogPostSlugsLimited: (postsPerLanguageKey: string): CacheEntry => [
    ["blog-post-slugs-limited", postsPerLanguageKey],
    {
      tags: [T.blog, T.blogSlugs],
      revalidate: 86400,
    },
  ],
  allBlogPosts: (locale: string, limitKey: string): CacheEntry => [
    ["all-blog-posts", locale, limitKey],
    {
      tags: [T.blog, `${P.blog}${locale}`],
      revalidate: 86400,
    },
  ],
  blogPostsByDestination: (
    destination: string,
    locale: string,
    limitKey: string
  ): CacheEntry => [
    ["blog-posts-by-destination", destination, locale, limitKey],
    {
      tags: [T.blog, T.blogByDestination, `${P.blog}${locale}`],
    },
  ],
  blogPostsByTag: (
    tag: string,
    locale: string,
    limitKey: string
  ): CacheEntry => [
    ["blog-posts-by-tag", tag, locale, limitKey],
    {
      tags: [T.blog, T.blogByTag, `${P.blog}${locale}`],
    },
  ],
  relatedBlogPostsOptimized: (
    currentPostSlug: string,
    locale: string,
    destinationsKey: string,
    tagsKey: string,
    limitKey: string
  ): CacheEntry => [
    [
      "related-blog-posts-optimized",
      currentPostSlug,
      locale,
      destinationsKey,
      tagsKey,
      limitKey,
    ],
    {
      tags: [T.blog, T.blogRelated, `${P.blog}${locale}`],
    },
  ],
  relatedBlogPosts: (
    destination: string,
    locale: string,
    limitKey: string
  ): CacheEntry => [
    ["related-blog-posts", destination, locale, limitKey],
    {
      tags: [T.blog, T.blogRelated, `${P.blog}${locale}`],
    },
  ],
  blogPostBySlug: (slug: string, locale: string): CacheEntry => [
    ["blog-post-by-slug", slug, locale],
    {
      tags: [T.blog, `${P.blog}${locale}`, `${P.blog}${slug}`],
      revalidate: 2592000,
    },
  ],
  tagName: (slug: string, locale: string): CacheEntry => [
    ["tag-name", slug, locale],
    {
      tags: [T.blog, T.blogTags, `${P.blog}${locale}`],
      revalidate: 86400,
    },
  ],
  allTagsForLocale: (locale: string): CacheEntry => [
    ["all-tags-for-locale", locale],
    {
      tags: [T.blog, T.blogTags, `${P.blog}${locale}`],
      revalidate: 86400,
    },
  ],
  indexableTagsForLocale: (locale: string): CacheEntry => [
    ["indexable-tags-for-locale", locale],
    {
      tags: [T.blog, T.blogTags, `${P.blog}${locale}`],
      revalidate: 86400,
    },
  ],
  allDestinationsForLocale: (locale: string): CacheEntry => [
    ["all-destinations-for-locale", locale],
    {
      tags: [T.blog, T.blogDestinations, `${P.blog}${locale}`],
    },
  ],
  featuredBlogPosts: (locale: string): CacheEntry => [
    ["featured-blog-posts", locale],
    {
      tags: [T.blog, T.blogFeatured, `${P.blog}${locale}`],
      revalidate: 86400,
    },
  ],
  blogPostLocalesBySlug: (slug: string): CacheEntry => [
    ["blog-post-locales-by-slug", slug],
    {
      tags: [T.blog, `${P.blog}${slug}`],
      revalidate: 2592000,
    },
  ],
  destinationBlogLocales: (destination: string): CacheEntry => [
    ["destination-blog-locales", destination],
    {
      tags: [T.blog, T.blogByDestination],
      revalidate: 86400,
    },
  ],
  allUniqueTagsAcrossLocales: (): CacheEntry => [
    ["all-unique-tags-across-locales"],
    {
      tags: [T.blog, T.blogTagsAllLocales],
      revalidate: 86400,
    },
  ],
  sitemapBlogPostsV2: (locale: string): CacheEntry => [
    ["sitemap-blog-posts-v2", locale],
    {
      tags: [T.blog, T.sitemapBlog, `${P.blog}${locale}`],
      revalidate: 86400,
    },
  ],
  sitemapVerifiedVisaTypes: (): CacheEntry => [
    ["sitemap-verified-visa-types"],
    {
      tags: [T.visas, T.sitemapVisas],
      revalidate: 86400,
    },
  ],

  /**
   * The pair page's own copies. Tags match their shared siblings so a tag
   * purge expires both. The first two lookups share entries across pair
   * pages with the same inputs; the remaining entries are keyed by pair.
   */
  countriesByCodesForPairPage: (
    codesKey: string,
    locale: string
  ): CacheEntry => [
    ["countries-by-codes-pair-page", codesKey, locale],
    {
      tags: [T.countries, `${P.countries}${locale}`],
      revalidate: PAIR_PAGE_CACHE_SECONDS,
    },
  ],
  affiliatePartnersVisaTypeForPairPage: (visaTypeIdKey: string): CacheEntry => [
    ["affiliate-partners-visa-type-pair-page", visaTypeIdKey],
    {
      tags: [T.affiliatePartners],
      revalidate: PAIR_PAGE_CACHE_SECONDS,
    },
  ],
  destinationForPair: (
    destinationCode: string,
    locale: string,
    passportCode: string
  ): CacheEntry => [
    ["destination-pair", destinationCode, locale, passportCode],
    {
      tags: [
        T.destinations,
        `${P.destination}${destinationCode}`,
        `${P.destinations}${locale}`,
      ],
      revalidate: PAIR_PAGE_CACHE_SECONDS,
    },
  ],
  visaEligibilityForPair: (
    normalizedPassport: string,
    normalizedDestination: string,
    locale: string
  ): CacheEntry => [
    [
      "visa-eligibility-pair",
      normalizedPassport,
      normalizedDestination,
      locale,
    ],
    {
      tags: [
        T.visas,
        `${P.visaEligibility}${normalizedPassport}-${normalizedDestination}`,
        `${P.visas}${locale}`,
      ],
      revalidate: PAIR_PAGE_CACHE_SECONDS,
    },
  ],
  visaRequirementsForPair: (
    destinationCode: string,
    locale: string,
    passportCode: string
  ): CacheEntry => [
    ["visa-requirements-pair", destinationCode, locale, passportCode],
    {
      tags: [
        T.visas,
        `${P.visaRequirements}${destinationCode}`,
        `${P.visas}${locale}`,
      ],
      revalidate: PAIR_PAGE_CACHE_SECONDS,
    },
  ],
  visaTypesDestinationForPair: (
    destinationCode: string,
    locale: string,
    passportCode: string
  ): CacheEntry => [
    ["visa-types-destination-pair", destinationCode, locale, passportCode],
    {
      tags: [
        T.visas,
        `${P.visaTypes}${destinationCode}`,
        `${P.visas}${locale}`,
      ],
      revalidate: PAIR_PAGE_CACHE_SECONDS,
    },
  ],
} as const;

/**
 * Whether a tag string is one this site actually builds. Exact literals match
 * as-is; dynamic tags match their prefix.
 *
 * This is deliberately coarse. A tag ending in a locale, a country code or a
 * slug cannot be validated here without a list of valid locales, codes and
 * slugs, so `blog-anything` passes. What it does catch is a tag from an unknown
 * namespace, which is the common failure: a sender renaming or misspelling the
 * first word. The purge route logs a miss and still passes the tag through, so
 * nothing that works today starts failing.
 */
export function isKnownTag(tag: string): boolean {
  const literals: readonly string[] = Object.values(T);
  if (literals.includes(tag)) return true;
  const prefixes: readonly string[] = Object.values(P);
  return prefixes.some(prefix => tag.startsWith(prefix));
}
