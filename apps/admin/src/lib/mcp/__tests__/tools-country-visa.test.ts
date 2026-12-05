/**
 * @jest-environment node
 */
import { logMcpAudit } from "../audit";
import { callMcpTool } from "../tools";

const insertValues = jest.fn();
const updateSet = jest.fn();

const chain: Record<string, unknown> = {};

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
    returning: () => Promise.resolve([{ id: 77 }]),
    set: (...args: unknown[]) => {
      updateSet(...args);
      return chain;
    },
  });

  (chain as { then: unknown }).then = (
    onfulfilled?: ((v: unknown) => unknown) | null
  ) => Promise.resolve(selectResult).then(onfulfilled);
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

jest.mock("../../public-site-cache", () => ({
  invalidatePublicDestinations: jest.fn(),
  invalidatePublicVisaTypes: jest.fn(),
  invalidatePublicBlog: jest.fn(),
}));

describe("MCP country/visa tools", () => {
  const ctx = { machineId: "mch_publisher" };
  const prevPublisher = process.env.MCP_PUBLISHER_MACHINE_IDS;

  beforeEach(() => {
    jest.clearAllMocks();
    resetChain();
    process.env.MCP_PUBLISHER_MACHINE_IDS = "mch_publisher";
  });

  afterEach(() => {
    process.env.MCP_PUBLISHER_MACHINE_IDS = prevPublisher;
  });

  it("rejects non-publisher for propose_change_to_country", async () => {
    const result = await callMcpTool(
      "propose_change_to_country",
      { code: "AE", changes: { about: "x" } },
      { machineId: "mch_other" }
    );
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/Publisher/i);
  });

  it("propose_change_to_country inserts pending revision without live update", async () => {
    let n = 0;
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => {
      n += 1;
      if (n === 1) {
        return Promise.resolve([
          {
            code: "AE",
            continent: "Asia",
            region: null,
            heroImage: null,
            isActive: true,
            deletedAt: null,
          },
        ]).then(onfulfilled);
      }
      return Promise.resolve([
        {
          id: 1,
          countryCode: "AE",
          locale: "en",
          name: "UAE",
          name_long: null,
          about: "old",
        },
      ]).then(onfulfilled);
    };
    chain.returning = () => Promise.resolve([{ id: 501 }]);

    const result = await callMcpTool(
      "propose_change_to_country",
      {
        code: "ae",
        locale: "en",
        changes: { about: "new about" },
        reason: "update",
      },
      ctx
    );

    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({
      revisionId: 501,
      status: "pending",
      liveUnchanged: true,
    });
    expect(insertValues).toHaveBeenCalled();
    expect(updateSet).not.toHaveBeenCalled();
  });

  it("publish_country_revision applies after values and audits", async () => {
    let n = 0;
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => {
      n += 1;
      if (n === 1) {
        return Promise.resolve([
          {
            id: 501,
            countryCode: "AE",
            locale: "en",
            status: "pending",
            fieldDiffs: JSON.stringify({
              about: { before: "old", after: "new" },
            }),
          },
        ]).then(onfulfilled);
      }
      return Promise.resolve([
        {
          id: 9,
          countryCode: "AE",
          locale: "en",
          name: "UAE",
          about: "old",
        },
      ]).then(onfulfilled);
    };

    const result = await callMcpTool(
      "publish_country_revision",
      { revisionId: 501, approved_by: "Alaa" },
      ctx
    );

    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({
      appliedRevisionIds: [501],
      approvedBy: "Alaa",
    });
    expect(updateSet).toHaveBeenCalled();
    expect(logMcpAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tool: "publish_country_revision",
        approvedBy: "Alaa",
        result: "ok",
      })
    );
  });

  it("rollback_country_revision restores before values", async () => {
    let n = 0;
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => {
      n += 1;
      if (n === 1) {
        return Promise.resolve([
          {
            id: 501,
            countryCode: "AE",
            locale: "en",
            status: "approved",
            fieldDiffs: JSON.stringify({
              about: { before: "old", after: "new" },
            }),
          },
        ]).then(onfulfilled);
      }
      return Promise.resolve([
        {
          id: 9,
          countryCode: "AE",
          locale: "en",
          name: "UAE",
          about: "new",
        },
      ]).then(onfulfilled);
    };

    const result = await callMcpTool(
      "rollback_country_revision",
      { revisionId: 501, approved_by: "Alaa" },
      ctx
    );

    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({ status: "rolled_back" });
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ about: "old" })
    );
  });

  it("create_visa_type_draft forces isActive false", async () => {
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => Promise.resolve([{ code: "AE", deletedAt: null }]).then(onfulfilled);
    chain.returning = () => Promise.resolve([{ id: 88 }]);

    const result = await callMcpTool(
      "create_visa_type_draft",
      {
        destinationCode: "AE",
        type: "tourist",
        duration: 30,
        processingTime: 5,
        fee: 100,
        i18n: [{ locale: "en", name: "Tourist" }],
      },
      ctx
    );

    expect(result.ok).toBe(true);
    expect(insertValues).toHaveBeenCalled();
    const inserted = insertValues.mock.calls[0][0] as { isActive: boolean };
    expect(inserted.isActive).toBe(false);
  });

  it("publish_visa_revision activates an inactive draft", async () => {
    let n = 0;
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => {
      n += 1;
      if (n === 1) {
        return Promise.resolve([
          { id: 88, isActive: false, deletedAt: null },
        ]).then(onfulfilled);
      }
      // pending revisions empty
      return Promise.resolve([]).then(onfulfilled);
    };

    const result = await callMcpTool(
      "publish_visa_revision",
      { id: 88, approved_by: "Alaa" },
      ctx
    );

    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({
      path: "draft_to_active",
      isActive: true,
      approvedBy: "Alaa",
    });
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: true })
    );
  });

  it("publish_visa_revision applies pending revision and audits", async () => {
    let n = 0;
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) => {
      n += 1;
      if (n === 1) {
        return Promise.resolve([
          {
            id: 12,
            visaTypeId: 88,
            locale: "en",
            status: "pending",
            fieldDiffs: JSON.stringify({
              fee: { before: 100, after: 120 },
            }),
          },
        ]).then(onfulfilled);
      }
      return Promise.resolve([]).then(onfulfilled);
    };

    const result = await callMcpTool(
      "publish_visa_revision",
      { revisionId: 12, approved_by: "Alaa" },
      ctx
    );

    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({
      path: "pending_revision_applied",
      appliedRevisionIds: [12],
    });
    expect(logMcpAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tool: "publish_visa_revision",
        approvedBy: "Alaa",
        result: "ok",
      })
    );
  });

  it("rollback_visa_revision restores before values", async () => {
    (chain as { then: unknown }).then = (
      onfulfilled?: ((v: unknown) => unknown) | null
    ) =>
      Promise.resolve([
        {
          id: 12,
          visaTypeId: 88,
          locale: null,
          status: "approved",
          fieldDiffs: JSON.stringify({
            fee: { before: 100, after: 120 },
          }),
        },
      ]).then(onfulfilled);

    const result = await callMcpTool(
      "rollback_visa_revision",
      { revisionId: 12, approved_by: "Alaa" },
      ctx
    );

    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({ status: "rolled_back" });
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ fee: 100 })
    );
  });

  it("still rejects create_country and delete tools", async () => {
    await expect(
      callMcpTool("create_country", { code: "XX" }, ctx)
    ).resolves.toMatchObject({ ok: false });
    await expect(
      callMcpTool("delete_visa_type", { id: 1 }, ctx)
    ).resolves.toMatchObject({ ok: false });
  });
});
