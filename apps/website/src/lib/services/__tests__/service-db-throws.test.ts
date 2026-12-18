import * as dbConnection from "@repo/database";

import {
  getAllBlogPosts,
  getAllBlogPostSlugsLimited,
  getAllDestinationsForLocale,
  getAllTagsForLocale,
  getAllUniqueTagsAcrossLocales,
  getBlogPostBySlug,
  getBlogPostsByDestination,
  getBlogPostsByTag,
  getFeaturedBlogPosts,
  getRelatedBlogPosts,
  getRelatedBlogPostsOptimized,
} from "../blog-service";
import {
  getAllCountries,
  getCountryByCode,
  getDestinationContinents,
  getDestinationDetails,
  getDestinationsListWithMetadata,
  getDestinationsListWithMetadataPaginated,
  searchCountries,
} from "../country-service";
import {
  checkVisaEligibility,
  getAffiliatePartnersForVisaType,
  getAllVisaTypes,
  getRandomVisaTypes,
  getVisaRequirements,
  getVisaTypeById,
  getVisaTypesByDestination,
} from "../visa-service";

jest.mock("@repo/database", () => jest.requireActual("@repo/database"));

const mockDbConnection = dbConnection as jest.Mocked<typeof dbConnection>;

describe("cached service DB error propagation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDbConnection.getDb.mockImplementation(() => {
      throw new Error("Database connection failed");
    });
  });

  it.each([
    ["getAllCountries", () => getAllCountries("en")],
    [
      "getDestinationsListWithMetadata",
      () => getDestinationsListWithMetadata("en", 10, "popular"),
    ],
    [
      "getDestinationsListWithMetadataPaginated",
      () => getDestinationsListWithMetadataPaginated("en", 10, 0),
    ],
    ["getDestinationContinents", () => getDestinationContinents("en")],
    ["getDestinationDetails", () => getDestinationDetails("JP", "en")],
    ["getAllBlogPostSlugsLimited", () => getAllBlogPostSlugsLimited(5)],
    ["getAllBlogPosts", () => getAllBlogPosts("en")],
    ["getBlogPostsByDestination", () => getBlogPostsByDestination("JP", "en")],
    ["getBlogPostsByTag", () => getBlogPostsByTag("travel", "en")],
    [
      "getRelatedBlogPostsOptimized",
      () => getRelatedBlogPostsOptimized("slug", ["JP"], ["travel"], "en"),
    ],
    ["getRelatedBlogPosts", () => getRelatedBlogPosts("JP", "en")],
    ["getBlogPostBySlug", () => getBlogPostBySlug("slug", "en")],
    ["getAllTagsForLocale", () => getAllTagsForLocale("en")],
    ["getAllDestinationsForLocale", () => getAllDestinationsForLocale("en")],
    ["getFeaturedBlogPosts", () => getFeaturedBlogPosts("en")],
    ["getAllUniqueTagsAcrossLocales", () => getAllUniqueTagsAcrossLocales()],
    ["checkVisaEligibility", () => checkVisaEligibility("US", "JP", "en")],
    ["getVisaRequirements", () => getVisaRequirements("JP", "en")],
    ["getRandomVisaTypes", () => getRandomVisaTypes("en", 3)],
    ["getVisaTypesByDestination", () => getVisaTypesByDestination("JP", "en")],
    ["getAllVisaTypes", () => getAllVisaTypes("en")],
    ["getVisaTypeById", () => getVisaTypeById(1, "en")],
    [
      "getAffiliatePartnersForVisaType",
      () => getAffiliatePartnersForVisaType(1),
    ],
    ["getCountryByCode", () => getCountryByCode("JP", "en")],
    ["searchCountries", () => searchCountries("jap", "en")],
  ])("%s rejects when getDb throws", async (_name, invoke) => {
    await expect(invoke()).rejects.toThrow("Database connection failed");
  });
});
