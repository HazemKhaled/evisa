import * as dbConnection from "@repo/database";

import { getTagDisplayName } from "../blog-service";

jest.mock("@repo/database", () => jest.requireActual("@repo/database"));

const mockDbConnection = dbConnection as jest.Mocked<typeof dbConnection>;

function createMockQuery<T>(data: T) {
  const mockQuery = Promise.resolve(data);
  Object.assign(mockQuery, {
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
  });
  return mockQuery as Promise<T> & {
    from: jest.Mock;
    where: jest.Mock;
    limit: jest.Mock;
  };
}

describe("getTagDisplayName", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns the stored name for a slug", async () => {
    const mockQuery = createMockQuery([{ name: "Indian Passport" }]);
    mockDbConnection.getDb.mockReturnValue({
      select: jest.fn().mockReturnValue(mockQuery),
    } as unknown as ReturnType<typeof mockDbConnection.getDb>);

    await expect(getTagDisplayName("indian-passport")).resolves.toBe(
      "Indian Passport"
    );
    expect(mockQuery.limit).toHaveBeenCalledWith(1);
  });

  it("returns null when no row carries the slug", async () => {
    const mockQuery = createMockQuery([]);
    mockDbConnection.getDb.mockReturnValue({
      select: jest.fn().mockReturnValue(mockQuery),
    } as unknown as ReturnType<typeof mockDbConnection.getDb>);

    await expect(getTagDisplayName("missing-tag")).resolves.toBeNull();
  });

  it("rejects when the database throws", async () => {
    mockDbConnection.getDb.mockImplementation(() => {
      throw new Error("Database connection failed");
    });

    await expect(getTagDisplayName("visa")).rejects.toThrow(
      "Database connection failed"
    );
  });
});
