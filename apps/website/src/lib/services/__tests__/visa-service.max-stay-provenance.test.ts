/**
 * The destination card shows a stay length that the ingest wrote from the
 * dataset, so the value has to survive the query and the mapping in
 * getRandomVisaTypes, together with the provenance that says where it came from.
 */
import { getRandomVisaTypes } from "../visa-service";

jest.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown) => fn,
}));

const rows: unknown[] = [];

jest.mock("@repo/database", () => {
  const actual = jest.requireActual("@repo/database");
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  Object.assign(chain, {
    from: self,
    leftJoin: self,
    innerJoin: self,
    where: self,
    orderBy: self,
    limit: self,
    then: (resolve: (value: unknown) => unknown) =>
      Promise.resolve(rows).then(resolve),
  });
  return {
    ...actual,
    getDb: () => ({ select: () => chain }),
  };
});

describe("getRandomVisaTypes max stay provenance", () => {
  it("carries the dataset source and read date through to the card data", async () => {
    rows.length = 0;
    rows.push({
      id: 1,
      destinationCode: "AZ",
      type: "tourist",
      duration: null,
      maxStay: 30,
      maxStaySourceUrl: "https://example.com/passport-index.csv",
      maxStayUpdatedAt: new Date("2026-12-15T03:00:00.000Z"),
      processingTime: null,
      fee: 25,
      currency: "USD",
      isFree: false,
      sourceUrl: null,
      lastVerifiedAt: null,
      requiresInterview: false,
      isMultiEntry: false,
      requirements: ["Passport"],
      documents: null,
      name: "Tourist visa",
      description: null,
      destinationName: "Azerbaijan",
    });

    const [visaType] = await getRandomVisaTypes("en", 6);

    expect(visaType.maxStay).toBe(30);
    expect(visaType.maxStaySourceUrl).toBe(
      "https://example.com/passport-index.csv"
    );
    expect(visaType.maxStayUpdatedAt).toEqual(
      new Date("2026-12-15T03:00:00.000Z")
    );
  });
});
