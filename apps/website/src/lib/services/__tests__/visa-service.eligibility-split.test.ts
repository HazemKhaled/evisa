/**
 * Covers the HAZ-231 split eligibility query in getVisaRequirements:
 * four per-status queries against the partial index, each validating the
 * passport against countries with EXISTS, then grouping into the requirement
 * lists. The db and the cache are mocked; nothing here touches D1.
 */
import { getVisaRequirements } from "../visa-service";

jest.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown) => fn,
}));

const selectResults: Record<string, unknown[]> = {};
const selectOrder: string[] = [];

jest.mock("@repo/database", () => {
  const actual = jest.requireActual("@repo/database");
  const chain = () => {
    const q: Record<string, unknown> = {};
    const self = () => q;
    Object.assign(q, {
      from: self,
      leftJoin: self,
      innerJoin: self,
      where: self,
      orderBy: self,
      limit: self,
      then: (resolve: (v: unknown) => unknown) => {
        const key = selectOrder.shift() ?? "unknown";
        return Promise.resolve(selectResults[key] ?? []).then(resolve);
      },
    });
    return q;
  };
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

describe("getVisaRequirements eligibility split", () => {
  beforeEach(() => {
    selectOrder.length = 0;
    for (const key of Object.keys(selectResults)) delete selectResults[key];
  });

  it("groups each status query into the matching requirement list", async () => {
    selectResults.destination = [{ code: "AZ", name: "Azerbaijan" }];
    selectResults["visa_free"] = [{ passportCode: "SG" }, { passportCode: "MY" }];
    selectResults["on_arrival"] = [{ passportCode: "GB" }];
    selectResults["eta"] = [{ passportCode: "US" }];
    selectResults["not_allowed"] = [{ passportCode: "KP" }];
    selectResults["visa_types"] = [];
    selectOrder.push("visa_free", "on_arrival", "eta", "not_allowed");

    const requirements = await getVisaRequirements("AZ", "en");

    expect(requirements?.visaFreeCountries).toEqual(["SG", "MY"]);
    expect(requirements?.visaOnArrivalCountries).toEqual(["GB"]);
    expect(requirements?.etaCountries).toEqual(["US"]);
    expect(requirements?.notAllowedCountries).toEqual(["KP"]);
  });
});
