/**
 * @jest-environment node
 */

/**
 * The pair page must read its own cache entries.
 *
 * `unstable_cache` lowers a render's revalidate to the lowest entry it reads,
 * so a pair page that read the shared one-day entries was capped at a day and
 * served `s-maxage=86400` however long its own `revalidate` was. These tests
 * pin which entry each reader hands `cached`: the pair-keyed one when the pair
 * scope is asked for, and the shared one otherwise.
 *
 * `cached` is mocked to record its arguments and never run the loader, so the
 * database is not touched.
 */

import { cached } from "@/lib/cache/cached";

import { getCountriesByCodes, getDestinationDetails } from "../country/cache";
import {
  checkVisaEligibility,
  getAffiliatePartnersForVisaType,
  getVisaRequirements,
  getVisaTypesByDestination,
} from "../visa/cache";

jest.mock("@/lib/cache/cached", () => ({
  cached: jest.fn(() => jest.fn(async () => null)),
}));

const cachedMock = cached as unknown as jest.Mock;

type Entry = readonly [string[], { tags: string[]; revalidate?: number }];

function lastEntry(): Entry {
  const call = cachedMock.mock.calls[cachedMock.mock.calls.length - 1];
  return [call[1] as string[], call[2] as Entry[1]];
}

beforeEach(() => {
  cachedMock.mockClear();
});

describe("the pair page reads pair-keyed entries", () => {
  it("getDestinationDetails", async () => {
    await getDestinationDetails("DE", "en", "TR", true);
    const [parts, options] = lastEntry();
    expect(parts).toEqual(["destination-pair", "DE", "en", "TR"]);
    expect(options.revalidate).toBe(2592000);
  });

  it("checkVisaEligibility", async () => {
    await checkVisaEligibility("TR", "DE", "en", true);
    const [parts, options] = lastEntry();
    expect(parts).toEqual(["visa-eligibility-pair", "TR", "DE", "en"]);
    expect(options.revalidate).toBe(2592000);
  });

  it("getVisaRequirements", async () => {
    await getVisaRequirements("DE", "en", "TR");
    const [parts, options] = lastEntry();
    expect(parts).toEqual(["visa-requirements-pair", "DE", "en", "TR"]);
    expect(options.revalidate).toBe(2592000);
  });

  it("getVisaTypesByDestination", async () => {
    await getVisaTypesByDestination("DE", "en", "TR");
    const [parts, options] = lastEntry();
    expect(parts).toEqual(["visa-types-destination-pair", "DE", "en", "TR"]);
    expect(options.revalidate).toBe(2592000);
  });
});

describe("every other caller keeps the shared entries", () => {
  it("getDestinationDetails", async () => {
    await getDestinationDetails("DE", "en", "TR");
    const [parts, options] = lastEntry();
    expect(parts).toEqual(["destination", "DE", "en"]);
    expect(options.revalidate).toBe(86400);
  });

  it("checkVisaEligibility", async () => {
    await checkVisaEligibility("TR", "DE", "en");
    const [parts, options] = lastEntry();
    expect(parts).toEqual(["visa-eligibility", "TR", "DE", "en"]);
    expect(options.revalidate).toBe(86400);
  });

  it("getVisaRequirements", async () => {
    await getVisaRequirements("DE", "en");
    const [parts, options] = lastEntry();
    expect(parts).toEqual(["visa-requirements", "DE", "en"]);
    expect(options.revalidate).toBe(86400);
  });

  it("getVisaTypesByDestination", async () => {
    await getVisaTypesByDestination("DE", "en");
    const [parts, options] = lastEntry();
    expect(parts).toEqual(["visa-types-destination", "DE", "en"]);
    expect(options.revalidate).toBe(86400);
  });
});

describe("pair-page visa options keep separate cache entries", () => {
  it.each([true, false])(
    "selects the affiliate entry with pairPage=%s",
    async pairPage => {
      await getAffiliatePartnersForVisaType(123, pairPage);
      const [parts, options] = lastEntry();
      expect(parts).toEqual([
        pairPage
          ? "affiliate-partners-visa-type-pair-page"
          : "affiliate-partners-visa-type",
        "123",
      ]);
      expect(options.revalidate).toBe(pairPage ? 2592000 : 86400);
    }
  );

  it.each([true, false])(
    "selects the country entry with pairPage=%s",
    async pairPage => {
      cachedMock.mockImplementationOnce(() => async () => []);
      await getCountriesByCodes(["TR", "DE", "TR"], "en", pairPage);
      const [parts, options] = lastEntry();
      expect(parts).toEqual([
        pairPage ? "countries-by-codes-pair-page" : "countries-by-codes",
        "DE,TR",
        "en",
      ]);
      expect(options.revalidate).toBe(pairPage ? 2592000 : 604800);
    }
  );
});
