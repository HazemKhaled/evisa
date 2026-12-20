import * as dbConnection from "@repo/database";

import { getTagDisplayName } from "../blog-service";

jest.mock("@repo/database", () => jest.requireActual("@repo/database"));

const mockDbConnection = dbConnection as jest.Mocked<typeof dbConnection>;

function createMockQuery<T>(data: T) {
  const mockQuery = Promise.resolve(data);
  Object.assign(mockQuery, {
    from: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
  });
  return mockQuery as Promise<T> & {
    from: jest.Mock;
    leftJoin: jest.Mock;
    where: jest.Mock;
    limit: jest.Mock;
  };
}

describe("getTagDisplayName", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns the locale's own name for a slug", async () => {
    const mockQuery = createMockQuery([
      { name: "Indian Passport", localizedName: "جواز هندي" },
    ]);
    mockDbConnection.getDb.mockReturnValue({
      select: jest.fn().mockReturnValue(mockQuery),
    } as unknown as ReturnType<typeof mockDbConnection.getDb>);

    await expect(getTagDisplayName("indian-passport", "ar")).resolves.toBe(
      "جواز هندي"
    );
    expect(mockQuery.leftJoin).toHaveBeenCalled();
    expect(mockQuery.limit).toHaveBeenCalledWith(1);
  });

  it("falls back to the stored name when the locale has no row", async () => {
    const mockQuery = createMockQuery([
      { name: "Indian Passport", localizedName: null },
    ]);
    mockDbConnection.getDb.mockReturnValue({
      select: jest.fn().mockReturnValue(mockQuery),
    } as unknown as ReturnType<typeof mockDbConnection.getDb>);

    await expect(getTagDisplayName("indian-passport", "fr")).resolves.toBe(
      "Indian Passport"
    );
  });

  it("returns null when no row carries the slug", async () => {
    const mockQuery = createMockQuery([]);
    mockDbConnection.getDb.mockReturnValue({
      select: jest.fn().mockReturnValue(mockQuery),
    } as unknown as ReturnType<typeof mockDbConnection.getDb>);

    await expect(getTagDisplayName("missing-tag", "ar")).resolves.toBeNull();
  });

  it("rejects when the database throws", async () => {
    mockDbConnection.getDb.mockImplementation(() => {
      throw new Error("Database connection failed");
    });

    await expect(getTagDisplayName("visa", "ar")).rejects.toThrow(
      "Database connection failed"
    );
  });
});
