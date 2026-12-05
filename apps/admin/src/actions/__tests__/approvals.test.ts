/**
 * @jest-environment node
 */
import {
  approveDraft,
  approveRevision,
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
});
