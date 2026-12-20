import * as dbConnection from "@repo/database";

import { getRelatedBlogPostsOptimized } from "../blog-service";

jest.mock("@repo/database", () => jest.requireActual("@repo/database"));

const mockDbConnection = dbConnection as jest.Mocked<typeof dbConnection>;

function queryChain<T>(rows: T): Promise<T> & Record<string, jest.Mock> {
  const query = Promise.resolve(rows) as Promise<T> & Record<string, jest.Mock>;
  for (const method of [
    "from",
    "innerJoin",
    "leftJoin",
    "where",
    "orderBy",
    "limit",
  ]) {
    query[method] = jest.fn().mockReturnValue(query);
  }
  return query;
}

function relatedRow(
  id: number,
  slug: string,
  publishedAt: string
): {
  post: {
    id: number;
    slug: string;
    publishedAt: string;
    author: string;
    destinations: string;
    passports: null;
    image: null;
    isPublished: boolean;
    updatedAt: string;
  };
  i18n: { title: string; description: string; content: string };
} {
  return {
    post: {
      id,
      slug,
      publishedAt,
      author: "Editor",
      destinations: "JP",
      passports: null,
      image: null,
      isPublished: true,
      updatedAt: publishedAt,
    },
    i18n: {
      title: slug,
      description: "A related guide",
      content: "Body",
    },
  };
}

describe("getRelatedBlogPostsOptimized D1 chunking", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("loads one statement when destinations and tags fit in the safe budget", async () => {
    const select = jest
      .fn()
      .mockReturnValueOnce(
        queryChain([relatedRow(1, "japan-guide", "2024-04-01")])
      )
      .mockReturnValueOnce(
        queryChain([
          { postId: 1, tagSlug: "travel" },
          { postId: 1, tagSlug: "visa" },
        ])
      );
    mockDbConnection.getDb.mockReturnValue({
      select,
    } as unknown as ReturnType<typeof mockDbConnection.getDb>);

    const posts = await getRelatedBlogPostsOptimized(
      "current-post",
      ["JP"],
      ["travel"],
      "en",
      3
    );

    expect(select).toHaveBeenCalledTimes(2);
    expect(posts.map(post => post.slug)).toEqual(["japan-guide"]);
    expect(posts[0]?.tags).toEqual(["travel", "visa"]);
  });

  it("splits oversized destination and tag filters and keeps the newest distinct posts", async () => {
    const destinations = Array.from({ length: 90 }, (_, index) => `D${index}`);
    const tags = Array.from({ length: 10 }, (_, index) => `tag-${index}`);
    const select = jest
      .fn()
      .mockReturnValueOnce(
        queryChain([
          relatedRow(1, "shared", "2024-01-01T00:00:00.000Z"),
          relatedRow(2, "alpha", "2024-05-01T00:00:00.000Z"),
        ])
      )
      .mockReturnValueOnce(
        queryChain([
          relatedRow(3, "shared", "2024-06-01T00:00:00.000Z"),
          relatedRow(4, "beta", "not-a-date"),
        ])
      )
      .mockReturnValueOnce(
        queryChain([relatedRow(5, "gamma", "2024-03-01T00:00:00.000Z")])
      )
      .mockReturnValueOnce(
        queryChain([
          { postId: 3, tagSlug: "featured" },
          { postId: 2, tagSlug: "guide" },
        ])
      );
    mockDbConnection.getDb.mockReturnValue({
      select,
    } as unknown as ReturnType<typeof mockDbConnection.getDb>);

    const posts = await getRelatedBlogPostsOptimized(
      "current-post",
      destinations,
      tags,
      "en",
      2
    );

    // 90 destinations → 80 + 10, plus one tag chunk. Then one tag lookup.
    expect(select).toHaveBeenCalledTimes(4);
    expect(posts.map(post => post.slug)).toEqual(["shared", "alpha"]);
    expect(posts[0]?.tags).toEqual(["featured"]);
    expect(posts[1]?.tags).toEqual(["guide"]);
  });

  it("chunks tag lookups when a single related-post page has more than 80 ids", async () => {
    const rows = Array.from({ length: 90 }, (_, index) =>
      relatedRow(index + 1, `post-${index + 1}`, "2024-01-01T00:00:00.000Z")
    );
    const select = jest
      .fn()
      .mockReturnValueOnce(queryChain(rows))
      .mockReturnValue(queryChain([]));
    mockDbConnection.getDb.mockReturnValue({
      select,
    } as unknown as ReturnType<typeof mockDbConnection.getDb>);

    const posts = await getRelatedBlogPostsOptimized(
      "current-post",
      ["JP"],
      [],
      "fr",
      3
    );
    const tagChunks = (mockDbConnection.inArray as jest.Mock).mock.calls.map(
      call => call[1] as number[]
    );

    expect(posts).toHaveLength(90);
    expect(select).toHaveBeenCalledTimes(3);
    expect(tagChunks.map(chunk => chunk.length)).toEqual([80, 10]);
  });

  it("falls back to recent posts when the current post has no destinations or tags", async () => {
    const select = jest
      .fn()
      .mockReturnValueOnce(
        queryChain([relatedRow(8, "recent", "2024-07-01T00:00:00.000Z")])
      )
      .mockReturnValueOnce(queryChain([{ postId: 8, tagSlug: "news" }]));
    mockDbConnection.getDb.mockReturnValue({
      select,
    } as unknown as ReturnType<typeof mockDbConnection.getDb>);

    const posts = await getRelatedBlogPostsOptimized(
      "current-post",
      [],
      [],
      "es"
    );

    expect(posts.map(post => post.slug)).toEqual(["recent"]);
    expect(posts[0]?.tags).toEqual(["news"]);
  });
});
