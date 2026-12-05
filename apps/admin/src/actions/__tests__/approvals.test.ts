/**
 * @jest-environment node
 */
import {
  approveDraft,
  approveRevision,
  getPendingApprovals,
  rejectDraft,
  rejectRevision,
} from "../approvals";

const requireAdminAuth = jest.fn();

jest.mock("@repo/auth/server", () => ({
  requireAdminAuth: (...args: unknown[]) => requireAdminAuth(...args),
}));

jest.mock("next/cache", () => ({
  revalidatePath: jest.fn(),
}));

jest.mock("../../lib/public-site-cache", () => ({
  invalidatePublicBlog: jest.fn(),
}));

const updateSet = jest.fn();

const chain: Record<string, unknown> = {
  from: () => chain,
  where: () => chain,
  limit: () => chain,
  orderBy: () => chain,
  set: (...args: unknown[]) => {
    updateSet(...args);
    return chain;
  },
  values: () => chain,
  returning: () => Promise.resolve([{ id: 1 }]),
};

(chain as { then: unknown }).then = (
  onfulfilled?: ((v: unknown) => unknown) | null
) => Promise.resolve([]).then(onfulfilled);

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
        update: () => chain,
        insert: () => chain,
      }),
      and: (...a: unknown[]) => a,
      eq: (a: unknown, b: unknown) => [a, b],
      isNull: (a: unknown) => a,
      inArray: (a: unknown, b: unknown) => [a, b],
    },
    {
      get(target: Record<string, unknown>, prop: string) {
        if (prop in target) return target[prop];
        return table();
      },
    }
  );
});

describe("approvals actions require human session", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => Promise.resolve([]).then(onfulfilled);
  });

  it.each([
    ["approveDraft", () => approveDraft(1)],
    ["rejectDraft", () => rejectDraft(1)],
    ["approveRevision", () => approveRevision(1)],
    ["rejectRevision", () => rejectRevision(1)],
  ])("%s fails without a human session", async (_name, invoke) => {
    requireAdminAuth.mockResolvedValue({
      success: false,
      error: "Unauthorized: You must be logged in to perform this action",
    });

    const result = await invoke();
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/Unauthorized|logged in/i);
    expect(updateSet).not.toHaveBeenCalled();
  });

  it("approveDraft publishes when human session is present", async () => {
    requireAdminAuth.mockResolvedValue({
      success: true,
      userId: "user_1",
    });

    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) =>
      Promise.resolve([
        {
          id: 1,
          isPublished: false,
          deletedAt: null,
          slug: "draft",
        },
      ]).then(onfulfilled);

    const result = await approveDraft(1);
    expect(result.success).toBe(true);
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ isPublished: true })
    );
  });

  it("rejectDraft soft-deletes", async () => {
    requireAdminAuth.mockResolvedValue({
      success: true,
      userId: "user_1",
    });

    const result = await rejectDraft(2);
    expect(result.success).toBe(true);
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ deletedAt: expect.any(Date) })
    );
  });

  it("approveRevision applies diffs and marks approved", async () => {
    requireAdminAuth.mockResolvedValue({
      success: true,
      userId: "user_1",
    });

    let n = 0;
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => {
      n += 1;
      if (n === 1) {
        return Promise.resolve([
          {
            id: 9,
            postId: 3,
            locale: "en",
            status: "pending",
            fieldDiffs: JSON.stringify({
              title: { before: "Old", after: "New" },
              slug: { before: "old", after: "new-slug" },
            }),
          },
        ]).then(onfulfilled);
      }
      if (n === 2) {
        return Promise.resolve([
          {
            id: 3,
            slug: "old",
            deletedAt: null,
            isPublished: true,
          },
        ]).then(onfulfilled);
      }
      // existing i18n for validation / apply
      return Promise.resolve([
        {
          id: 100,
          postId: 3,
          locale: "en",
          title: "Old",
          description: "d",
          content: "c",
        },
      ]).then(onfulfilled);
    };
    chain.returning = () => Promise.resolve([{ id: 9 }]);

    const result = await approveRevision(9);
    expect(result.success).toBe(true);
    expect(updateSet).toHaveBeenCalled();
  });

  it("rejectRevision marks rejected", async () => {
    requireAdminAuth.mockResolvedValue({
      success: true,
      userId: "user_1",
    });

    const result = await rejectRevision(4);
    expect(result.success).toBe(true);
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "rejected",
        reviewedByUserId: "user_1",
      })
    );
  });

  it("getPendingApprovals returns empty without auth", async () => {
    requireAdminAuth.mockResolvedValue({
      success: false,
      error: "Unauthorized",
    });
    await expect(getPendingApprovals()).resolves.toEqual({
      drafts: [],
      revisions: [],
    });
  });

  it("getPendingApprovals returns drafts and revisions", async () => {
    requireAdminAuth.mockResolvedValue({
      success: true,
      userId: "user_1",
    });
    let n = 0;
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => {
      n += 1;
      if (n === 1) {
        // draft posts
        return Promise.resolve([
          {
            id: 1,
            slug: "d",
            author: "a",
            publishedAt: new Date(),
            updatedAt: new Date(),
          },
        ]).then(onfulfilled);
      }
      if (n === 2) {
        // batched en titles
        return Promise.resolve([{ postId: 1, title: "Draft title" }]).then(
          onfulfilled
        );
      }
      if (n === 3) {
        // revision rows
        return Promise.resolve([
          {
            id: 5,
            postId: 1,
            locale: "en",
            fieldDiffs: '{"title":{"before":"a","after":"b"}}',
            authorMachineId: "mch",
            reason: null,
            createdAt: new Date(),
            status: "pending",
          },
        ]).then(onfulfilled);
      }
      // batched slugs
      return Promise.resolve([{ id: 1, slug: "d" }]).then(onfulfilled);
    };

    const pending = await getPendingApprovals();
    expect(pending.drafts).toHaveLength(1);
    expect(pending.revisions).toHaveLength(1);
    expect(pending.drafts[0]?.title).toBe("Draft title");
  });
});
