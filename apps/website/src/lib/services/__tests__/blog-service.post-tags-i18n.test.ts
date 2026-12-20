/**
 * The article footer prints each tag's name. When the tag has a row in
 * blog_tags_i18n for the reader's locale, that is the name it must print;
 * otherwise it keeps the stored one. This is the single-post path, which is
 * separate from the batch lookup the cards use.
 */
import * as dbConnection from "@repo/database";

import { getBlogPostBySlug } from "../blog-service";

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
    id: 11,
    slug: "umrah-visa-guide",
    author: "Publisher",
    publishedAt: "2026-12-10T08:00:00.000Z",
    updatedAt: null,
    image: "",
    destinations: "SA",
    passports: null,
    isPublished: true,
  },
  i18n: {
    title: "دليل تأشيرة العمرة",
    description: "وصف",
    content: "<p>نص</p>",
  },
};

function mockRows(
  tags: {
    tagSlug: string;
    tagName: string | null;
    localizedTagName: string | null;
  }[]
) {
  mockDbConnection.getDb.mockReturnValue({
    select: jest
      .fn()
      .mockReturnValueOnce(createMockQuery([postRow]))
      .mockReturnValueOnce(createMockQuery(tags)),
  } as unknown as ReturnType<typeof mockDbConnection.getDb>);
}

describe("getBlogPostBySlug tag labels", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("prints the locale's tag name and keeps the stored one as a fallback", async () => {
    mockRows([
      {
        tagSlug: "umrah",
        tagName: "Umrah",
        localizedTagName: "العمرة",
      },
      {
        tagSlug: "saudi-arabia",
        tagName: "Saudi Arabia",
        localizedTagName: null,
      },
    ]);

    const post = await getBlogPostBySlug("umrah-visa-guide", "ar");

    expect(post?.tagLabels).toEqual({
      umrah: "العمرة",
      "saudi-arabia": "Saudi Arabia",
    });
  });

  it("leaves a tag out of the label map when neither name is usable", async () => {
    mockRows([
      { tagSlug: "visa", tagName: null, localizedTagName: null },
      { tagSlug: "guide", tagName: "Guide", localizedTagName: "دليل" },
    ]);

    const post = await getBlogPostBySlug("umrah-visa-guide", "ar");

    expect(post?.tagLabels).toEqual({ guide: "دليل" });
  });
});
