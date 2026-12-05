/**
 * @jest-environment node
 */
import { logMcpAudit } from "../audit";
import { callMcpTool } from "../tools";

const insertValues = jest.fn();
const updateSet = jest.fn();

const chain: Record<string, unknown> = {};

function resetChain(selectResult: unknown = []): void {
  for (const key of Object.keys(chain)) {
    chain[key] = undefined;
  }
  Object.assign(chain, {
    from: () => chain,
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    values: (...args: unknown[]) => {
      insertValues(...args);
      return chain;
    },
    returning: () => Promise.resolve([{ id: 99 }]),
    set: (...args: unknown[]) => {
      updateSet(...args);
      return chain;
    },
  });

  (chain as { then: unknown }).then = (
    onfulfilled?: ((v: unknown) => unknown) | null
  ) => Promise.resolve(selectResult).then(onfulfilled);
}

jest.mock("@repo/database", () => {
  const table = (): Record<string, unknown> =>
    new Proxy(
      {},
      {
        get: (_t, prop) => String(prop),
      }
    );

  return new Proxy(
    {
      __esModule: true,
      getDb: () => ({
        select: () => chain,
        insert: () => chain,
        update: () => chain,
        delete: () => chain,
      }),
      and: (...args: unknown[]) => args,
      or: (...args: unknown[]) => args,
      eq: (a: unknown, b: unknown) => [a, b],
      like: (a: unknown, b: unknown) => [a, b],
      isNull: (a: unknown) => a,
      inArray: (a: unknown, b: unknown) => [a, b],
      exists: (a: unknown) => a,
    },
    {
      get(target: Record<string, unknown>, prop: string) {
        if (prop in target) return target[prop];
        return table();
      },
    }
  );
});

jest.mock("../audit", () => ({
  logMcpAudit: jest.fn(),
}));

const invalidatePublicBlog = jest.fn();
jest.mock("../../public-site-cache", () => ({
  invalidatePublicBlog: (...args: unknown[]) => invalidatePublicBlog(...args),
  invalidatePublicDestinations: jest.fn(),
  invalidatePublicVisaTypes: jest.fn(),
}));

describe("MCP tool handlers", () => {
  const ctx = { machineId: "mch_publisher" };
  const prevPublisher = process.env.MCP_PUBLISHER_MACHINE_IDS;
  const prevAllow = process.env.MCP_ALLOWED_MACHINE_IDS;

  beforeEach(() => {
    jest.clearAllMocks();
    resetChain();
    process.env.MCP_PUBLISHER_MACHINE_IDS = "mch_publisher";
    process.env.MCP_ALLOWED_MACHINE_IDS = "";
  });

  afterEach(() => {
    process.env.MCP_PUBLISHER_MACHINE_IDS = prevPublisher;
    process.env.MCP_ALLOWED_MACHINE_IDS = prevAllow;
  });

  it("create_blog_draft always forces isPublished false", async () => {
    chain.returning = () => Promise.resolve([{ id: 99 }]);

    const result = await callMcpTool(
      "create_blog_draft",
      {
        slug: "secret-draft",
        author: "Agent",
        isPublished: true,
        i18n: [
          {
            locale: "en",
            title: "T",
            description: "D",
            content: "C",
          },
        ],
      },
      ctx
    );

    expect(result.ok).toBe(true);
    expect(insertValues).toHaveBeenCalled();
    const inserted = insertValues.mock.calls[0][0] as {
      isPublished: boolean;
      slug: string;
    };
    expect(inserted.isPublished).toBe(false);
    expect(inserted.slug).toBe("secret-draft");
    expect(result.data).toMatchObject({ isPublished: false, id: 99 });
  });

  it("create_blog_draft validates required fields", async () => {
    const result = await callMcpTool("create_blog_draft", { slug: "x" }, ctx);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/required/i);
  });

  it("propose_change_to_published_post inserts a pending revision without updating the live post", async () => {
    let selectCount = 0;
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => {
      selectCount += 1;
      const value =
        selectCount === 1
          ? [
              {
                id: 7,
                slug: "live-post",
                isPublished: true,
                deletedAt: null,
                author: "Editor",
                destinations: null,
                passports: null,
                image: null,
              },
            ]
          : [
              {
                id: 70,
                postId: 7,
                locale: "en",
                title: "Old title",
                description: "d",
                content: "c",
                metaKeywords: null,
              },
            ];
      return Promise.resolve(value).then(onfulfilled);
    };

    chain.returning = () => Promise.resolve([{ id: 5 }]);

    const result = await callMcpTool(
      "propose_change_to_published_post",
      {
        postId: 7,
        locale: "en",
        changes: { title: "New title" },
        reason: "SEO",
      },
      ctx
    );

    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({
      liveUnchanged: true,
      status: "pending",
      postId: 7,
    });
    expect(insertValues).toHaveBeenCalled();
    const revision = insertValues.mock.calls[0][0] as {
      postId: number;
      status: string;
      fieldDiffs: string;
      authorMachineId: string;
    };
    expect(revision.postId).toBe(7);
    expect(revision.status).toBe("pending");
    expect(revision.authorMachineId).toBe("mch_publisher");
    expect(JSON.parse(revision.fieldDiffs)).toMatchObject({
      title: { after: "New title" },
    });
    expect(updateSet).not.toHaveBeenCalled();
  });

  it("propose_change_to_published_post rejects drafts", async () => {
    resetChain([
      {
        id: 8,
        slug: "draft",
        isPublished: false,
        deletedAt: null,
      },
    ]);

    const result = await callMcpTool(
      "propose_change_to_published_post",
      { postId: 8, changes: { title: "x" } },
      ctx
    );
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/update_blog_draft/);
  });

  it("update_blog_draft rejects published posts", async () => {
    resetChain([
      {
        id: 3,
        isPublished: true,
        deletedAt: null,
        slug: "x",
        author: "a",
        destinations: null,
        passports: null,
        image: null,
        publishedAt: new Date(),
      },
    ]);

    const result = await callMcpTool(
      "update_blog_draft",
      { id: 3, title: "nope" },
      ctx
    );

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/propose_change_to_published_post/);
    expect(updateSet).not.toHaveBeenCalled();
  });

  it("update_blog_draft updates unpublished posts and keeps isPublished false", async () => {
    resetChain([
      {
        id: 4,
        isPublished: false,
        deletedAt: null,
        slug: "draft",
        author: "a",
        destinations: null,
        passports: null,
        image: null,
        publishedAt: new Date("2026-01-01"),
      },
    ]);

    const result = await callMcpTool(
      "update_blog_draft",
      {
        id: 4,
        author: "b",
        i18n: [{ locale: "en", title: "T", description: "D", content: "C" }],
        tagIds: [1],
      },
      ctx
    );

    expect(result.ok).toBe(true);
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ isPublished: false, author: "b" })
    );
  });

  it("list_tags returns rows", async () => {
    resetChain([{ id: 1, name: "visa", slug: "visa" }]);
    const result = await callMcpTool("list_tags", {}, ctx);
    expect(result.ok).toBe(true);
    expect(result.data).toEqual([{ id: 1, name: "visa", slug: "visa" }]);
  });

  it("get_country and get_visa_type validate args and return data", async () => {
    resetChain([]);
    expect((await callMcpTool("get_country", {}, ctx)).ok).toBe(false);
    expect((await callMcpTool("get_visa_type", {}, ctx)).ok).toBe(false);

    let n = 0;
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => {
      n += 1;
      const value =
        n === 1
          ? [{ code: "JP", continent: "Asia" }]
          : [{ locale: "en", name: "Japan" }];
      return Promise.resolve(value).then(onfulfilled);
    };
    const country = await callMcpTool("get_country", { code: "jp" }, ctx);
    expect(country.ok).toBe(true);

    n = 0;
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => {
      n += 1;
      const value =
        n === 1
          ? [{ id: 2, type: "tourist", destinationCode: "JP" }]
          : [{ locale: "en", name: "Tourist" }];
      return Promise.resolve(value).then(onfulfilled);
    };
    const visa = await callMcpTool("get_visa_type", { id: 2 }, ctx);
    expect(visa.ok).toBe(true);
  });

  it("get_blog_post and get_preview_url work for drafts", async () => {
    let n = 0;
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => {
      n += 1;
      if (n === 1) {
        return Promise.resolve([
          {
            id: 10,
            slug: "draft-slug",
            isPublished: false,
            deletedAt: null,
          },
        ]).then(onfulfilled);
      }
      return Promise.resolve([]).then(onfulfilled);
    };

    const post = await callMcpTool("get_blog_post", { id: 10 }, ctx);
    expect(post.ok).toBe(true);

    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) =>
      Promise.resolve([
        {
          id: 10,
          slug: "draft-slug",
          isPublished: false,
        },
      ]).then(onfulfilled);

    const preview = await callMcpTool(
      "get_preview_url",
      { slug: "draft-slug", locale: "en" },
      ctx
    );
    expect(preview.ok).toBe(true);
    expect(preview.data).toMatchObject({ isPublished: false });
  });

  it("list_blog_posts returns posts", async () => {
    resetChain([{ id: 1, slug: "a", isPublished: false, deletedAt: null }]);
    const result = await callMcpTool(
      "list_blog_posts",
      { published: false, search: "a" },
      ctx
    );
    expect(result.ok).toBe(true);
  });

  it("rejects unknown tools", async () => {
    const result = await callMcpTool("delete_blog_post", {}, ctx);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/not found/);
  });

  it("publish_post rejects non-publisher machines", async () => {
    const result = await callMcpTool(
      "publish_post",
      { id: 1, approved_by: "Alaa" },
      { machineId: "mch_other" }
    );
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/Publisher/i);
  });

  it("publish_post requires approved_by", async () => {
    const result = await callMcpTool("publish_post", { id: 1 }, ctx);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/approved_by/i);
  });

  it("publish_post publishes a draft and audits approved_by", async () => {
    resetChain([
      {
        id: 42,
        slug: "draft-post",
        isPublished: false,
        deletedAt: null,
      },
    ]);
    chain.returning = () => Promise.resolve([{ id: 42 }]);

    const result = await callMcpTool(
      "publish_post",
      { id: 42, approved_by: "Alaa" },
      ctx
    );

    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({
      path: "draft_to_published",
      isPublished: true,
      approvedBy: "Alaa",
      machineId: "mch_publisher",
    });
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ isPublished: true })
    );
    expect(invalidatePublicBlog).toHaveBeenCalled();
    expect(logMcpAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tool: "publish_post",
        actor: "mch_publisher",
        approvedBy: "Alaa",
        result: "ok",
      })
    );
  });

  it("publish_post applies a pending revision to a published post", async () => {
    let selectCount = 0;
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => {
      selectCount += 1;
      if (selectCount === 1) {
        return Promise.resolve([
          {
            id: 7,
            slug: "live",
            isPublished: true,
            deletedAt: null,
          },
        ]).then(onfulfilled);
      }
      if (selectCount === 2) {
        return Promise.resolve([
          {
            id: 55,
            postId: 7,
            locale: "en",
            status: "pending",
            fieldDiffs: JSON.stringify({
              title: { before: "Old", after: "New" },
            }),
          },
        ]).then(onfulfilled);
      }
      // validate + refresh + apply i18n lookups
      return Promise.resolve([
        {
          id: 7,
          slug: "live",
          isPublished: true,
          deletedAt: null,
          title: "Old",
          description: "d",
          content: "c",
          metaKeywords: null,
          postId: 7,
          locale: "en",
        },
      ]).then(onfulfilled);
    };
    chain.returning = () => Promise.resolve([{ id: 55 }]);

    const result = await callMcpTool(
      "publish_post",
      { id: 7, approved_by: "Alaa", locale: "en" },
      ctx
    );

    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({
      path: "pending_revision_applied",
      appliedRevisionIds: [55],
      approvedBy: "Alaa",
    });
    expect(updateSet).toHaveBeenCalled();
    expect(invalidatePublicBlog).toHaveBeenCalled();
    expect(logMcpAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tool: "publish_post",
        approvedBy: "Alaa",
        result: "ok",
      })
    );
  });

  it("unpublish_post sets isPublished false, invalidates public cache, and audits", async () => {
    resetChain([
      {
        id: 9,
        slug: "live-post",
        isPublished: true,
        deletedAt: null,
      },
    ]);
    chain.returning = () => Promise.resolve([{ id: 9 }]);

    const result = await callMcpTool(
      "unpublish_post",
      { id: 9, approved_by: "Alaa" },
      ctx
    );

    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({
      isPublished: false,
      approvedBy: "Alaa",
      machineId: "mch_publisher",
    });
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ isPublished: false })
    );
    expect(invalidatePublicBlog).toHaveBeenCalledTimes(1);
    expect(logMcpAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tool: "unpublish_post",
        approvedBy: "Alaa",
        result: "ok",
      })
    );
  });

  it("propose_change_to_published_post rejects unsupported fields", async () => {
    resetChain([
      {
        id: 3,
        slug: "live",
        isPublished: true,
        deletedAt: null,
        author: "a",
        destinations: null,
        passports: null,
        image: null,
      },
    ]);

    const result = await callMcpTool(
      "propose_change_to_published_post",
      { postId: 3, changes: { publishedAt: "2020-01-01" } },
      ctx
    );
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/Unsupported change fields.*publishedAt/i);
  });
});
