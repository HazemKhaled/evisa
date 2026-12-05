/**
 * @jest-environment node
 */
import { callMcpTool } from "../tools";

const insertValues = jest.fn();
const updateSet = jest.fn();

const chain: Record<string, unknown> = {};

function resetChain(): void {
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
  ) => Promise.resolve([]).then(onfulfilled);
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

describe("MCP tool handlers", () => {
  const ctx = { machineId: "mch_publisher" };

  beforeEach(() => {
    jest.clearAllMocks();
    resetChain();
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
          : [];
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

  it("update_blog_draft rejects published posts", async () => {
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) =>
      Promise.resolve([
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
      ]).then(onfulfilled);

    const result = await callMcpTool(
      "update_blog_draft",
      { id: 3, title: "nope" },
      ctx
    );

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/propose_change_to_published_post/);
    expect(updateSet).not.toHaveBeenCalled();
  });
});
