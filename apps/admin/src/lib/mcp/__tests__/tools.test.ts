/**
 * @jest-environment node
 */
import { logMcpAudit } from "../audit";
import { callMcpTool } from "../tools";

const VALID_LOCALES = ["en", "es", "ar", "pt", "ru", "de", "fr", "it"] as const;

const insertValues = jest.fn();
const updateSet = jest.fn();

const chain: Record<string, unknown> = {};

/** Queued select results, consumed in order, for flows with more than one query. */
const selectQueue: unknown[][] = [];

function queueSelectResults(...results: unknown[][]): void {
  selectQueue.push(...results);
}

function resetChain(selectResult: unknown = []): void {
  for (const key of Object.keys(chain)) {
    chain[key] = undefined;
  }
  Object.assign(chain, {
    from: () => chain,
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    values: (...args: unknown[]) => {
      insertValues(...args);
      return chain;
    },
    returning: () => Promise.resolve([{ id: 99 }]),
    set: (...args: unknown[]) => {
      updateSet(...args);
      return chain;
    },
  });

  (chain as { then: unknown }).then = (
    onfulfilled?: ((v: unknown) => unknown) | null
  ) => {
    const next = selectQueue.length > 0 ? selectQueue.shift() : selectResult;
    return Promise.resolve(next).then(onfulfilled);
  };
}

jest.mock("@repo/database", () => {
  const table = (): Record<string, unknown> =>
    new Proxy(
      {},
      {
        get: (_t, prop) => String(prop),
      }
    );

  return new Proxy(
    {
      __esModule: true,
      getDb: () => ({
        select: () => chain,
        insert: () => chain,
        update: () => chain,
        delete: () => chain,
      }),
      and: (...args: unknown[]) => args,
      or: (...args: unknown[]) => args,
      eq: (a: unknown, b: unknown) => [a, b],
      like: (a: unknown, b: unknown) => [a, b],
      isNull: (a: unknown) => a,
      inArray: (a: unknown, b: unknown) => [a, b],
      exists: (a: unknown) => a,
      rowsPerD1Statement: (boundParametersPerRow: number) =>
        Math.floor(80 / boundParametersPerRow),
      forEachChunk: async (
        values: readonly unknown[],
        task: (chunk: unknown[]) => Promise<unknown>,
        chunkSize = 80
      ) => {
        for (let index = 0; index < values.length; index += chunkSize) {
          await task(values.slice(index, index + chunkSize));
        }
      },
    },
    {
      get(target: Record<string, unknown>, prop: string) {
        if (prop in target) return target[prop];
        return table();
      },
    }
  );
});

jest.mock("../audit", () => ({
  logMcpAudit: jest.fn(),
}));

const invalidatePublicBlog = jest.fn();
const invalidatePublicDestinations = jest.fn();
const invalidatePublicVisaTypes = jest.fn();
const purgeBlogPostIncrementalCache = jest.fn();
const purgePublicSiteIncrementalCache = jest.fn();
jest.mock("../../public-site-cache", () => ({
  invalidatePublicBlog: (...args: unknown[]) => invalidatePublicBlog(...args),
  invalidatePublicDestinations: (...args: unknown[]) =>
    invalidatePublicDestinations(...args),
  invalidatePublicVisaTypes: (...args: unknown[]) =>
    invalidatePublicVisaTypes(...args),
  purgeBlogPostIncrementalCache: (...args: unknown[]) =>
    purgeBlogPostIncrementalCache(...args),
  purgePublicSiteIncrementalCache: (...args: unknown[]) =>
    purgePublicSiteIncrementalCache(...args),
}));

describe("service-token scopes", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    selectQueue.length = 0;
    resetChain();
  });

  it("runs a tool the token is scoped to", async () => {
    resetChain([{ code: "JP", continent: "Asia" }]);
    const result = await callMcpTool(
      "list_countries",
      { limit: 10 },
      {
        actor: "client:service:publisher-agent",
        allowedTools: ["list_countries", "update_country"],
      }
    );
    expect(result.ok).toBe(true);
    expect(result.forbidden).toBeUndefined();
  });

  it("refuses a tool outside the allowlist without running it", async () => {
    // Count the first thing any tool does — build a query — so "never
    // executes" is an observation, not an assumption.
    let queriesBuilt = 0;
    (chain as Record<string, unknown>).from = () => {
      queriesBuilt += 1;
      return chain;
    };
    const result = await callMcpTool(
      "flush_all_caches",
      {},
      {
        actor: "client:service:publisher-agent",
        allowedTools: ["list_countries"],
      }
    );
    expect(result.ok).toBe(false);
    expect(result.forbidden).toBe(true);
    expect(result.error).toContain("flush_all_caches");
    expect(queriesBuilt).toBe(0);
  });

  it("allows nothing when the token has no scopes", async () => {
    const result = await callMcpTool(
      "list_countries",
      {},
      {
        actor: "client:service:empty",
        allowedTools: [],
      }
    );
    expect(result.ok).toBe(false);
    expect(result.forbidden).toBe(true);
  });

  it("leaves a Clerk caller unrestricted", async () => {
    resetChain([{ code: "JP", continent: "Asia" }]);
    const result = await callMcpTool(
      "list_countries",
      { limit: 10 },
      { actor: "user:user_test" }
    );
    expect(result.ok).toBe(true);
    expect(result.forbidden).toBeUndefined();
  });
});

describe("MCP direct-write tools", () => {
  const ctx = { actor: "user:user_test" };

  beforeEach(() => {
    jest.clearAllMocks();
    selectQueue.length = 0;
    resetChain();
  });

  describe("countries", () => {
    it("list_countries returns rows", async () => {
      resetChain([{ code: "JP", continent: "Asia" }]);
      const result = await callMcpTool("list_countries", { limit: 10 }, ctx);
      expect(result.ok).toBe(true);
      expect(result.data).toEqual([{ code: "JP", continent: "Asia" }]);
    });

    it("get_country returns country + i18n", async () => {
      let n = 0;
      (chain as { then: unknown }).then = (
        onfulfilled?: ((v: unknown) => unknown) | null
      ) => {
        n += 1;
        const value =
          n === 1
            ? [{ code: "JP", continent: "Asia", deletedAt: null }]
            : [{ locale: "en", name: "Japan" }];
        return Promise.resolve(value).then(onfulfilled);
      };
      const result = await callMcpTool("get_country", { code: "jp" }, ctx);
      expect(result.ok).toBe(true);
      expect(result.data).toMatchObject({
        country: { code: "JP" },
        i18n: [{ locale: "en", name: "Japan" }],
      });
    });

    it("get_country requires code", async () => {
      const result = await callMcpTool("get_country", {}, ctx);
      expect(result.ok).toBe(false);
    });

    it("create_country writes and invalidates destinations", async () => {
      const result = await callMcpTool(
        "create_country",
        {
          code: "jp",
          continent: "Asia",
          i18n: [{ locale: "en", name: "Japan" }],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(insertValues).toHaveBeenCalled();
      expect(invalidatePublicDestinations).toHaveBeenCalled();
      expect(logMcpAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          tool: "create_country",
          entity: "country",
          id: "JP",
          result: "ok",
        })
      );
    });

    it("update_country patches existing row", async () => {
      resetChain([
        { code: "JP", continent: "Asia", isActive: true, deletedAt: null },
      ]);
      const result = await callMcpTool(
        "update_country",
        {
          code: "JP",
          continent: "Asia",
          isActive: false,
          i18n: [{ locale: "en", name: "Japan" }],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalled();
      expect(invalidatePublicDestinations).toHaveBeenCalled();
    });

    it("update_country 404s when missing", async () => {
      resetChain([]);
      const result = await callMcpTool(
        "update_country",
        { code: "ZZ", continent: "X" },
        ctx
      );
      expect(result.ok).toBe(false);
    });
  });

  describe("visa types", () => {
    it("list_visa_types returns rows", async () => {
      resetChain([{ id: 1, type: "tourist" }]);
      const result = await callMcpTool(
        "list_visa_types",
        { destinationCode: "JP" },
        ctx
      );
      expect(result.ok).toBe(true);
    });

    it("get_visa_type returns visa + i18n", async () => {
      let n = 0;
      (chain as { then: unknown }).then = (
        onfulfilled?: ((v: unknown) => unknown) | null
      ) => {
        n += 1;
        const value =
          n === 1
            ? [{ id: 7, type: "tourist", deletedAt: null }]
            : [{ locale: "en", name: "Tourist" }];
        return Promise.resolve(value).then(onfulfilled);
      };
      const result = await callMcpTool("get_visa_type", { id: 7 }, ctx);
      expect(result.ok).toBe(true);
      expect(result.data).toMatchObject({ visaType: { id: 7 } });
    });

    it("create_visa_type requires fee", async () => {
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "JP",
          type: "tourist",
          i18n: [{ locale: "en", name: "Tourist" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/fee/i);
    });

    it("create_visa_type accepts a missing duration and processing time", async () => {
      chain.returning = () => Promise.resolve([{ id: 13 }]);
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "JP",
          type: "tourist",
          fee: 100,
          i18n: [{ locale: "en", name: "Tourist" }],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(insertValues).toHaveBeenCalledWith(
        expect.objectContaining({
          duration: null,
          processingTime: null,
          sourceUrl: null,
          lastVerifiedAt: null,
        })
      );
    });

    it("create_visa_type stores the source and the supplied verification date", async () => {
      chain.returning = () => Promise.resolve([{ id: 14 }]);
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "JP",
          type: "tourist",
          fee: 100,
          processingTime: 5,
          sourceUrl: "https://www.mofa.go.jp/visa",
          lastVerifiedAt: "2026-12-01",
          i18n: [{ locale: "en", name: "Tourist" }],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(insertValues).toHaveBeenCalledWith(
        expect.objectContaining({
          processingTime: 5,
          sourceUrl: "https://www.mofa.go.jp/visa",
          lastVerifiedAt: new Date("2026-12-01"),
        })
      );
    });

    it("create_visa_type rejects an invalid source URL", async () => {
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "JP",
          type: "tourist",
          fee: 100,
          sourceUrl: "not-a-url",
          i18n: [{ locale: "en", name: "Tourist" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/sourceUrl/i);
    });

    it("update_visa_type can clear a value and set provenance", async () => {
      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_visa_type",
        {
          id: 12,
          processingTime: null,
          sourceUrl: "https://www.mofa.go.jp/visa",
          lastVerifiedAt: "2026-12-01",
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          processingTime: null,
          sourceUrl: "https://www.mofa.go.jp/visa",
          lastVerifiedAt: new Date("2026-12-01"),
        })
      );
    });

    it("create_visa_type succeeds", async () => {
      chain.returning = () => Promise.resolve([{ id: 12 }]);
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "JP",
          type: "tourist",
          duration: 90,
          processingTime: 5,
          fee: 100,
          i18n: [{ locale: "en", name: "Tourist" }],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(invalidatePublicVisaTypes).toHaveBeenCalled();
      expect(logMcpAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          tool: "create_visa_type",
          entity: "visa_type",
          id: 12,
        })
      );
    });

    it("create_visa_type rejects a non-string source URL", async () => {
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "JP",
          type: "tourist",
          fee: 100,
          sourceUrl: 42,
          i18n: [{ locale: "en", name: "Tourist" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/sourceUrl/i);
    });

    it("create_visa_type rejects a non-http source URL", async () => {
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "JP",
          type: "tourist",
          fee: 100,
          sourceUrl: "ftp://example.com/visa",
          i18n: [{ locale: "en", name: "Tourist" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/http/i);
    });

    it("create_visa_type rejects an invalid verification date", async () => {
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "JP",
          type: "tourist",
          fee: 100,
          lastVerifiedAt: "not-a-date",
          i18n: [{ locale: "en", name: "Tourist" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/lastVerifiedAt/i);
    });

    it("create_visa_type rejects a non-string verification date", async () => {
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "JP",
          type: "tourist",
          fee: 100,
          lastVerifiedAt: 20261201,
          i18n: [{ locale: "en", name: "Tourist" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/lastVerifiedAt/i);
    });

    it("create_visa_type stores empty provenance as null", async () => {
      chain.returning = () => Promise.resolve([{ id: 15 }]);
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "JP",
          type: "tourist",
          fee: 100,
          sourceUrl: "   ",
          lastVerifiedAt: "",
          i18n: [{ locale: "en", name: "Tourist" }],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(insertValues).toHaveBeenCalledWith(
        expect.objectContaining({ sourceUrl: null, lastVerifiedAt: null })
      );
    });

    it("update_visa_type rejects an invalid source URL", async () => {
      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_visa_type",
        { id: 12, sourceUrl: "nope" },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/sourceUrl/i);
    });

    it("update_visa_type rejects an invalid verification date", async () => {
      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_visa_type",
        { id: 12, lastVerifiedAt: "nope" },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/lastVerifiedAt/i);
    });

    it("update_visa_type clears duration and provenance with explicit nulls", async () => {
      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_visa_type",
        { id: 12, duration: null, sourceUrl: null, lastVerifiedAt: null },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          duration: null,
          sourceUrl: null,
          lastVerifiedAt: null,
        })
      );
    });

    it("update_visa_type patches fee", async () => {
      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_visa_type",
        { id: 12, fee: 150 },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({ fee: 150 })
      );
      expect(invalidatePublicVisaTypes).toHaveBeenCalled();
    });

    it("create_visa_type stores provenance so a row can be verified", async () => {
      insertValues.mockClear();
      chain.returning = () => Promise.resolve([{ id: 21 }]);
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "AT",
          type: "tourist",
          duration: 90,
          processingTime: 15,
          fee: 90,
          currency: "EUR",
          isFree: false,
          sourceUrl: "https://www.bmeia.gv.at/en/travel-stay/visa",
          lastVerifiedAt: "2026-12-19T17:48:00.000Z",
          i18n: [{ locale: "en", name: "Tourist Visa" }],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(insertValues).toHaveBeenCalledWith(
        expect.objectContaining({
          sourceUrl: "https://www.bmeia.gv.at/en/travel-stay/visa",
          lastVerifiedAt: expect.any(Date),
          isFree: false,
        })
      );
    });

    it("create_visa_type accepts null for an unknown fee and processing time", async () => {
      insertValues.mockClear();
      chain.returning = () => Promise.resolve([{ id: 22 }]);
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "KI",
          type: "tourist",
          duration: null,
          processingTime: null,
          fee: null,
          i18n: [{ locale: "en", name: "Visitor Visa" }],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(insertValues).toHaveBeenCalledWith(
        expect.objectContaining({
          fee: null,
          processingTime: null,
          duration: null,
        })
      );
    });

    it("create_visa_type rejects a source that is not an http(s) URL", async () => {
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "AT",
          type: "tourist",
          duration: 90,
          processingTime: 15,
          fee: 90,
          sourceUrl: "see the consulate website",
          i18n: [{ locale: "en", name: "Tourist Visa" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/sourceUrl/);
    });

    it("update_visa_type clears a fee when null is passed", async () => {
      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_visa_type",
        { id: 12, fee: null },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({ fee: null })
      );
    });

    it("update_visa_type attaches a source and verification date", async () => {
      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_visa_type",
        {
          id: 12,
          sourceUrl: "https://mfa.gov.by/en/visa/oformlenie/",
          lastVerifiedAt: "2026-12-19T17:48:00.000Z",
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          sourceUrl: "https://mfa.gov.by/en/visa/oformlenie/",
          lastVerifiedAt: expect.any(Date),
        })
      );
    });

    // The four new visa types could not carry a source, so their fees read as
    // uncited. A rejected source has to fail loudly here: a silently dropped
    // sourceUrl is the same uncited fee with a green audit row.
    it("create_visa_type rejects a non-http source scheme", async () => {
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "AT",
          type: "tourist",
          duration: 90,
          processingTime: 15,
          fee: 90,
          sourceUrl: "ftp://bmeia.gv.at/visa",
          i18n: [{ locale: "en", name: "Tourist Visa" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/sourceUrl/);
    });

    it("create_visa_type rejects a verification date it cannot parse", async () => {
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "AT",
          type: "tourist",
          duration: 90,
          processingTime: 15,
          fee: 90,
          lastVerifiedAt: "last week",
          i18n: [{ locale: "en", name: "Tourist Visa" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/lastVerifiedAt/);
    });

    it("create_visa_type rejects an isFree that is not a boolean", async () => {
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "AT",
          type: "tourist",
          duration: 90,
          processingTime: 15,
          fee: 0,
          isFree: "yes",
          i18n: [{ locale: "en", name: "Tourist Visa" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/isFree/);
    });

    it("create_visa_type rejects a maxStay that is not a number", async () => {
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "AT",
          type: "tourist",
          duration: 90,
          processingTime: 15,
          fee: 90,
          maxStay: "ninety days",
          i18n: [{ locale: "en", name: "Tourist Visa" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/maxStay/);
    });

    it("update_visa_type clears provenance when null is passed", async () => {
      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_visa_type",
        { id: 12, sourceUrl: null, lastVerifiedAt: null },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({ sourceUrl: null, lastVerifiedAt: null })
      );
    });

    it("update_visa_type rejects an invalid source instead of writing it", async () => {
      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_visa_type",
        { id: 12, sourceUrl: "ask the embassy" },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/sourceUrl/);
      expect(updateSet).not.toHaveBeenCalled();
    });

    it("update_visa_type rejects an unparseable verification date", async () => {
      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_visa_type",
        { id: 12, lastVerifiedAt: "19/12/2026-ish" },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/lastVerifiedAt/);
    });

    it("update_visa_type requires an id", async () => {
      const result = await callMcpTool("update_visa_type", { fee: 10 }, ctx);
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/id is required/);
    });

    it("update_visa_type reports a missing row", async () => {
      resetChain([]);
      const result = await callMcpTool(
        "update_visa_type",
        { id: 404, fee: 10 },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/not found/i);
    });

    it("update_visa_type refuses an empty destinationCode or type", async () => {
      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const noDestination = await callMcpTool(
        "update_visa_type",
        { id: 12, destinationCode: "  " },
        ctx
      );
      expect(noDestination.ok).toBe(false);
      expect(noDestination.error).toMatch(/destinationCode/);

      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const noType = await callMcpTool(
        "update_visa_type",
        { id: 12, type: "" },
        ctx
      );
      expect(noType.ok).toBe(false);
      expect(noType.error).toMatch(/type cannot be empty/);
    });

    it("update_visa_type rejects a non-numeric duration, maxStay, processingTime or fee", async () => {
      for (const [field, value] of [
        ["duration", "ninety"],
        ["maxStay", "long"],
        ["processingTime", "soon"],
        ["fee", "free"],
      ] as const) {
        resetChain([
          {
            id: 12,
            destinationCode: "JP",
            type: "tourist",
            currency: "USD",
            deletedAt: null,
          },
        ]);
        const result = await callMcpTool(
          "update_visa_type",
          { id: 12, [field]: value },
          ctx
        );
        expect(result.ok).toBe(false);
        expect(result.error).toMatch(new RegExp(field));
      }
    });

    it("create_visa_type reports a failed insert", async () => {
      chain.returning = () => Promise.resolve([]);
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "AT",
          type: "tourist",
          duration: 90,
          processingTime: 15,
          fee: 90,
          i18n: [{ locale: "en", name: "Tourist Visa" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/Failed to create visa type/);
    });

    it("create_visa_type rolls the row back when its translations fail", async () => {
      chain.returning = () => Promise.resolve([{ id: 33 }]);
      let calls = 0;
      chain.values = (...args: unknown[]) => {
        calls += 1;
        if (calls === 2) throw new Error("i18n insert failed");
        insertValues(...args);
        return chain;
      };
      const result = await callMcpTool(
        "create_visa_type",
        {
          destinationCode: "AT",
          type: "tourist",
          duration: 90,
          processingTime: 15,
          fee: 90,
          i18n: [{ locale: "en", name: "Tourist Visa" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/i18n insert failed/);
      expect(invalidatePublicVisaTypes).not.toHaveBeenCalled();
    });

    it("update_visa_type rejects an isFree that is not a boolean", async () => {
      resetChain([
        {
          id: 12,
          destinationCode: "JP",
          type: "tourist",
          currency: "USD",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_visa_type",
        { id: 12, isFree: "true" },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/isFree/);
    });
  });

  describe("eligibility", () => {
    it("list_eligibility returns rows", async () => {
      resetChain([{ id: 1, passportCode: "US" }]);
      const result = await callMcpTool(
        "list_eligibility",
        { destinationCode: "JP" },
        ctx
      );
      expect(result.ok).toBe(true);
    });

    it("create_eligibility requires fields", async () => {
      const result = await callMcpTool(
        "create_eligibility",
        { destinationCode: "JP" },
        ctx
      );
      expect(result.ok).toBe(false);
    });

    it("create_eligibility succeeds", async () => {
      chain.returning = () => Promise.resolve([{ id: 33 }]);
      const result = await callMcpTool(
        "create_eligibility",
        {
          destinationCode: "JP",
          passportCode: "US",
          visaTypeId: 1,
          eligibilityStatus: "visa_required",
          i18n: [{ locale: "en", notes: "Apply online" }],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(invalidatePublicVisaTypes).toHaveBeenCalled();
      expect(logMcpAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          tool: "create_eligibility",
          entity: "eligibility",
          id: 33,
        })
      );
    });

    it("update_eligibility patches status", async () => {
      resetChain([
        {
          id: 33,
          destinationCode: "JP",
          passportCode: "US",
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_eligibility",
        { id: 33, eligibilityStatus: "visa_free" },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalled();
      expect(invalidatePublicVisaTypes).toHaveBeenCalled();
    });

    it("get_eligibility returns row", async () => {
      let n = 0;
      (chain as { then: unknown }).then = (
        onfulfilled?: ((v: unknown) => unknown) | null
      ) => {
        n += 1;
        const value =
          n === 1
            ? [{ id: 33, passportCode: "US", deletedAt: null }]
            : [{ locale: "en", notes: "n" }];
        return Promise.resolve(value).then(onfulfilled);
      };
      const result = await callMcpTool("get_eligibility", { id: 33 }, ctx);
      expect(result.ok).toBe(true);
    });
  });

  describe("blog posts", () => {
    it("create_blog_post inserts immediately and audits", async () => {
      chain.returning = () => Promise.resolve([{ id: 99 }]);

      const result = await callMcpTool(
        "create_blog_post",
        {
          slug: "hello",
          author: "Agent",
          isPublished: true,
          tagIds: [1, 2],
          i18n: [
            {
              locale: "en",
              title: "Hello",
              description: "d",
              content: "c",
            },
          ],
        },
        ctx
      );

      expect(result.ok).toBe(true);
      expect(insertValues).toHaveBeenCalled();
      expect(invalidatePublicBlog).toHaveBeenCalled();
      expect(logMcpAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          actor: "user:user_test",
          tool: "create_blog_post",
          entity: "blog_post",
          id: 99,
          result: "ok",
        })
      );
    });

    it("create_blog_post validates i18n", async () => {
      const result = await callMcpTool(
        "create_blog_post",
        { slug: "x", author: "a" },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/i18n/i);
    });

    it("list_blog_posts supports published filter", async () => {
      resetChain([{ id: 1, slug: "a", isPublished: true }]);
      const result = await callMcpTool(
        "list_blog_posts",
        { published: true, search: "a" },
        ctx
      );
      expect(result.ok).toBe(true);
    });

    it("get_blog_post by slug", async () => {
      let n = 0;
      (chain as { then: unknown }).then = (
        onfulfilled?: ((v: unknown) => unknown) | null
      ) => {
        n += 1;
        if (n === 1) {
          return Promise.resolve([
            { id: 5, slug: "hello", deletedAt: null },
          ]).then(onfulfilled);
        }
        if (n === 2) {
          return Promise.resolve([
            { locale: "en", title: "Hello", description: "d", content: "c" },
          ]).then(onfulfilled);
        }
        return Promise.resolve([{ tagId: 1 }]).then(onfulfilled);
      };
      const result = await callMcpTool("get_blog_post", { slug: "hello" }, ctx);
      expect(result.ok).toBe(true);
      expect(result.data).toMatchObject({ tagIds: [1] });
    });

    it("update_blog_post patches fields", async () => {
      resetChain([
        {
          id: 5,
          slug: "hello",
          author: "A",
          publishedAt: new Date(),
          deletedAt: null,
        },
      ]);
      const result = await callMcpTool(
        "update_blog_post",
        {
          id: 5,
          author: "B",
          i18n: [
            {
              locale: "en",
              title: "Hi",
              description: "d",
              content: "c",
            },
          ],
          tagIds: [3],
        },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(invalidatePublicBlog).toHaveBeenCalled();
    });

    it("publish_blog_post sets isPublished true when all 8 locales exist", async () => {
      let n = 0;
      (chain as { then: unknown }).then = (
        onfulfilled?: ((v: unknown) => unknown) | null
      ) => {
        n += 1;
        // First call: check locales (blogPostsI18n select)
        if (n === 1) {
          return Promise.resolve(
            VALID_LOCALES.map(locale => ({ locale }))
          ).then(onfulfilled);
        }
        // Second call: update returning
        return Promise.resolve([{ id: 9, slug: "uae-golden-visa" }]).then(
          onfulfilled
        );
      };
      chain.returning = () =>
        Promise.resolve([{ id: 9, slug: "uae-golden-visa" }]);
      const result = await callMcpTool("publish_blog_post", { id: 9 }, ctx);
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({ isPublished: true })
      );
      expect(invalidatePublicBlog).toHaveBeenCalled();
      expect(purgeBlogPostIncrementalCache).toHaveBeenCalledWith(
        "uae-golden-visa"
      );
    });

    it("unpublish_blog_post invalidates public cache", async () => {
      chain.returning = () => Promise.resolve([{ id: 9 }]);
      const result = await callMcpTool("unpublish_blog_post", { id: 9 }, ctx);
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({ isPublished: false })
      );
      expect(invalidatePublicBlog).toHaveBeenCalledTimes(1);
    });

    describe("upsert_blog_post_locale", () => {
      it("requires postId, locale, title, description, content", async () => {
        const result = await callMcpTool(
          "upsert_blog_post_locale",
          { postId: 1 },
          ctx
        );
        expect(result.ok).toBe(false);
        expect(result.error).toMatch(/locale is required/i);
      });

      it("validates locale", async () => {
        const result = await callMcpTool(
          "upsert_blog_post_locale",
          {
            postId: 1,
            locale: "invalid",
            title: "T",
            description: "D",
            content: "C",
          },
          ctx
        );
        expect(result.ok).toBe(false);
        expect(result.error).toMatch(/Invalid locale/i);
      });

      it("validates title length", async () => {
        const result = await callMcpTool(
          "upsert_blog_post_locale",
          {
            postId: 1,
            locale: "en",
            title: "x".repeat(256),
            description: "D",
            content: "C",
          },
          ctx
        );
        expect(result.ok).toBe(false);
        expect(result.error).toMatch(/title exceeds 255/i);
      });

      it("validates description length", async () => {
        const result = await callMcpTool(
          "upsert_blog_post_locale",
          {
            postId: 1,
            locale: "en",
            title: "T",
            description: "x".repeat(501),
            content: "C",
          },
          ctx
        );
        expect(result.ok).toBe(false);
        expect(result.error).toMatch(/description exceeds 500/i);
      });

      it("validates content length", async () => {
        const result = await callMcpTool(
          "upsert_blog_post_locale",
          {
            postId: 1,
            locale: "en",
            title: "T",
            description: "D",
            content: "x".repeat(51201),
          },
          ctx
        );
        expect(result.ok).toBe(false);
        expect(result.error).toMatch(/content exceeds ~50 KB/i);
      });

      it("validates metaKeywords length", async () => {
        const result = await callMcpTool(
          "upsert_blog_post_locale",
          {
            postId: 1,
            locale: "en",
            title: "T",
            description: "D",
            content: "C",
            metaKeywords: "x".repeat(501),
          },
          ctx
        );
        expect(result.ok).toBe(false);
        expect(result.error).toMatch(/metaKeywords exceeds 500/i);
      });

      it("returns error when post not found", async () => {
        resetChain([]); // post not found
        const result = await callMcpTool(
          "upsert_blog_post_locale",
          {
            postId: 999,
            locale: "en",
            title: "Title",
            description: "Desc",
            content: "Content",
          },
          ctx
        );
        expect(result.ok).toBe(false);
        expect(result.error).toMatch(/Blog post not found/i);
      });

      it("upserts locale and invalidates cache", async () => {
        // First call: post exists
        // Second call: upsert succeeds (onConflictDoUpdate returns a promise)
        let n = 0;
        (chain as { then: unknown }).then = (
          onfulfilled?: ((v: unknown) => unknown) | null
        ) => {
          n += 1;
          if (n === 1) {
            return Promise.resolve([{ id: 5, deletedAt: null }]).then(
              onfulfilled
            );
          }
          return Promise.resolve([{ id: 1 }]).then(onfulfilled);
        };
        // Mock onConflictDoUpdate to return a resolved promise
        (chain as Record<string, unknown>).onConflictDoUpdate = () =>
          Promise.resolve({});

        const result = await callMcpTool(
          "upsert_blog_post_locale",
          {
            postId: 5,
            locale: "es",
            title: "Título",
            description: "Descripción",
            content: "Contenido",
            metaKeywords: "palabras, clave",
          },
          ctx
        );
        expect(result.ok).toBe(true);
        expect(result.data).toMatchObject({ postId: 5, locale: "es" });
        expect(invalidatePublicBlog).toHaveBeenCalled();
        expect(logMcpAudit).toHaveBeenCalledWith(
          expect.objectContaining({
            tool: "upsert_blog_post_locale",
            entity: "blog_post_locale",
            id: 5,
            result: "ok",
          })
        );
      });
    });

    describe("create_blog_post validation", () => {
      it("requires at least en locale", async () => {
        const result = await callMcpTool(
          "create_blog_post",
          {
            slug: "test",
            author: "Author",
            i18n: [
              {
                locale: "es",
                title: "Título",
                description: "Desc",
                content: "Contenido",
              },
            ],
          },
          ctx
        );
        expect(result.ok).toBe(false);
        expect(result.error).toMatch(/at least.*en.*locale/i);
      });

      it("validates total payload size", async () => {
        const largeContent = "x".repeat(110000);
        const result = await callMcpTool(
          "create_blog_post",
          {
            slug: "test",
            author: "Author",
            i18n: [
              {
                locale: "en",
                title: "Title",
                description: "Desc",
                content: largeContent,
              },
            ],
          },
          ctx
        );
        expect(result.ok).toBe(false);
        expect(result.error).toMatch(/exceeds ~100 KB/i);
      });

      it("validates per-locale content size", async () => {
        const result = await callMcpTool(
          "create_blog_post",
          {
            slug: "test",
            author: "Author",
            i18n: [
              {
                locale: "en",
                title: "x".repeat(256),
                description: "Desc",
                content: "Content",
              },
            ],
          },
          ctx
        );
        expect(result.ok).toBe(false);
        expect(result.error).toMatch(/title exceeds 255/i);
      });
    });

    describe("publish_blog_post validation", () => {
      it("rejects publish when locales missing", async () => {
        let n = 0;
        (chain as { then: unknown }).then = (
          onfulfilled?: ((v: unknown) => unknown) | null
        ) => {
          n += 1;
          if (n === 1) {
            // Only en locale exists
            return Promise.resolve([{ locale: "en" }]).then(onfulfilled);
          }
          return Promise.resolve([]).then(onfulfilled);
        };

        const result = await callMcpTool("publish_blog_post", { id: 9 }, ctx);
        expect(result.ok).toBe(false);
        expect(result.error).toMatch(/missing 7 locale/i);
        expect(result.error).toMatch(/es, ar, pt, ru, de, fr, it/i);
      });

      it("allows unpublish without locale check", async () => {
        chain.returning = () => Promise.resolve([{ id: 9 }]);
        const result = await callMcpTool("unpublish_blog_post", { id: 9 }, ctx);
        expect(result.ok).toBe(true);
        expect(updateSet).toHaveBeenCalledWith(
          expect.objectContaining({ isPublished: false })
        );
      });
    });
  });

  describe("tags", () => {
    it("list_tags returns rows", async () => {
      resetChain([{ id: 1, name: "News", slug: "news" }]);
      const result = await callMcpTool("list_tags", {}, ctx);
      expect(result.ok).toBe(true);
    });

    it("get_tag by slug", async () => {
      resetChain([{ id: 1, name: "News", slug: "news" }]);
      const result = await callMcpTool("get_tag", { slug: "news" }, ctx);
      expect(result.ok).toBe(true);
    });

    it("create_tag requires name and slug", async () => {
      const result = await callMcpTool("create_tag", { name: "News" }, ctx);
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/slug/i);
    });

    it("create_tag succeeds", async () => {
      chain.returning = () => Promise.resolve([{ id: 4 }]);
      const result = await callMcpTool(
        "create_tag",
        { name: "News", slug: "news" },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(invalidatePublicBlog).toHaveBeenCalled();
    });

    it("update_tag patches name", async () => {
      resetChain([{ id: 4, name: "News", slug: "news" }]);
      const result = await callMcpTool(
        "update_tag",
        { id: 4, name: "Updates" },
        ctx
      );
      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalled();
    });
  });

  describe("localized content writes", () => {
    const visaRow = {
      id: 7,
      type: "tourist",
      currency: "USD",
      requirements: ["Valid passport"],
      documents: ["passport_copy"],
      deletedAt: null,
    };

    it("keeps the English base row untouched when Arabic requirements are written", async () => {
      resetChain([visaRow, { id: 21, locale: "ar", requirements: null }]);
      const result = await callMcpTool(
        "update_visa_type",
        {
          id: 7,
          requirements: [{ locale: "ar", text: "جواز سفر ساري" }],
        },
        ctx
      );

      expect(result.ok).toBe(true);
      const patches = updateSet.mock.calls.map(call => call[0]);
      // The base-table patch must never carry a localized requirements value.
      expect(patches[0]).not.toHaveProperty("requirements");
      // The localized write lands on the i18n row instead.
      expect(patches).toContainEqual(
        expect.objectContaining({ requirements: ["جواز سفر ساري"] })
      );
    });

    it("writes the Arabic requirements onto the locale row and reports the locale", async () => {
      resetChain([visaRow]);
      queueSelectResults(
        [visaRow], // visa type lookup
        [{ id: 21, locale: "ar", requirements: ["جواز سفر ساري"] }] // locale row
      );
      const result = await callMcpTool(
        "update_visa_type",
        { id: 7, requirements: [{ locale: "ar", text: "جواز سفر ساري" }] },
        ctx
      );

      expect(result.ok).toBe(true);
      expect(result.data).toEqual({ id: 7, localized: ["requirements:ar"] });
      const patches = updateSet.mock.calls.map(call => call[0]);
      expect(patches[0]).not.toHaveProperty("requirements");
      expect(patches).toContainEqual(
        expect.objectContaining({ requirements: ["جواز سفر ساري"] })
      );
    });

    it("carries existing localized sentences through an i18n replace", async () => {
      resetChain([visaRow]);
      queueSelectResults(
        [visaRow], // visa type lookup
        [], // the base-row update
        [{ id: 21, locale: "ar", requirements: ["قديم"], documents: null }]
      );
      const result = await callMcpTool(
        "update_visa_type",
        { id: 7, i18n: [{ locale: "ar", name: "تأشيرة سياحية" }] },
        ctx
      );

      expect(result.ok).toBe(true);
      expect(insertValues).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ locale: "ar", requirements: ["قديم"] }),
        ])
      );
    });

    it("inserts a tag name row when the locale has none yet", async () => {
      resetChain([{ id: 4, name: "News", slug: "news" }]);
      queueSelectResults(
        [{ id: 4, name: "News", slug: "news" }], // tag lookup
        [], // the tag update
        [] // no i18n row for ar
      );
      const result = await callMcpTool(
        "update_tag",
        { id: 4, names: { ar: "أخبار" } },
        ctx
      );

      expect(result.ok).toBe(true);
      expect(insertValues).toHaveBeenCalledWith(
        expect.objectContaining({ tagId: 4, locale: "ar", name: "أخبار" })
      );
    });

    it("refuses a localized sentence write when that locale has no row yet", async () => {
      resetChain([visaRow]);
      queueSelectResults(
        [visaRow], // visa type lookup
        [], // the base-row update
        [] // no ar row
      );
      const result = await callMcpTool(
        "update_visa_type",
        { id: 7, requirements: [{ locale: "ar", text: "جواز سفر ساري" }] },
        ctx
      );

      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/no ar row/i);
      // Nothing was written to the base row for this attempt.
      expect(updateSet.mock.calls.map(c => c[0])).not.toContainEqual(
        expect.objectContaining({ requirements: ["جواز سفر ساري"] })
      );
    });

    it("updates an existing tag name row instead of inserting a second one", async () => {
      resetChain([{ id: 4, name: "News", slug: "news" }]);
      queueSelectResults(
        [{ id: 4, name: "News", slug: "news" }],
        [],
        [{ id: 9, tagId: 4, locale: "ar", name: "قديم" }]
      );
      const result = await callMcpTool(
        "update_tag",
        { id: 4, names: { ar: "أخبار" } },
        ctx
      );

      expect(result.ok).toBe(true);
      expect(insertValues).not.toHaveBeenCalled();
      expect(updateSet.mock.calls.map(c => c[0])).toContainEqual(
        expect.objectContaining({ name: "أخبار" })
      );
    });

    it("rejects a mixed string and object array", async () => {
      resetChain([visaRow]);
      const result = await callMcpTool(
        "update_visa_type",
        {
          id: 7,
          requirements: ["Valid passport", { locale: "ar", text: "جواز" }],
        },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/cannot mix/i);
    });

    it("rejects a locale outside the eight shipped ones", async () => {
      resetChain([visaRow]);
      const result = await callMcpTool(
        "update_visa_type",
        { id: 7, requirements: [{ locale: "zz", text: "x" }] },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/Invalid locale/i);
    });

    it("writes tag display names per locale without touching the English name", async () => {
      resetChain([{ id: 4, name: "News", slug: "news" }]);
      const result = await callMcpTool(
        "update_tag",
        { id: 4, names: { ar: "أخبار" } },
        ctx
      );

      expect(result.ok).toBe(true);
      const patches = updateSet.mock.calls.map(call => call[0]);
      expect(patches[0]).not.toHaveProperty("name");
      expect(patches).toContainEqual(
        expect.objectContaining({ name: "أخبار" })
      );
    });

    it("rejects an unknown locale on tag names", async () => {
      resetChain([{ id: 4, name: "News", slug: "news" }]);
      const result = await callMcpTool(
        "update_tag",
        { id: 4, names: { zz: "x" } },
        ctx
      );
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/Invalid locale/i);
    });
  });

  describe("retire tools", () => {
    it("delete_country retires the row and invalidates destinations", async () => {
      resetChain([{ code: "JP", continent: "Asia", deletedAt: null }]);

      const result = await callMcpTool("delete_country", { code: "jp" }, ctx);

      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          deletedAt: expect.any(Date),
          updatedAt: expect.any(Date),
        })
      );
      expect(invalidatePublicDestinations).toHaveBeenCalledTimes(1);
      expect(logMcpAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          tool: "delete_country",
          entity: "country",
          id: "JP",
          result: "ok",
        })
      );
    });

    it("delete_country refuses a country that is unknown or already retired", async () => {
      resetChain([]);

      const result = await callMcpTool("delete_country", { code: "ZZ" }, ctx);

      expect(result.ok).toBe(false);
      expect(updateSet).not.toHaveBeenCalled();
      expect(invalidatePublicDestinations).not.toHaveBeenCalled();
    });

    it("delete_country requires a code", async () => {
      const result = await callMcpTool("delete_country", {}, ctx);
      expect(result.ok).toBe(false);
    });

    it("delete_visa_type retires the row and invalidates the visa cache", async () => {
      resetChain([{ id: 12 }]);

      const result = await callMcpTool("delete_visa_type", { id: 12 }, ctx);

      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({ deletedAt: expect.any(Date) })
      );
      expect(invalidatePublicVisaTypes).toHaveBeenCalledTimes(1);
    });

    it("delete_visa_type refuses an unknown id", async () => {
      resetChain([]);
      const result = await callMcpTool("delete_visa_type", { id: 404 }, ctx);
      expect(result.ok).toBe(false);
      expect(updateSet).not.toHaveBeenCalled();
    });

    it("delete_blog_post retires the post and purges its own page", async () => {
      resetChain([{ id: 7, slug: "japan-visa" }]);

      const result = await callMcpTool("delete_blog_post", { id: 7 }, ctx);

      expect(result.ok).toBe(true);
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({ deletedAt: expect.any(Date) })
      );
      expect(invalidatePublicBlog).toHaveBeenCalledTimes(1);
      expect(purgeBlogPostIncrementalCache).toHaveBeenCalledWith("japan-visa");
    });

    it("delete_blog_post says so when the cache purge failed", async () => {
      resetChain([{ id: 7, slug: "japan-visa" }]);
      purgeBlogPostIncrementalCache.mockResolvedValueOnce({
        success: false,
        results: {},
        error: "cache purge returned 502",
      });

      const result = await callMcpTool("delete_blog_post", { id: 7 }, ctx);

      // The write landed, so the call still succeeds; the field is what tells
      // the calling agent the public site has not caught up.
      expect(result.ok).toBe(true);
      expect(result.data).toEqual(
        expect.objectContaining({
          cachePurgeFailed: true,
          cachePurgeError: "cache purge returned 502",
        })
      );
    });

    it("delete_blog_post refuses a post that is unknown or already retired", async () => {
      resetChain([]);
      const result = await callMcpTool("delete_blog_post", { id: 7 }, ctx);
      expect(result.ok).toBe(false);
      expect(purgeBlogPostIncrementalCache).not.toHaveBeenCalled();
    });

    it("delete_eligibility retires every matching id and reports the rest", async () => {
      resetChain();
      queueSelectResults([{ id: 1 }, { id: 2 }]);

      const result = await callMcpTool(
        "delete_eligibility",
        { ids: [1, 2, 3] },
        ctx
      );

      expect(result.ok).toBe(true);
      expect(result.data).toMatchObject({
        deleted: 2,
        ids: [1, 2],
        missing: [3],
      });
      expect(updateSet).toHaveBeenCalledWith(
        expect.objectContaining({ deletedAt: expect.any(Date) })
      );
      // One invalidation for the batch, not one per rule.
      expect(invalidatePublicVisaTypes).toHaveBeenCalledTimes(1);
    });

    it("delete_eligibility reports when no id matched", async () => {
      resetChain([]);

      const result = await callMcpTool("delete_eligibility", { ids: [9] }, ctx);

      expect(result.ok).toBe(false);
      expect(updateSet).not.toHaveBeenCalled();
      expect(invalidatePublicVisaTypes).not.toHaveBeenCalled();
    });

    it("delete_eligibility requires at least one id", async () => {
      const empty = await callMcpTool("delete_eligibility", { ids: [] }, ctx);
      const missing = await callMcpTool("delete_eligibility", {}, ctx);
      expect(empty.ok).toBe(false);
      expect(missing.ok).toBe(false);
    });
  });

  describe("bulk_create_eligibility", () => {
    it("writes one rule per passport, deduplicated, in a single invalidation", async () => {
      resetChain();

      const result = await callMcpTool(
        "bulk_create_eligibility",
        {
          destinationCode: "jp",
          passportCodes: ["us", "gb", "US"],
          visaTypeId: 3,
          eligibilityStatus: "visa_free",
          maxStayDays: 90,
        },
        ctx
      );

      expect(result.ok).toBe(true);
      const rows = insertValues.mock.calls[0][0] as {
        passportCode: string;
        destinationCode: string;
        visaTypeId: number;
        eligibilityStatus: string;
        maxStayDays: number | null;
        isActive: boolean;
      }[];
      expect(rows.map(row => row.passportCode)).toEqual(["US", "GB"]);
      expect(rows[0]).toMatchObject({
        destinationCode: "JP",
        visaTypeId: 3,
        eligibilityStatus: "visa_free",
        maxStayDays: 90,
        isActive: true,
      });
      expect(invalidatePublicVisaTypes).toHaveBeenCalledTimes(1);
      expect(logMcpAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          tool: "bulk_create_eligibility",
          entity: "eligibility",
          result: "ok",
        })
      );
    });

    it("rejects an empty passport list", async () => {
      resetChain();

      const result = await callMcpTool(
        "bulk_create_eligibility",
        {
          destinationCode: "JP",
          passportCodes: [],
          visaTypeId: 3,
          eligibilityStatus: "visa_free",
        },
        ctx
      );

      expect(result.ok).toBe(false);
      expect(insertValues).not.toHaveBeenCalled();
    });

    it("requires the rule fields", async () => {
      resetChain();

      const result = await callMcpTool(
        "bulk_create_eligibility",
        { passportCodes: ["US"] },
        ctx
      );

      expect(result.ok).toBe(false);
      expect(insertValues).not.toHaveBeenCalled();
    });
  });

  describe("revalidate_public_paths", () => {
    it("expires the paths through the website and returns what it reported", async () => {
      const siteResults = {
        "/en/passport/TR": {
          "incremental-cache/BUILD/hash.cache": true,
        },
      };
      purgePublicSiteIncrementalCache.mockResolvedValue({
        success: true,
        results: siteResults,
        revalidatedTags: { visas: true },
      });

      const result = await callMcpTool(
        "revalidate_public_paths",
        { paths: ["/en/passport/TR"], tags: ["visas"] },
        ctx
      );

      expect(purgePublicSiteIncrementalCache).toHaveBeenCalledWith(
        ["/en/passport/TR"],
        ["cache"],
        ["visas"]
      );
      expect(result.ok).toBe(true);
      expect(result.data).toEqual({
        paths: ["/en/passport/TR"],
        tags: ["visas"],
        results: siteResults,
        revalidatedTags: { visas: true },
      });
    });

    it("sends no tags when the caller gives none", async () => {
      purgePublicSiteIncrementalCache.mockResolvedValue({
        success: true,
        results: { "/en": { key: true } },
        revalidatedTags: {},
      });

      await callMcpTool("revalidate_public_paths", { paths: ["/en"] }, ctx);

      expect(purgePublicSiteIncrementalCache).toHaveBeenCalledWith(
        ["/en"],
        ["cache"],
        []
      );
    });

    it("refuses anything that is not a path on this site", async () => {
      const rejected = [
        "https://example.com/en",
        "//example.com/en",
        "en/passport/TR",
        "/en/../admin",
        "/en/./passport",
        "/en/passport TR",
        "",
      ];

      for (const path of rejected) {
        const result = await callMcpTool(
          "revalidate_public_paths",
          { paths: [path] },
          ctx
        );
        expect(result.ok).toBe(false);
      }

      expect(purgePublicSiteIncrementalCache).not.toHaveBeenCalled();
    });

    it("refuses a tag that is not an identifier", async () => {
      const result = await callMcpTool(
        "revalidate_public_paths",
        { paths: ["/en"], tags: ["blog OR *"] },
        ctx
      );

      expect(result.ok).toBe(false);
      expect(purgePublicSiteIncrementalCache).not.toHaveBeenCalled();
    });

    it("caps the number of paths in one call", async () => {
      const paths = Array.from({ length: 51 }, (_, i) => `/en/p${i}`);

      const result = await callMcpTool(
        "revalidate_public_paths",
        { paths },
        ctx
      );

      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/at most 50/);
      expect(purgePublicSiteIncrementalCache).not.toHaveBeenCalled();
    });

    it("reports the purge failure instead of a bare success", async () => {
      purgePublicSiteIncrementalCache.mockResolvedValue({
        success: false,
        results: {},
        error: "cache purge returned 503",
      });

      const result = await callMcpTool(
        "revalidate_public_paths",
        { paths: ["/en"] },
        ctx
      );

      expect(result.ok).toBe(false);
      expect(result.error).toBe("cache purge returned 503");
    });

    it("fails the call when the website reports a path it could not delete", async () => {
      purgePublicSiteIncrementalCache.mockResolvedValue({
        success: true,
        results: { "/en": { key: false }, "/es": { key: true } },
        revalidatedTags: {},
      });

      const result = await callMcpTool(
        "revalidate_public_paths",
        { paths: ["/en", "/es"] },
        ctx
      );

      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/1 path/);
      expect(result.data).toMatchObject({ paths: ["/en", "/es"] });
    });
  });

  it("rejects unknown tools", async () => {
    const result = await callMcpTool("drop_country_table", { id: 1 }, ctx);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/not found/i);
  });
});
