/**
 * Covers the eligibility scan in getVisaRequirements: one query per
 * destination returning the (passport, status) pairs that apply, grouped into
 * the four requirement lists. The db and the cache are mocked; nothing here
 * touches D1.
 *
 * HAZ-231 originally ran one query per status (four scans of the same
 * destination's rows). The status now travels with the passport code, so a
 * single scan answers all four lists — see the PR for the EXPLAIN before/after.
 */
import { getVisaRequirements } from "../visa-service";

jest.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown) => fn,
}));

const selectResults: Record<string, unknown[]> = {};
const selectOrder: string[] = [];

jest.mock("@repo/database", () => {
  const actual = jest.requireActual("@repo/database");
  return {
    ...actual,
    getDb: () => ({
      select: (fields?: unknown) => {
        const key =
          fields && typeof fields === "object" && "code" in (fields as object)
            ? "destination"
            : "rows";
        return chainFor(key);
      },
      selectDistinct: () => chainFor(selectOrder.shift() ?? "unknown"),
    }),
  };

  function chainFor(key: string) {
    const q: Record<string, unknown> = {};
    const self = () => q;
    Object.assign(q, {
      from: self,
      leftJoin: self,
      innerJoin: self,
      where: self,
      orderBy: self,
      limit: self,
      then: (resolve: (v: unknown) => unknown) =>
        Promise.resolve(selectResults[key] ?? []).then(resolve),
    });
    return q;
  }
});

jest.mock("../visa-service-internals", () => ({}), { virtual: true });

describe("getVisaRequirements eligibility scan", () => {
  beforeEach(() => {
    selectOrder.length = 0;
    for (const key of Object.keys(selectResults)) {
      Reflect.deleteProperty(selectResults, key);
    }
  });

  it("buckets each status into the matching requirement list", async () => {
    selectResults.destination = [{ code: "AZ", name: "Azerbaijan" }];
    selectResults["statuses"] = [
      { passportCode: "SG", eligibilityStatus: "visa_free" },
      { passportCode: "MY", eligibilityStatus: "visa_free" },
      { passportCode: "GB", eligibilityStatus: "on_arrival" },
      { passportCode: "US", eligibilityStatus: "eta" },
      { passportCode: "KP", eligibilityStatus: "not_allowed" },
    ];
    selectResults["visa_types"] = [];
    selectOrder.push("statuses");

    const requirements = await getVisaRequirements("AZ", "en");

    expect(requirements?.visaFreeCountries).toEqual(["SG", "MY"]);
    expect(requirements?.visaOnArrivalCountries).toEqual(["GB"]);
    expect(requirements?.etaCountries).toEqual(["US"]);
    expect(requirements?.notAllowedCountries).toEqual(["KP"]);
  });

  it("ignores a status that has no requirement list", async () => {
    selectResults.destination = [{ code: "AZ", name: "Azerbaijan" }];
    selectResults["statuses"] = [
      { passportCode: "SA", eligibilityStatus: "required" },
      { passportCode: "GB", eligibilityStatus: "on_arrival" },
    ];
    selectResults["visa_types"] = [];
    selectOrder.push("statuses");

    const requirements = await getVisaRequirements("AZ", "en");

    expect(requirements?.visaFreeCountries).toEqual([]);
    expect(requirements?.visaOnArrivalCountries).toEqual(["GB"]);
    expect(requirements?.etaCountries).toEqual([]);
    expect(requirements?.notAllowedCountries).toEqual([]);
  });
});
