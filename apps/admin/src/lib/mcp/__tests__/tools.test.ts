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
const invalidatePublicDestinations = jest.fn();
const invalidatePublicVisaTypes = jest.fn();
jest.mock("../../public-site-cache", () => ({
  invalidatePublicBlog: (...args: unknown[]) => invalidatePublicBlog(...args),
  invalidatePublicDestinations: (...args: unknown[]) =>
    invalidatePublicDestinations(...args),
  invalidatePublicVisaTypes: (...args: unknown[]) =>
    invalidatePublicVisaTypes(...args),
}));

describe("MCP direct-write tools", () => {
  const ctx = { machineId: "mch_test" };

  beforeEach(() => {
    jest.clearAllMocks();
    resetChain();
  });

  describe("countries", () => {
    it("list_countries returns rows", async () => {
      resetChain([{ code: "JP", continent: "Asia" }]);
      const result = await callMcpTool("list_countries", { limit: 10 }, ctx);
      expect(result.ok).toBe(true);
      expect(result.data).toEqual([{ code: "JP", continent: "Asia" }]);
    });

    it("get_country returns country + i18n", async () => {
      let n = 0;
      (chain as { then: unknown }).then = (
        onfulfilled?: ((v: unknown) => unknown) | null
      ) => {
        n += 1;
        const value =
          n === 1
            ? [{ code: "JP", continent: "Asia", deletedAt: null }]
            : [{ locale: "en", name: "Japan" }];
        return Promise.resolve(value).then(onfulfilled);
      };
      const result = await callMcpTool("get_country", { code: "jp" }, ctx);
      expect(result.ok).toBe(true);
      expect(result.data).toMatchObject({
        country: { code: "JP" },
        i18n: [{ locale: "en", name: "Japan" }],
      });
    });

    it("get_country requires code", async () => {
      const result = await callMcpTool("get_country", {}, ctx);
      expect(result.ok).toBe(false);
    });

    it("create_country writes and invalidates destinations", async () => {
      const result = await callMcpTool(
        "create_country",
        {
          code: "jp",
          continent: "Asia",
          i18n: [{ locale: "en", name: "Japan" }],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(insertValues).toHaveBeenCalled();
      expect(invalidatePublicDestinations).toHaveBeenCalled();
      expect(logMcpAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          tool: "create_country",
          entity: "country",
          id: "JP",
          result: "ok",
        })
      );
    });

    it("update_country patches existing row", async () => {
      resetChain([
        { code: "JP", continent: "Asia", isActive: true, deletedAt: null },
      ]);
      const result = await callMcpTool(
        "update_country",
        {
          code: "JP",
          continent: "Asia",
          isActive: false,
          i18n: [{ locale: "en", name: "Japan" }],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalled();
      expect(invalidatePublicDestinations).toHaveBeenCalled();
    });

    it("update_country 404s when missing", async () => {
      resetChain([]);
      const result = await callMcpTool(
        "update_country",
        { code: "ZZ", continent: "X" },
        ctx
      );
      expect(result.ok).toBe(false);
    });
  });

  describe("visa types", () => {
    it("list_visa_types returns rows", async () => {
      resetChain([{ id: 1, type: "tourist" }]);
      const result = await callMcpTool(
        "list_visa_types",
        { destinationCode: "JP" },
        ctx
      );
      expect(result.ok).toBe(true);
    });

    it("get_visa_type returns visa + i18n", async () => {
      let n = 0;
      (chain as { then: unknown }).then = (
        onfulfilled?: ((v: unknown) => unknown) | null
      ) => {
        n += 1;
        const value =
          n === 1
            ? [{ id: 7, type: "tourist", deletedAt: null }]
            : [{ locale: "en", name: "Tourist" }];
        return Promise.resolve(value).then(onfulfilled);
      };
      const result = await callMcpTool("get_visa_type", { id: 7 }, ctx);
      expect(result.ok).toBe(true);
      expect(result.data).toMatchObject({ visaType: { id: 7 } });
    });

    it("create_visa_type requires fee and duration", async () => {
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "JP",
          type: "tourist",
          i18n: [{ locale: "en", name: "Tourist" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/duration|fee|processingTime/i);
    });

    it("create_visa_type succeeds", async () => {
      chain.returning = () => Promise.resolve([{ id: 12 }]);
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "JP",
          type: "tourist",
          duration: 90,
          processingTime: 5,
          fee: 100,
          i18n: [{ locale: "en", name: "Tourist" }],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(invalidatePublicVisaTypes).toHaveBeenCalled();
      expect(logMcpAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          tool: "create_visa_type",
          entity: "visa_type",
          id: 12,
        })
      );
    });

    it("update_visa_type patches fee", async () => {
      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_visa_type",
        { id: 12, fee: 150 },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({ fee: 150 })
      );
      expect(invalidatePublicVisaTypes).toHaveBeenCalled();
    });
  });

  describe("eligibility", () => {
    it("list_eligibility returns rows", async () => {
      resetChain([{ id: 1, passportCode: "US" }]);
      const result = await callMcpTool(
        "list_eligibility",
        { destinationCode: "JP" },
        ctx
      );
      expect(result.ok).toBe(true);
    });

    it("create_eligibility requires fields", async () => {
      const result = await callMcpTool(
        "create_eligibility",
        { destinationCode: "JP" },
        ctx
      );
      expect(result.ok).toBe(false);
    });

    it("create_eligibility succeeds", async () => {
      chain.returning = () => Promise.resolve([{ id: 33 }]);
      const result = await callMcpTool(
        "create_eligibility",
        {
          destinationCode: "JP",
          passportCode: "US",
          visaTypeId: 1,
          eligibilityStatus: "visa_required",
          i18n: [{ locale: "en", notes: "Apply online" }],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(logMcpAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          tool: "create_eligibility",
          entity: "eligibility",
          id: 33,
        })
      );
    });

    it("update_eligibility patches status", async () => {
      resetChain([
        {
          id: 33,
          destinationCode: "JP",
          passportCode: "US",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_eligibility",
        { id: 33, eligibilityStatus: "visa_free" },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalled();
    });

    it("get_eligibility returns row", async () => {
      let n = 0;
      (chain as { then: unknown }).then = (
        onfulfilled?: ((v: unknown) => unknown) | null
      ) => {
        n += 1;
        const value =
          n === 1
            ? [{ id: 33, passportCode: "US", deletedAt: null }]
            : [{ locale: "en", notes: "n" }];
        return Promise.resolve(value).then(onfulfilled);
      };
      const result = await callMcpTool("get_eligibility", { id: 33 }, ctx);
      expect(result.ok).toBe(true);
    });
  });

  describe("blog posts", () => {
    it("create_blog_post inserts immediately and audits", async () => {
      chain.returning = () => Promise.resolve([{ id: 99 }]);

      const result = await callMcpTool(
        "create_blog_post",
        {
          slug: "hello",
          author: "Agent",
          isPublished: true,
          tagIds: [1, 2],
          i18n: [
            {
              locale: "en",
              title: "Hello",
              description: "d",
              content: "c",
            },
          ],
        },
        ctx
      );

      expect(result.ok).toBe(true);
      expect(insertValues).toHaveBeenCalled();
      expect(invalidatePublicBlog).toHaveBeenCalled();
      expect(logMcpAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          actor: "mch_test",
          tool: "create_blog_post",
          entity: "blog_post",
          id: 99,
          result: "ok",
        })
      );
    });

    it("create_blog_post validates i18n", async () => {
      const result = await callMcpTool(
        "create_blog_post",
        { slug: "x", author: "a" },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/i18n/i);
    });

    it("list_blog_posts supports published filter", async () => {
      resetChain([{ id: 1, slug: "a", isPublished: true }]);
      const result = await callMcpTool(
        "list_blog_posts",
        { published: true, search: "a" },
        ctx
      );
      expect(result.ok).toBe(true);
    });

    it("get_blog_post by slug", async () => {
      let n = 0;
      (chain as { then: unknown }).then = (
        onfulfilled?: ((v: unknown) => unknown) | null
      ) => {
        n += 1;
        if (n === 1) {
          return Promise.resolve([
            { id: 5, slug: "hello", deletedAt: null },
          ]).then(onfulfilled);
        }
        if (n === 2) {
          return Promise.resolve([
            { locale: "en", title: "Hello", description: "d", content: "c" },
          ]).then(onfulfilled);
        }
        return Promise.resolve([{ tagId: 1 }]).then(onfulfilled);
      };
      const result = await callMcpTool("get_blog_post", { slug: "hello" }, ctx);
      expect(result.ok).toBe(true);
      expect(result.data).toMatchObject({ tagIds: [1] });
    });

    it("update_blog_post patches fields", async () => {
      resetChain([
        {
          id: 5,
          slug: "hello",
          author: "A",
          publishedAt: new Date(),
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_blog_post",
        {
          id: 5,
          author: "B",
          i18n: [
            {
              locale: "en",
              title: "Hi",
              description: "d",
              content: "c",
            },
          ],
          tagIds: [3],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(invalidatePublicBlog).toHaveBeenCalled();
    });

    it("publish_blog_post sets isPublished true", async () => {
      chain.returning = () => Promise.resolve([{ id: 9 }]);
      const result = await callMcpTool("publish_blog_post", { id: 9 }, ctx);
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({ isPublished: true })
      );
      expect(invalidatePublicBlog).toHaveBeenCalled();
    });

    it("unpublish_blog_post invalidates public cache", async () => {
      chain.returning = () => Promise.resolve([{ id: 9 }]);
      const result = await callMcpTool("unpublish_blog_post", { id: 9 }, ctx);
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({ isPublished: false })
      );
      expect(invalidatePublicBlog).toHaveBeenCalledTimes(1);
    });
  });

  describe("tags", () => {
    it("list_tags returns rows", async () => {
      resetChain([{ id: 1, name: "News", slug: "news" }]);
      const result = await callMcpTool("list_tags", {}, ctx);
      expect(result.ok).toBe(true);
    });

    it("get_tag by slug", async () => {
      resetChain([{ id: 1, name: "News", slug: "news" }]);
      const result = await callMcpTool("get_tag", { slug: "news" }, ctx);
      expect(result.ok).toBe(true);
    });

    it("create_tag requires name and slug", async () => {
      const result = await callMcpTool("create_tag", { name: "News" }, ctx);
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/slug/i);
    });

    it("create_tag succeeds", async () => {
      chain.returning = () => Promise.resolve([{ id: 4 }]);
      const result = await callMcpTool(
        "create_tag",
        { name: "News", slug: "news" },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(invalidatePublicBlog).toHaveBeenCalled();
    });

    it("update_tag patches name", async () => {
      resetChain([{ id: 4, name: "News", slug: "news" }]);
      const result = await callMcpTool(
        "update_tag",
        { id: 4, name: "Updates" },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalled();
    });
  });

  it("rejects unknown tools", async () => {
    const result = await callMcpTool("delete_blog_post", { id: 1 }, ctx);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/not found/i);
  });
});
