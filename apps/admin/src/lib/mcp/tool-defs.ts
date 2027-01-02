/**
 * Admin entities managed via MCP:
 * countries, visa_types, eligibility (passport rules), blog_posts, tags.
 *
 * Delete tools exist, but they only retire a row: they set `deletedAt` and
 * never erase data. Retiring a record is a capability the admin panel had, and
 * an update that clears `isActive` is not the same thing, so the tools came
 * with the panel's removal rather than being dropped with it.
 */
export const MCP_TOOL_NAMES = [
  "list_countries",
  "get_country",
  "create_country",
  "update_country",
  "delete_country",
  "list_visa_types",
  "get_visa_type",
  "create_visa_type",
  "update_visa_type",
  "delete_visa_type",
  "list_eligibility",
  "get_eligibility",
  "create_eligibility",
  "update_eligibility",
  "bulk_create_eligibility",
  "delete_eligibility",
  "list_visa_eligibility_proposals",
  "count_visa_eligibility_proposals",
  "approve_visa_eligibility_proposal",
  "reject_visa_eligibility_proposal",
  "list_blog_posts",
  "get_blog_post",
  "create_blog_post",
  "update_blog_post",
  "delete_blog_post",
  "upsert_blog_post_locale",
  "publish_blog_post",
  "unpublish_blog_post",
  "list_tags",
  "get_tag",
  "create_tag",
  "update_tag",
  "revalidate_paths",
  "revalidate_public_paths",
  "flush_all_caches",
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

const i18nCountry = {
  type: "array",
  items: {
    type: "object",
    properties: {
      locale: { type: "string" },
      name: { type: "string" },
      name_long: { type: "string" },
      about: { type: "string" },
    },
    required: ["locale", "name"],
  },
};

const nullableNumber = { type: ["number", "null"] } as const;

const i18nVisa = {
  type: "array",
  items: {
    type: "object",
    properties: {
      locale: { type: "string" },
      name: { type: "string" },
      description: { type: "string" },
    },
    required: ["locale", "name"],
  },
};

const i18nEligibility = {
  type: "array",
  items: {
    type: "object",
    properties: {
      locale: { type: "string" },
      notes: { type: "string" },
    },
    required: ["locale"],
  },
};

const i18nBlog = {
  type: "array",
  items: {
    type: "object",
    properties: {
      locale: { type: "string" },
      title: { type: "string" },
      description: { type: "string" },
      content: { type: "string" },
      metaKeywords: { type: "string" },
    },
    required: ["locale", "title", "description", "content"],
  },
};

export const MCP_TOOLS = [
  {
    name: "list_countries",
    description: "List countries (optional search, limit).",
    inputSchema: {
      type: "object",
      properties: {
        search: { type: "string" },
        limit: { type: "number" },
      },
    },
  },
  {
    name: "get_country",
    description: "Get a country and its i18n rows by ISO alpha-2 code.",
    inputSchema: {
      type: "object",
      properties: { code: { type: "string" } },
      required: ["code"],
    },
  },
  {
    name: "create_country",
    description:
      "Create a country and optional i18n rows (applied immediately).",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string" },
        continent: { type: "string" },
        region: { type: "string" },
        heroImage: { type: "string" },
        isActive: { type: "boolean" },
        i18n: i18nCountry,
      },
      required: ["code", "continent", "i18n"],
    },
  },
  {
    name: "update_country",
    description: "Update a country by code (replaces i18n when provided).",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string" },
        continent: { type: "string" },
        region: { type: "string" },
        heroImage: { type: "string" },
        isActive: { type: "boolean" },
        i18n: i18nCountry,
      },
      required: ["code"],
    },
  },
  {
    name: "delete_country",
    description:
      "Retire a country: sets deletedAt so it leaves every list, lookup and public page. The row and its i18n stay in the database; nothing is erased and there is no restore tool. Also invalidates the public destination cache.",
    inputSchema: {
      type: "object",
      properties: { code: { type: "string" } },
      required: ["code"],
    },
  },
  {
    name: "list_visa_types",
    description: "List visa types (optional search, destinationCode, limit).",
    inputSchema: {
      type: "object",
      properties: {
        search: { type: "string" },
        destinationCode: { type: "string" },
        limit: { type: "number" },
      },
    },
  },
  {
    name: "get_visa_type",
    description: "Get a visa type and its i18n rows by id.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "number" } },
      required: ["id"],
    },
  },
  {
    name: "create_visa_type",
    description:
      "Create a visa type with i18n (applied immediately). Pass null for an unknown duration, processingTime or fee; never a placeholder number.",
    inputSchema: {
      type: "object",
      properties: {
        destinationCode: { type: "string" },
        type: { type: "string" },
        duration: nullableNumber,
        maxStay: nullableNumber,
        processingTime: nullableNumber,
        fee: nullableNumber,
        currency: { type: "string" },
        isFree: { type: "boolean" },
        sourceUrl: { type: ["string", "null"] },
        lastVerifiedAt: { type: ["string", "null"] },
        requiresInterview: { type: "boolean" },
        isMultiEntry: { type: "boolean" },
        requirements: { type: "array", items: { type: "string" } },
        documents: { type: "array", items: { type: "string" } },
        isActive: { type: "boolean" },
        i18n: i18nVisa,
      },
      required: ["destinationCode", "type", "fee", "i18n"],
    },
  },
  {
    name: "update_visa_type",
    description:
      "`requirements` and `documents` accept either a flat string[] (English, written to the base row) or an array of { locale, text } objects, which write that locale's sentences to visa_types_i18n and never touch the base row. Update a visa type by id (replaces i18n when provided). Pass null to clear duration, processingTime, fee, sourceUrl or lastVerifiedAt.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        destinationCode: { type: "string" },
        type: { type: "string" },
        duration: nullableNumber,
        maxStay: nullableNumber,
        processingTime: nullableNumber,
        fee: nullableNumber,
        currency: { type: "string" },
        isFree: { type: "boolean" },
        sourceUrl: { type: ["string", "null"] },
        lastVerifiedAt: { type: ["string", "null"] },
        requiresInterview: { type: "boolean" },
        isMultiEntry: { type: "boolean" },
        requirements: { type: "array", items: { type: "string" } },
        documents: { type: "array", items: { type: "string" } },
        isActive: { type: "boolean" },
        i18n: i18nVisa,
      },
      required: ["id"],
    },
  },
  {
    name: "delete_visa_type",
    description:
      "Retire a visa type by id: sets deletedAt so it leaves lists and public pages. The row stays in the database; nothing is erased and there is no restore tool. Also invalidates the public visa cache.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "number" } },
      required: ["id"],
    },
  },
  {
    name: "list_eligibility",
    description:
      "List passport eligibility rules (optional destination/passport/search).",
    inputSchema: {
      type: "object",
      properties: {
        destinationCode: { type: "string" },
        passportCode: { type: "string" },
        search: { type: "string" },
        limit: { type: "number" },
      },
    },
  },
  {
    name: "get_eligibility",
    description: "Get an eligibility rule and i18n notes by id.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "number" } },
      required: ["id"],
    },
  },
  {
    name: "create_eligibility",
    description: "Create a passport eligibility rule (applied immediately).",
    inputSchema: {
      type: "object",
      properties: {
        destinationCode: { type: "string" },
        passportCode: { type: "string" },
        visaTypeId: { type: "number" },
        eligibilityStatus: { type: "string" },
        maxStayDays: { type: "number" },
        isActive: { type: "boolean" },
        i18n: i18nEligibility,
      },
      required: [
        "destinationCode",
        "passportCode",
        "visaTypeId",
        "eligibilityStatus",
      ],
    },
  },
  {
    name: "update_eligibility",
    description: "Update an eligibility rule by id.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        destinationCode: { type: "string" },
        passportCode: { type: "string" },
        visaTypeId: { type: "number" },
        eligibilityStatus: { type: "string" },
        maxStayDays: { type: "number" },
        isActive: { type: "boolean" },
        i18n: i18nEligibility,
      },
      required: ["id"],
    },
  },
  {
    name: "bulk_create_eligibility",
    description:
      "Create the same eligibility rule for many passport countries at once (one destination, visa type, status, max stay and isActive), in chunked writes with a single cache invalidation. Duplicate passport codes are collapsed. Per-locale notes are not part of this call: add them with update_eligibility.",
    inputSchema: {
      type: "object",
      properties: {
        destinationCode: { type: "string" },
        passportCodes: { type: "array", items: { type: "string" } },
        visaTypeId: { type: "number" },
        eligibilityStatus: { type: "string" },
        maxStayDays: { type: "number" },
        isActive: { type: "boolean" },
      },
      required: [
        "destinationCode",
        "passportCodes",
        "visaTypeId",
        "eligibilityStatus",
      ],
    },
  },
  {
    name: "delete_eligibility",
    description:
      "Retire one or more eligibility rules by id: sets deletedAt on each, in chunked writes with one cache invalidation. Ids that are unknown or already retired come back in `missing` and are not counted as deleted. No row is erased and there is no restore tool.",
    inputSchema: {
      type: "object",
      properties: {
        ids: {
          type: "array",
          items: { type: "number" },
          description: "Eligibility rule ids to retire.",
        },
      },
      required: ["ids"],
    },
  },
  {
    name: "list_visa_eligibility_proposals",
    description:
      "List pending visa eligibility proposals: rules the two live sources disagree about, with both values and the stored one.",
    inputSchema: {
      type: "object",
      properties: {
        destinationCode: { type: "string" },
        passportCode: { type: "string" },
        limit: { type: "number" },
      },
    },
  },
  {
    name: "count_visa_eligibility_proposals",
    description:
      "Count visa eligibility proposals by state. Use it for the periodic 'N waiting for approval' nudge.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "approve_visa_eligibility_proposal",
    description:
      "Approve a pending proposal and write the chosen source's values to visa eligibility. Records who approved it and when. Refuses if the proposal's version has changed since it was read.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        source: { type: "string", enum: ["travelnow", "riedel"] },
        note: { type: "string" },
        version: {
          type: "number",
          description:
            "The version returned by list_visa_eligibility_proposals for this row.",
        },
      },
      required: ["id", "source", "version"],
    },
  },
  {
    name: "reject_visa_eligibility_proposal",
    description:
      "Reject a pending proposal. No visa data changes; the decision and who made it are recorded. Refuses if the proposal's version has changed since it was read.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        note: { type: "string" },
        version: {
          type: "number",
          description:
            "The version returned by list_visa_eligibility_proposals for this row.",
        },
      },
      required: ["id", "version"],
    },
  },
  {
    name: "list_blog_posts",
    description: "List blog posts (optional published, search, limit).",
    inputSchema: {
      type: "object",
      properties: {
        published: { type: "boolean" },
        search: { type: "string" },
        limit: { type: "number" },
      },
    },
  },
  {
    name: "get_blog_post",
    description: "Get a blog post with i18n and tag ids (id or slug).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        slug: { type: "string" },
      },
    },
  },
  {
    name: "create_blog_post",
    description:
      "Create a blog post (applied immediately). Requires at least 'en' locale in i18n. Add other locales with upsert_blog_post_locale. Total i18n payload max ~100 KB (all 8 locales).",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string" },
        author: { type: "string" },
        destinations: { type: "string" },
        passports: { type: "string" },
        image: { type: "string" },
        publishedAt: { type: "string" },
        isPublished: { type: "boolean" },
        i18n: i18nBlog,
        tagIds: { type: "array", items: { type: "number" } },
      },
      required: ["slug", "author", "i18n"],
    },
  },
  {
    name: "update_blog_post",
    description: "Update a blog post by id (replaces i18n/tags when provided).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        slug: { type: "string" },
        author: { type: "string" },
        destinations: { type: "string" },
        passports: { type: "string" },
        image: { type: "string" },
        publishedAt: { type: "string" },
        isPublished: { type: "boolean" },
        i18n: i18nBlog,
        tagIds: { type: "array", items: { type: "number" } },
      },
      required: ["id"],
    },
  },
  {
    name: "delete_blog_post",
    description:
      "Retire a blog post by id: sets deletedAt so it leaves the blog and the public site. The row stays in the database; nothing is erased and there is no restore tool. Invalidates the blog cache and purges the post's own page.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "number" } },
      required: ["id"],
    },
  },
  {
    name: "upsert_blog_post_locale",
    description:
      "Create or update a single locale for a blog post. Does not affect other locales. Triggers cache revalidation for that locale's URL. Max content size per locale: ~50 KB (title + description + content + metaKeywords).",
    inputSchema: {
      type: "object",
      properties: {
        postId: { type: "number", description: "Blog post ID" },
        locale: {
          type: "string",
          description: "Locale code (e.g., en, ar, es, fr, de, it, pt, ru)",
        },
        title: {
          type: "string",
          description: "Localized title, max 255 chars",
        },
        description: {
          type: "string",
          description: "Localized description, max 500 chars",
        },
        content: {
          type: "string",
          description: "Localized content (markdown/HTML), max ~50 KB",
        },
        metaKeywords: {
          type: "string",
          description: "Localized SEO keywords, max 500 chars",
        },
      },
      required: ["postId", "locale", "title", "description", "content"],
    },
  },
  {
    name: "publish_blog_post",
    description:
      "Set isPublished=true for a blog post. Requires all 8 locales (en, es, ar, pt, ru, de, fr, it) to exist and runs the content lint over every locale that changed since it last passed; a violation there blocks the publish, while unchanged locales are only reported. Pass dryRun to see the lint report without publishing.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        dryRun: {
          type: "boolean",
          description:
            "Lint the post and return the report without changing isPublished.",
        },
      },
      required: ["id"],
    },
  },
  {
    name: "unpublish_blog_post",
    description: "Set isPublished=false for a blog post.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "number" } },
      required: ["id"],
    },
  },
  {
    name: "list_tags",
    description: "List blog tags (categories).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "get_tag",
    description: "Get a blog tag by id or slug.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        slug: { type: "string" },
      },
    },
  },
  {
    name: "create_tag",
    description: "Create a blog tag (applied immediately).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        slug: { type: "string" },
      },
      required: ["name", "slug"],
    },
  },
  {
    name: "update_tag",
    description: "Update a blog tag by id.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        name: { type: "string" },
        slug: { type: "string" },
        names: {
          type: "object",
          description:
            'Per-locale display names, for example { ar: "تأشيرة سياحية" }. Writes blog_tags_i18n; the top-level name stays the English name and is never overwritten by this.',
          additionalProperties: { type: "string" },
        },
      },
      required: ["id"],
    },
  },
  {
    name: "revalidate_paths",
    description:
      "On-demand revalidation of public site paths. Accepts a post ID to invalidate all related routes (post page, blog index, category pages, destination pages, sitemaps) across all 8 locales via revalidatePath/revalidateTag, or an explicit list of paths. Uses the shared tag cache (D1) and OpenNext ISR tag cache. Note: This invalidates Next page and tag caches only; Cloudflare CDN zone purge requires CACHE_PURGE_ZONE_ID + CACHE_PURGE_API_TOKEN in apps/admin/open-next.config.ts or explicit path purging via the /api/cache/purge MCP endpoint.",
    inputSchema: {
      type: "object",
      properties: {
        postId: { type: "number" },
        paths: { type: "array", items: { type: "string" } },
      },
      anyOf: [{ required: ["postId"] }, { required: ["paths"] }],
    },
  },
  {
    name: "revalidate_public_paths",
    description:
      "Expire pages on the public site itself. Sends the paths to the website worker's POST /api/cache/purge, which deletes the OpenNext incremental-cache entry for each path under the website's own build id and, for any tags given, expires them in that worker. Use this when a page has to change: revalidate_paths runs in this worker, so its tag rows land under the admin build id and the website never reads them. Returns the website's per-path and per-tag results. Does not touch the Cloudflare CDN.",
    inputSchema: {
      type: "object",
      properties: {
        paths: {
          type: "array",
          items: { type: "string" },
          description:
            'Absolute paths on this site, for example ["/en/passport/TR"]. Each one is a single page: a locale prefix is part of the path, so expiring a page in all 8 locales means passing all 8 paths.',
          minItems: 1,
          maxItems: 50,
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description:
            'Optional cache tags to expire in the website worker, for example ["visas"]. A tag the site does not build expires nothing and is reported as such.',
          maxItems: 50,
        },
      },
      required: ["paths"],
    },
  },
  {
    name: "flush_all_caches",
    description:
      "One-time full cache flush: revalidates all published blog posts across all 8 locales, blog index pages, tag pages, destination blog pages, and sitemaps. Use after deployment to ensure fresh content. Does not delete content.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
] as const;

