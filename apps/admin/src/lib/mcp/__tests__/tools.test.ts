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

describe("MCP direct-write tools", () => {
  const ctx = { machineId: "mch_test" };

  beforeEach(() => {
    jest.clearAllMocks();
    resetChain();
  });

  it("create_blog_post inserts immediately and audits", async () => {
    chain.returning = () => Promise.resolve([{ id: 99 }]);

    const result = await callMcpTool(
      "create_blog_post",
      {
        slug: "hello",
        author: "Agent",
        isPublished: true,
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

  it("unpublish_blog_post invalidates public cache", async () => {
    chain.returning = () => Promise.resolve([{ id: 9 }]);

    const result = await callMcpTool("unpublish_blog_post", { id: 9 }, ctx);

    expect(result.ok).toBe(true);
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ isPublished: false })
    );
    expect(invalidatePublicBlog).toHaveBeenCalledTimes(1);
    expect(logMcpAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tool: "unpublish_blog_post",
        entity: "blog_post",
        id: 9,
        result: "ok",
      })
    );
  });

  it("create_country writes immediately", async () => {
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
    expect(logMcpAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tool: "create_country",
        entity: "country",
        id: "JP",
        result: "ok",
      })
    );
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

  it("create_tag requires name and slug", async () => {
    const result = await callMcpTool("create_tag", { name: "News" }, ctx);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/slug/i);
  });

  it("rejects unknown tools", async () => {
    const result = await callMcpTool("delete_blog_post", { id: 1 }, ctx);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/not found/i);
  });
});
