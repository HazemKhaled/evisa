import { cacheEntry, isKnownTag } from "../keys";

/**
 * The keys are the reason this file exists.
 *
 * The service tests mock `unstable_cache` as `(fn) => fn`, so they never look
 * at a key or a tag. A refactor that moves every key into one module can
 * therefore change a key silently, and the first symptom is stale data on
 * production. Every expectation below is copied from the call site that was
 * replaced, so a builder that drifts from its original array fails here.
 *
 * Order matters: key parts and tags are compared element by element, because
 * two entries with the same parts in a different order are still a different
 * slot, and a tag that moved position is still a tag.
 */

const locale = "en";
const passport = "tr";
const destinationCode = "DE";
const slug = "hello-world";
const tag = "visa-free";
const limitKey = "10";
const idKey = "42";

interface Case {
  name: keyof typeof cacheEntry;
  args: unknown[];
  keyParts: string[];
  tags: string[];
  revalidate?: number;
}

const CASES: Case[] = [
  {
    name: "visaEligibility",
    args: [passport, destinationCode, locale],
    keyParts: ["visa-eligibility", passport, destinationCode, locale],
    tags: [
      "visas",
      `visa-eligibility-${passport}-${destinationCode}`,
      `visas-${locale}`,
    ],
    revalidate: 86400,
  },
  {
    name: "passportCodesWithEligibility",
    args: [],
    keyParts: ["passport-codes-with-eligibility"],
    tags: ["visas", "countries"],
    revalidate: 604800,
  },
  {
    name: "passportMobility",
    args: [passport, locale],
    keyParts: ["passport-mobility", passport, locale],
    tags: [
      "visas",
      "countries",
      `passport-mobility-${passport}`,
      `visas-${locale}`,
    ],
    revalidate: 604800,
  },
  {
    name: "passportIndexStats",
    args: [],
    keyParts: ["passport-index-stats"],
    tags: ["passport-stats", "countries"],
    revalidate: 86400,
  },
  {
    name: "countriesByCodes",
    args: ["DE,FR", locale],
    keyParts: ["countries-by-codes", "DE,FR", locale],
    tags: ["countries", `countries-${locale}`],
    revalidate: 604800,
  },
  {
    name: "activeCountryNames",
    args: [],
    keyParts: ["active-country-names"],
    tags: ["countries"],
    revalidate: 86400,
  },
  {
    name: "passportIndex",
    args: [locale],
    keyParts: ["passport-index", locale],
    tags: ["visas", "countries", `passport-index-${locale}`],
    revalidate: 604800,
  },
  {
    name: "visaRequirements",
    args: [destinationCode, locale],
    keyParts: ["visa-requirements", destinationCode, locale],
    tags: ["visas", `visa-requirements-${destinationCode}`, `visas-${locale}`],
    revalidate: 86400,
  },
  {
    name: "randomVisaTypes",
    args: [locale, limitKey],
    keyParts: ["random-visa-types", locale, limitKey],
    tags: ["visas", `visas-${locale}`],
    revalidate: 86400,
  },
  {
    name: "visaTypesDestination",
    args: [destinationCode, locale],
    keyParts: ["visa-types-destination", destinationCode, locale],
    tags: ["visas", `visa-types-${destinationCode}`, `visas-${locale}`],
    revalidate: 86400,
  },
  {
    name: "allVisaTypes",
    args: [locale],
    keyParts: ["all-visa-types", locale],
    tags: ["visas", `visas-${locale}`],
    revalidate: 86400,
  },
  {
    // the original tag is `visa-type-${visaTypeId}` with the id stringified
    name: "visaTypeById",
    args: [idKey, locale],
    keyParts: ["visa-type-by-id", idKey, locale],
    tags: ["visas", `visa-type-${idKey}`, `visas-${locale}`],
    revalidate: 86400,
  },
  {
    name: "affiliatePartnersVisaType",
    args: [idKey],
    keyParts: ["affiliate-partners-visa-type", idKey],
    tags: ["affiliate-partners"],
    revalidate: 86400,
  },
  {
    name: "allCountries",
    args: [locale],
    keyParts: ["all-countries", locale],
    tags: ["countries", `countries-${locale}`],
    revalidate: 86400,
  },
  {
    name: "destinations",
    args: [locale, "24", "popular", "all"],
    keyParts: ["destinations", locale, "24", "popular", "all"],
    tags: ["destinations", `destinations-${locale}`],
    revalidate: 86400,
  },
  {
    name: "catalogDestinations",
    args: [locale],
    keyParts: ["catalog-destinations", locale],
    tags: ["destinations", `destinations-${locale}`],
    revalidate: 86400,
  },
  {
    name: "destinationsPaginated",
    args: [locale, "24", "0", "popular", "", "all"],
    keyParts: [
      "destinations-paginated",
      locale,
      "24",
      "0",
      "popular",
      "",
      "all",
    ],
    tags: ["destinations", `destinations-${locale}`],
    revalidate: 86400,
  },
  {
    name: "continents",
    args: [],
    keyParts: ["continents"],
    tags: ["destinations", "continents"],
    revalidate: 86400,
  },
  {
    name: "destination",
    args: [destinationCode, locale],
    keyParts: ["destination", destinationCode, locale],
    tags: [
      "destinations",
      `destination-${destinationCode}`,
      `destinations-${locale}`,
    ],
    revalidate: 86400,
  },
  {
    name: "sitemapDestinations",
    args: [],
    keyParts: ["sitemap-destinations"],
    tags: ["destinations", "sitemap-destinations"],
    revalidate: 86400,
  },
  {
    name: "blogPostSlugsLimited",
    args: [limitKey],
    keyParts: ["blog-post-slugs-limited", limitKey],
    tags: ["blog", "blog-slugs"],
    revalidate: 86400,
  },
  {
    name: "allBlogPosts",
    args: [locale, limitKey],
    keyParts: ["all-blog-posts", locale, limitKey],
    tags: ["blog", `blog-${locale}`],
    revalidate: 86400,
  },
  {
    name: "blogPostsByDestination",
    args: [destinationCode, locale, limitKey],
    keyParts: ["blog-posts-by-destination", destinationCode, locale, limitKey],
    tags: ["blog", "blog-by-destination", `blog-${locale}`],
  },
  {
    name: "blogPostsByTag",
    args: [tag, locale, limitKey],
    keyParts: ["blog-posts-by-tag", tag, locale, limitKey],
    tags: ["blog", "blog-by-tag", `blog-${locale}`],
  },
  {
    name: "relatedBlogPostsOptimized",
    args: [slug, locale, "DE,FR", "visa-free,study", "3"],
    keyParts: [
      "related-blog-posts-optimized",
      slug,
      locale,
      "DE,FR",
      "visa-free,study",
      "3",
    ],
    tags: ["blog", "blog-related", `blog-${locale}`],
  },
  {
    name: "relatedBlogPosts",
    args: [destinationCode, locale, "3"],
    keyParts: ["related-blog-posts", destinationCode, locale, "3"],
    tags: ["blog", "blog-related", `blog-${locale}`],
  },
  {
    name: "blogPostBySlug",
    args: [slug, locale],
    keyParts: ["blog-post-by-slug", slug, locale],
    tags: ["blog", `blog-${locale}`, `blog-${slug}`],
    revalidate: 2592000,
  },
  {
    name: "tagName",
    args: [tag, locale],
    keyParts: ["tag-name", tag, locale],
    tags: ["blog", "blog-tags", `blog-${locale}`],
    revalidate: 86400,
  },
  {
    name: "allTagsForLocale",
    args: [locale],
    keyParts: ["all-tags-for-locale", locale],
    tags: ["blog", "blog-tags", `blog-${locale}`],
    revalidate: 86400,
  },
  {
    name: "indexableTagsForLocale",
    args: [locale],
    keyParts: ["indexable-tags-for-locale", locale],
    tags: ["blog", "blog-tags", `blog-${locale}`],
    revalidate: 86400,
  },
  {
    name: "allDestinationsForLocale",
    args: [locale],
    keyParts: ["all-destinations-for-locale", locale],
    tags: ["blog", "blog-destinations", `blog-${locale}`],
  },
  {
    name: "featuredBlogPosts",
    args: [locale],
    keyParts: ["featured-blog-posts", locale],
    tags: ["blog", "blog-featured", `blog-${locale}`],
    revalidate: 86400,
  },
  {
    name: "blogPostLocalesBySlug",
    args: [slug],
    keyParts: ["blog-post-locales-by-slug", slug],
    tags: ["blog", `blog-${slug}`],
    revalidate: 2592000,
  },
  {
    name: "destinationBlogLocales",
    args: [destinationCode],
    keyParts: ["destination-blog-locales", destinationCode],
    tags: ["blog", "blog-by-destination"],
    revalidate: 86400,
  },
  {
    name: "allUniqueTagsAcrossLocales",
    args: [],
    keyParts: ["all-unique-tags-across-locales"],
    tags: ["blog", "blog-tags-all-locales"],
    revalidate: 86400,
  },
  {
    name: "sitemapBlogPostsV2",
    args: [locale],
    keyParts: ["sitemap-blog-posts-v2", locale],
    tags: ["blog", "sitemap-blog", `blog-${locale}`],
    revalidate: 86400,
  },
  {
    name: "sitemapVerifiedVisaTypes",
    args: [],
    keyParts: ["sitemap-verified-visa-types"],
    tags: ["visas", "sitemap-visas"],
    revalidate: 86400,
  },
  {
    name: "countriesByCodesForPairPage",
    args: ["DE,FR", locale],
    keyParts: ["countries-by-codes-pair-page", "DE,FR", locale],
    tags: ["countries", `countries-${locale}`],
    revalidate: 2592000,
  },
  {
    name: "affiliatePartnersVisaTypeForPairPage",
    args: [idKey],
    keyParts: ["affiliate-partners-visa-type-pair-page", idKey],
    tags: ["affiliate-partners"],
    revalidate: 2592000,
  },
  {
    // The pair page's own copies: same tags as their shared siblings, keyed by
    // the pair so nothing else reads them, and 30 days so a pair render is not
    // capped at the shared one-day TTL.
    name: "destinationForPair",
    args: [destinationCode, locale, passport],
    keyParts: ["destination-pair", destinationCode, locale, passport],
    tags: [
      "destinations",
      `destination-${destinationCode}`,
      `destinations-${locale}`,
    ],
    revalidate: 2592000,
  },
  {
    name: "visaEligibilityForPair",
    args: [passport, destinationCode, locale],
    keyParts: ["visa-eligibility-pair", passport, destinationCode, locale],
    tags: [
      "visas",
      `visa-eligibility-${passport}-${destinationCode}`,
      `visas-${locale}`,
    ],
    revalidate: 2592000,
  },
  {
    name: "visaRequirementsForPair",
    args: [destinationCode, locale, passport],
    keyParts: ["visa-requirements-pair", destinationCode, locale, passport],
    tags: ["visas", `visa-requirements-${destinationCode}`, `visas-${locale}`],
    revalidate: 2592000,
  },
  {
    name: "visaTypesDestinationForPair",
    args: [destinationCode, locale, passport],
    keyParts: [
      "visa-types-destination-pair",
      destinationCode,
      locale,
      passport,
    ],
    tags: ["visas", `visa-types-${destinationCode}`, `visas-${locale}`],
    revalidate: 2592000,
  },
];

describe("cacheEntry builders reproduce the pre-refactor arrays", () => {
  it("covers every builder", () => {
    expect(CASES).toHaveLength(Object.keys(cacheEntry).length);
    expect(new Set(CASES.map(c => c.name)).size).toBe(CASES.length);
  });

  it.each(CASES)("$name", ({ name, args, keyParts, tags, revalidate }) => {
    const builder = cacheEntry[name] as (
      ...a: unknown[]
    ) => readonly [string[], { tags: string[]; revalidate?: number }];
    const [parts, options] = builder(...args);
    expect(parts).toEqual(keyParts);
    expect(options.tags).toEqual(tags);
    if (revalidate === undefined) {
      expect(options.revalidate).toBeUndefined();
    } else {
      expect(options.revalidate).toBe(revalidate);
    }
  });
});

describe("isKnownTag", () => {
  it("accepts every tag the builders produce", () => {
    for (const c of CASES) {
      const builder = cacheEntry[c.name] as (
        ...a: unknown[]
      ) => readonly [string[], { tags: string[] }];
      for (const t of builder(...c.args)[1].tags) {
        expect(isKnownTag(t)).toBe(true);
      }
    }
  });

  it("rejects a namespace nobody builds", () => {
    expect(isKnownTag("vissas")).toBe(false);
    expect(isKnownTag("blogg-en")).toBe(false);
    expect(isKnownTag("")).toBe(false);
  });
});
