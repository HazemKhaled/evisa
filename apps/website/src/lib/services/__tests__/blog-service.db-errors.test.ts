import * as dbConnection from "@repo/database";

import {
  getBlogPostBySlug,
  getLocalesWithDestinationBlogPosts,
  getPublishedLocalesForBlogSlug,
} from "../blog-service";

jest.mock("@repo/database", () => jest.requireActual("@repo/database"));

const mockDbConnection = dbConnection as jest.Mocked<typeof dbConnection>;

const createMockQuery = <T>(data: T) => {
  const mockQuery = Promise.resolve(data);
  Object.assign(mockQuery, {
    from: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
  });
  return mockQuery as Promise<T> & {
    from: jest.Mock;
    leftJoin: jest.Mock;
    innerJoin: jest.Mock;
    where: jest.Mock;
    limit: jest.Mock;
    orderBy: jest.Mock;
    groupBy: jest.Mock;
  };
};

describe("Blog Service DB error contract", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getBlogPostBySlug", () => {
    it("should return null for a genuine miss", async () => {
      const mockQuery = createMockQuery([]);
      const mockDb = {
        select: jest.fn().mockReturnValue(mockQuery),
      };
      mockDbConnection.getDb.mockReturnValue(
        mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
      );

      const result = await getBlogPostBySlug("non-existent-slug", "en");

      expect(result).toBeNull();
    });

    it("should reject when the database throws", async () => {
      mockDbConnection.getDb.mockImplementation(() => {
        throw new Error("Database connection failed");
      });

      await expect(
        getBlogPostBySlug("japan-vs-south-korea-comparison-guide", "en")
      ).rejects.toThrow("Database connection failed");
    });

    it("should not cache a thrown database error as a miss", async () => {
      mockDbConnection.getDb.mockImplementationOnce(() => {
        throw new Error("Transient database failure");
      });

      await expect(
        getBlogPostBySlug("japan-vs-south-korea-comparison-guide", "en")
      ).rejects.toThrow("Transient database failure");

      const mockPost = {
        id: 1,
        slug: "japan-vs-south-korea-comparison-guide",
        destinations: "JP,KR",
        passports: null,
        image: null,
        author: "Editor",
        isPublished: true,
        publishedAt: new Date("2024-01-01"),
        createdAt: new Date("2024-01-01"),
        updatedAt: new Date("2024-01-01"),
        deletedAt: null,
      };
      const mockI18n = {
        id: 1,
        postId: 1,
        locale: "en",
        title: "Japan vs South Korea",
        description: "Comparison guide",
        content: "# Guide",
        createdAt: new Date("2024-01-01"),
        updatedAt: new Date("2024-01-01"),
      };

      const mockPostQuery = createMockQuery([
        { post: mockPost, i18n: mockI18n },
      ]);
      const mockTagsQuery = createMockQuery([{ tagSlug: "travel" }]);
      const mockDb = {
        select: jest
          .fn()
          .mockReturnValueOnce(mockPostQuery)
          .mockReturnValue(mockTagsQuery),
      };
      mockDbConnection.getDb.mockReturnValue(
        mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
      );

      const result = await getBlogPostBySlug(
        "japan-vs-south-korea-comparison-guide",
        "en"
      );

      expect(result).toMatchObject({
        slug: "japan-vs-south-korea-comparison-guide",
        title: "Japan vs South Korea",
      });
      expect(result).not.toBeNull();
    });
  });

  describe("getPublishedLocalesForBlogSlug", () => {
    it("returns locales for a published slug", async () => {
      const mockQuery = createMockQuery([{ locale: "es" }, { locale: "en" }]);
      const mockDb = {
        select: jest.fn().mockReturnValue(mockQuery),
      };
      mockDbConnection.getDb.mockReturnValue(
        mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
      );

      await expect(
        getPublishedLocalesForBlogSlug("visa-usa-turista")
      ).resolves.toEqual(["es", "en"]);
    });

    it("rejects when the database throws", async () => {
      mockDbConnection.getDb.mockImplementation(() => {
        throw new Error("Database connection failed");
      });

      await expect(
        getPublishedLocalesForBlogSlug("visa-usa-turista")
      ).rejects.toThrow("Database connection failed");
    });
  });

  describe("getLocalesWithDestinationBlogPosts", () => {
    it("returns locales with posts for a destination", async () => {
      const mockQuery = createMockQuery([{ locale: "fr" }, { locale: "de" }]);
      const mockDb = {
        selectDistinct: jest.fn().mockReturnValue(mockQuery),
      };
      mockDbConnection.getDb.mockReturnValue(
        mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
      );

      await expect(getLocalesWithDestinationBlogPosts("FR")).resolves.toEqual([
        "fr",
        "de",
      ]);
    });

    it("rejects when the database throws", async () => {
      mockDbConnection.getDb.mockImplementation(() => {
        throw new Error("Database connection failed");
      });

      await expect(getLocalesWithDestinationBlogPosts("FR")).rejects.toThrow(
        "Database connection failed"
      );
    });
  });
});
