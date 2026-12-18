import * as dbConnection from "@repo/database";

import { getIndexableTagsForLocale } from "../blog-service";

jest.mock("@repo/database", () => jest.requireActual("@repo/database"));

const mockDbConnection = dbConnection as jest.Mocked<typeof dbConnection>;

function createMockQuery<T>(data: T) {
  const mockQuery = Promise.resolve(data);
  Object.assign(mockQuery, {
    from: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    having: jest.fn().mockReturnThis(),
  });
  return mockQuery as Promise<T> & {
    from: jest.Mock;
    innerJoin: jest.Mock;
    where: jest.Mock;
    groupBy: jest.Mock;
    having: jest.Mock;
  };
}

describe("getIndexableTagsForLocale", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns the tag slugs the query grouped as indexable", async () => {
    const mockQuery = createMockQuery([
      { tagSlug: "tourist-visa", postCount: 12 },
      { tagSlug: "visa-fees", postCount: 3 },
    ]);
    mockDbConnection.getDb.mockReturnValue({
      select: jest.fn().mockReturnValue(mockQuery),
    } as unknown as ReturnType<typeof mockDbConnection.getDb>);

    await expect(getIndexableTagsForLocale("en")).resolves.toEqual([
      "tourist-visa",
      "visa-fees",
    ]);
  });

  it("returns an empty list when no tag meets the threshold", async () => {
    const mockQuery = createMockQuery([]);
    mockDbConnection.getDb.mockReturnValue({
      select: jest.fn().mockReturnValue(mockQuery),
    } as unknown as ReturnType<typeof mockDbConnection.getDb>);

    await expect(getIndexableTagsForLocale("pt")).resolves.toEqual([]);
  });

  it("rejects when the database throws", async () => {
    mockDbConnection.getDb.mockImplementation(() => {
      throw new Error("Database connection failed");
    });

    await expect(getIndexableTagsForLocale("de")).rejects.toThrow(
      "Database connection failed"
    );
  });
});
