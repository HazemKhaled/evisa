export const MCP_TOOL_NAMES = [
  "list_blog_posts",
  "get_blog_post",
  "list_tags",
  "get_country",
  "get_visa_type",
  "create_blog_draft",
  "update_blog_draft",
  "propose_change_to_published_post",
  "publish_post",
  "unpublish_post",
  "propose_change_to_country",
  "propose_change_to_visa_type",
  "create_visa_type_draft",
  "publish_country_revision",
  "publish_visa_revision",
  "rollback_country_revision",
  "rollback_visa_revision",
  "get_preview_url",
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export const MCP_TOOLS = [
  {
    name: "list_blog_posts",
    description:
      "List blog posts with optional filters: locale, tag, published/draft, and search.",
    inputSchema: {
      type: "object",
      properties: {
        locale: { type: "string", description: "Filter by locale (e.g. en)" },
        tag: { type: "string", description: "Filter by tag slug or name" },
        published: {
          type: "boolean",
          description: "true = published only, false = drafts only",
        },
        search: {
          type: "string",
          description: "Search slug, author, or destinations",
        },
        limit: { type: "number", description: "Max rows (default 50)" },
      },
    },
  },
  {
    name: "get_blog_post",
    description: "Get a blog post with all locale/i18n fields and tag ids.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number", description: "Blog post id" },
        slug: {
          type: "string",
          description: "Blog post slug (alternative to id)",
        },
      },
    },
  },
  {
    name: "list_tags",
    description: "List all blog tags.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "get_country",
    description:
      "Read-only: get a country and its i18n rows by ISO alpha-2 code.",
    inputSchema: {
      type: "object",
      properties: {
        code: {
          type: "string",
          description: "ISO 3166-1 alpha-2 country code",
        },
      },
      required: ["code"],
    },
  },
  {
    name: "get_visa_type",
    description: "Read-only: get a visa type and its i18n rows by id.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number", description: "Visa type id" },
      },
      required: ["id"],
    },
  },
  {
    name: "create_blog_draft",
    description:
      "Create a blog post as an unpublished draft (isPublished forced false). Does not go live.",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string" },
        author: { type: "string" },
        destinations: { type: "string" },
        passports: { type: "string" },
        image: { type: "string" },
        publishedAt: {
          type: "string",
          description: "ISO date string; defaults to now",
        },
        i18n: {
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
        },
        tagIds: { type: "array", items: { type: "number" } },
      },
      required: ["slug", "author", "i18n"],
    },
  },
  {
    name: "update_blog_draft",
    description:
      "Update an unpublished draft only. Published posts must use propose_change_to_published_post.",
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
        i18n: {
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
        },
        tagIds: { type: "array", items: { type: "number" } },
      },
      required: ["id"],
    },
  },
  {
    name: "propose_change_to_published_post",
    description:
      "Store a pending revision for a published post. Does NOT modify the live row.",
    inputSchema: {
      type: "object",
      properties: {
        postId: { type: "number" },
        locale: { type: "string" },
        changes: {
          type: "object",
          description:
            "Map of field name to proposed value (title, description, content, metaKeywords, slug, author, destinations, passports, image).",
        },
        reason: { type: "string" },
      },
      required: ["postId", "changes"],
    },
  },
  {
    name: "publish_post",
    description:
      "Publisher machine only. Publish a draft (isPublished=true) or apply pending revision(s) to a published post. Requires approved_by for audit.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number", description: "Blog post id" },
        approved_by: {
          type: "string",
          description:
            'Free-text approver name (e.g. "Alaa") recorded in the audit log',
        },
        locale: {
          type: "string",
          description:
            "When applying revisions: only pending revisions for this locale (omit for all locales / post-level).",
        },
        revisionId: {
          type: "number",
          description: "Optional specific pending revision id to apply",
        },
      },
      required: ["id", "approved_by"],
    },
  },
  {
    name: "unpublish_post",
    description:
      "Publisher machine only. Set isPublished=false (rollback). Does not delete. Requires approved_by for audit.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number", description: "Blog post id" },
        approved_by: {
          type: "string",
          description:
            'Free-text approver name (e.g. "Alaa") recorded in the audit log',
        },
      },
      required: ["id", "approved_by"],
    },
  },

  {
    name: "propose_change_to_country",
    description:
      "Publisher only. Store a pending country revision (content/i18n). Does NOT change the live row.",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string", description: "ISO 3166-1 alpha-2" },
        locale: { type: "string" },
        changes: {
          type: "object",
          description:
            "continent, region, heroImage, isActive, and/or i18n fields name, name_long, about",
        },
        reason: { type: "string" },
      },
      required: ["code", "changes"],
    },
  },
  {
    name: "propose_change_to_visa_type",
    description:
      "Publisher only. Store a pending visa-type revision. Does NOT change the live row.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        locale: { type: "string" },
        changes: {
          type: "object",
          description:
            "fees, processingTime, duration/validity, maxStay, requirements, documents, sourceUrl(s), checkedAt, i18n name/description, etc.",
        },
        reason: { type: "string" },
      },
      required: ["id", "changes"],
    },
  },
  {
    name: "create_visa_type_draft",
    description:
      "Publisher only. Create an inactive (unpublished) visa-type draft. No create-country / delete.",
    inputSchema: {
      type: "object",
      properties: {
        destinationCode: { type: "string" },
        type: { type: "string" },
        duration: { type: "number" },
        validity: { type: "number", description: "Alias for duration" },
        maxStay: { type: "number" },
        processingTime: { type: "number" },
        fee: { type: "number" },
        currency: { type: "string" },
        requiresInterview: { type: "boolean" },
        isMultiEntry: { type: "boolean" },
        requirements: { type: "array", items: { type: "string" } },
        documents: { type: "array", items: { type: "string" } },
        i18n: {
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
        },
      },
      required: ["destinationCode", "type", "processingTime", "fee", "i18n"],
    },
  },
  {
    name: "publish_country_revision",
    description:
      "Publisher only. Apply pending country revision(s). Required approved_by.",
    inputSchema: {
      type: "object",
      properties: {
        revisionId: { type: "number" },
        code: { type: "string" },
        locale: { type: "string" },
        approved_by: { type: "string" },
      },
      required: ["approved_by"],
    },
  },
  {
    name: "publish_visa_revision",
    description:
      "Publisher only. Apply pending visa revision(s), or activate an inactive draft. Required approved_by.",
    inputSchema: {
      type: "object",
      properties: {
        revisionId: { type: "number" },
        id: { type: "number" },
        locale: { type: "string" },
        approved_by: { type: "string" },
      },
      required: ["approved_by"],
    },
  },
  {
    name: "rollback_country_revision",
    description:
      "Publisher only. Revert an approved country revision to its before values. Required approved_by.",
    inputSchema: {
      type: "object",
      properties: {
        revisionId: { type: "number" },
        approved_by: { type: "string" },
      },
      required: ["revisionId", "approved_by"],
    },
  },
  {
    name: "rollback_visa_revision",
    description:
      "Publisher only. Revert an approved visa revision to its before values. Required approved_by.",
    inputSchema: {
      type: "object",
      properties: {
        revisionId: { type: "number" },
        approved_by: { type: "string" },
      },
      required: ["revisionId", "approved_by"],
    },
  },
  {
    name: "get_preview_url",
    description:
      "Return preview / public URL hints for a blog post (drafts are not public until approved).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        slug: { type: "string" },
        locale: { type: "string" },
      },
    },
  },
] as const;
