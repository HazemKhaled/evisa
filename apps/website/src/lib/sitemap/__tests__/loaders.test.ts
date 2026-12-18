import * as dbConnection from "@repo/database";

import { getBlogPostsForSitemap } from "../loaders";

jest.mock("@repo/database", () => jest.requireActual("@repo/database"));

const mockDbConnection = dbConnection as jest.Mocked<typeof dbConnection>;

function queryChain<T>(rows: T): Promise<T> & Record<string, jest.Mock> {
  const query = Promise.resolve(rows) as Promise<T> & Record<string, jest.Mock>;
  for (const method of ["from", "innerJoin", "where", "orderBy"]) {
    query[method] = jest.fn().mockReturnValue(query);
  }
  return query;
}

describe("getBlogPostsForSitemap", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("loads tags in D1-sized chunks and keeps sitemap fields", async () => {
    const posts = Array.from({ length: 90 }, (_, index) => ({
      id: index + 1,
      slug: `guide-${index + 1}`,
      destinations: index === 0 ? null : "JP, KR",
      publishedAt: new Date("2024-02-01T00:00:00.000Z"),
      updatedAt: index === 0 ? null : new Date("2024-03-01T00:00:00.000Z"),
    }));
    const select = jest
      .fn()
      .mockReturnValueOnce(queryChain(posts))
      .mockReturnValueOnce(
        queryChain([
          { postId: 2, tagSlug: "visa" },
          { postId: 2, tagSlug: "travel" },
        ])
      )
      .mockReturnValue(queryChain([]));
    mockDbConnection.getDb.mockReturnValue({
      select,
    } as unknown as ReturnType<typeof mockDbConnection.getDb>);

    const result = await getBlogPostsForSitemap("en");
    const tagChunks = (mockDbConnection.inArray as jest.Mock).mock.calls.map(
      call => call[1] as number[]
    );

    expect(tagChunks.map(chunk => chunk.length)).toEqual([80, 10]);
    expect(result).toHaveLength(90);
    expect(result[0]).toMatchObject({
      slug: "guide-1",
      destinations: [],
      tags: [],
      lastUpdated: undefined,
    });
    expect(result[1]).toMatchObject({
      slug: "guide-2",
      destinations: ["JP", "KR"],
      tags: ["visa", "travel"],
      publishedAt: "2024-02-01T00:00:00.000Z",
      lastUpdated: "2024-03-01T00:00:00.000Z",
    });
  });
});
