import { requireAdminAuth } from "@repo/auth/server";
import { getDb } from "@repo/database";

import { createBlogPost, updateBlogPost } from "../blog-posts";
import { bulkCreateEligibility, bulkDeleteEligibility } from "../eligibility";

jest.mock("next/cache", () => ({
  revalidatePath: jest.fn(),
  revalidateTag: jest.fn(),
}));

jest.mock("@repo/auth/server", () => ({
  requireAdminAuth: jest.fn(async () => ({ success: true })),
}));

jest.mock("@repo/utils", () => ({}));

jest.mock("../../lib/public-site-cache", () => ({
  invalidatePublicBlog: jest.fn(),
  invalidatePublicDestinations: jest.fn(),
  invalidatePublicVisaTypes: jest.fn(),
  purgeBlogPostIncrementalCache: jest.fn(),
}));

jest.mock("@repo/database", () => {
  const helpers = jest.requireActual(
    "../../../../../packages/database/src/d1-bound-parameters"
  ) as {
    forEachChunk: (
      values: readonly unknown[],
      task: (chunk: unknown[]) => Promise<unknown>,
      chunkSize?: number
    ) => Promise<void>;
    rowsPerD1Statement: (boundParametersPerRow: number) => number;
  };

  return new Proxy(
    {
      __esModule: true,
      getDb: jest.fn(),
      forEachChunk: helpers.forEachChunk,
      rowsPerD1Statement: helpers.rowsPerD1Statement,
      inArray: (_column: unknown, values: unknown) => ({ vals: values }),
    },
    {
      get(target: Record<string, unknown>, prop: string) {
        return prop in target ? target[prop] : jest.fn();
      },
    }
  );
});

const mockedGetDb = getDb as jest.Mock;
const mockedRequireAdminAuth = requireAdminAuth as jest.Mock;

const inserted: unknown[] = [];
const updatedIdBatches: unknown[][] = [];

function installDb(): void {
  inserted.length = 0;
  updatedIdBatches.length = 0;
  mockedGetDb.mockReturnValue({
    insert: () => ({
      values: (rows: unknown) => {
        inserted.push(rows);
        return {
          returning: async () => [{ id: 7 }],
        };
      },
    }),
    update: () => ({
      set: () => ({
        where: async (clause: { vals?: unknown[] }) => {
          if (Array.isArray(clause?.vals)) {
            updatedIdBatches.push(clause.vals);
          }
        },
      }),
    }),
    delete: () => ({
      where: async () => undefined,
    }),
  });
}

describe("admin writes stay inside the D1 parameter budget", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedRequireAdminAuth.mockResolvedValue({ success: true });
    installDb();
  });

  it("inserts blog post tags in batches of 40", async () => {
    const tagIds = Array.from({ length: 45 }, (_, index) => index + 1);
    const input = {
      slug: "chunked-tags",
      author: "Author",
      publishedAt: new Date("2026-01-01"),
      i18n: [{ locale: "en", title: "T", description: "D", content: "C" }],
      tagIds,
    };

    await expect(createBlogPost(input)).resolves.toEqual({ success: true });
    await expect(updateBlogPost({ ...input, id: 7 })).resolves.toEqual({
      success: true,
    });

    const tagBatches = inserted.filter(
      (rows): rows is { tagId: number }[] =>
        Array.isArray(rows) &&
        rows.length > 0 &&
        typeof rows[0] === "object" &&
        rows[0] !== null &&
        "tagId" in rows[0]
    );

    expect(tagBatches.map(batch => batch.length)).toEqual([40, 5, 40, 5]);
  });

  it("inserts eligibility rows 13 at a time and deletes ids in chunks of 80", async () => {
    const passportCodes = Array.from({ length: 20 }, (_, index) => `p${index}`);

    await expect(
      bulkCreateEligibility({
        destinationCode: "ae",
        passportCodes,
        visaTypeId: 3,
        eligibilityStatus: "visa_free",
      })
    ).resolves.toEqual({ success: true, created: 20 });

    const eligibilityBatches = inserted.filter(
      (rows): rows is { passportCode: string }[] =>
        Array.isArray(rows) &&
        rows.length > 0 &&
        typeof rows[0] === "object" &&
        rows[0] !== null &&
        "passportCode" in rows[0]
    );

    expect(eligibilityBatches.map(batch => batch.length)).toEqual([13, 7]);
    expect(eligibilityBatches[0]?.[0]?.passportCode).toBe("P0");

    await expect(bulkDeleteEligibility([])).resolves.toEqual({ success: true });
    expect(updatedIdBatches).toEqual([]);

    const ids = Array.from({ length: 90 }, (_, index) => index + 1);
    await expect(bulkDeleteEligibility(ids)).resolves.toEqual({
      success: true,
    });
    expect(updatedIdBatches).toEqual([ids.slice(0, 80), ids.slice(80)]);
  });
});
