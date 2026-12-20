import * as dbConnection from "@repo/database";

import { getAllBlogPosts } from "../blog-service";

jest.mock("@repo/database", () => jest.requireActual("@repo/database"));

const mockDbConnection = dbConnection as jest.Mocked<typeof dbConnection>;

function createMockQuery<T>(data: T) {
  const mockQuery = Promise.resolve(data);
  Object.assign(mockQuery, {
    from: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
  });
  return mockQuery as Promise<T> & {
    from: jest.Mock;
    innerJoin: jest.Mock;
    leftJoin: jest.Mock;
    where: jest.Mock;
    orderBy: jest.Mock;
    limit: jest.Mock;
  };
}

const postRow = {
  post: {
    id: 7,
    slug: "post-one",
    author: "Publisher",
    publishedAt: "2026-12-17T19:02:55.000Z",
    updatedAt: null,
    image: "",
    destinations: "AZ",
    passports: null,
    isPublished: true,
  },
  i18n: { title: "Title", description: "Description", content: "<p>Body</p>" },
};

function mockRows(
  posts: unknown[],
  tags: {
    postId: number;
    tagSlug: string;
    tagName: string | null;
    localizedTagName?: string | null;
  }[]
) {
  mockDbConnection.getDb.mockReturnValue({
    select: jest
      .fn()
      .mockReturnValueOnce(createMockQuery(posts))
      .mockReturnValueOnce(createMockQuery(tags)),
  } as unknown as ReturnType<typeof mockDbConnection.getDb>);
}

describe("blog post tag labels", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("carries the stored tag name next to the slug", async () => {
    mockRows(
      [postRow],
      [
        { postId: 7, tagSlug: "indian-passport", tagName: "Indian Passport" },
        {
          postId: 7,
          tagSlug: "visa-requirements",
          tagName: "Visa requirements",
        },
      ]
    );

    const [post] = await getAllBlogPosts("en");

    expect(post.tags).toEqual(["indian-passport", "visa-requirements"]);
    expect(post.tagLabels).toEqual({
      "indian-passport": "Indian Passport",
      "visa-requirements": "Visa requirements",
    });
  });

  it("prefers the locale's tag name and falls back to the stored one", async () => {
    mockRows(
      [postRow],
      [
        {
          postId: 7,
          tagSlug: "indian-passport",
          tagName: "Indian Passport",
          localizedTagName: "جواز هندي",
        },
        {
          postId: 7,
          tagSlug: "visa-requirements",
          tagName: "Visa requirements",
          localizedTagName: null,
        },
      ]
    );

    const [post] = await getAllBlogPosts("ar");

    expect(post.tagLabels).toEqual({
      "indian-passport": "جواز هندي",
      "visa-requirements": "Visa requirements",
    });
  });

  it("leaves a tag with no usable name out of the label map", async () => {
    mockRows(
      [postRow],
      [
        { postId: 7, tagSlug: "asia", tagName: null },
        { postId: 7, tagSlug: "visa-free-travel", tagName: "   " },
        { postId: 7, tagSlug: "visa-fees", tagName: "Visa fees" },
      ]
    );

    const [post] = await getAllBlogPosts("de");

    expect(post.tags).toEqual(["asia", "visa-free-travel", "visa-fees"]);
    expect(post.tagLabels).toEqual({ "visa-fees": "Visa fees" });
  });

  it("keeps the slug list and an empty label map when a post has no tags", async () => {
    mockRows([postRow], []);

    const [post] = await getAllBlogPosts("fr");

    expect(post.tags).toEqual([]);
    expect(post.tagLabels).toEqual({});
  });
});
