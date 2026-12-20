/**
 * Every list query that returns posts also returns their tag labels, and each
 * one passes its own locale into the tag lookup. These drive the tag-filtered
 * and featured list paths, which the card tests do not reach.
 */
import * as dbConnection from "@repo/database";

import { getBlogPostsByTag, getFeaturedBlogPosts } from "../blog-service";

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
    limit: jest.Mock;
  };
}

const postRow = {
  post: {
    id: 21,
    slug: "visa-on-arrival-guide",
    author: "Publisher",
    publishedAt: "2026-12-12T09:00:00.000Z",
    updatedAt: null,
    image: "",
    destinations: "TR",
    passports: null,
    isPublished: true,
  },
  i18n: {
    title: "دليل التأشيرة عند الوصول",
    description: "وصف",
    content: "<p>نص</p>",
  },
};

const tagRows = [
  {
    postId: 21,
    tagSlug: "on-arrival",
    tagName: "On arrival",
    localizedTagName: "عند الوصول",
  },
];

function mockLists() {
  mockDbConnection.getDb.mockReturnValue({
    select: jest
      .fn()
      .mockReturnValueOnce(createMockQuery([postRow]))
      .mockReturnValueOnce(createMockQuery(tagRows)),
  } as unknown as ReturnType<typeof mockDbConnection.getDb>);
}

describe("list queries carry the locale into the tag lookup", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("labels the tags of a tag-filtered list in the reader's locale", async () => {
    mockLists();

    const [post] = await getBlogPostsByTag("on-arrival", "ar");

    expect(post.tagLabels).toEqual({ "on-arrival": "عند الوصول" });
  });

  it("labels the tags of the featured list in the reader's locale", async () => {
    mockLists();

    const [post] = await getFeaturedBlogPosts("ar");

    expect(post.tagLabels).toEqual({ "on-arrival": "عند الوصول" });
  });
});
