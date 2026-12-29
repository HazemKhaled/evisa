/**
 * @jest-environment node
 */
import {
  approveProposal,
  getProposalCounts,
  listPendingProposals,
  parseProposalId,
  parseProposalSource,
  parseProposalVersion,
  ProposalConflictError,
  ProposalError,
  rejectProposal,
} from "../visa-proposals";

const queue: unknown[] = [];
const calls: string[] = [];

function makeChain(): unknown {
  const proxyTarget = function proxyTarget(): void {
    return undefined;
  };
  const proxy: unknown = new Proxy(proxyTarget as unknown as object, {
    get(_target, property) {
      if (property === "then") {
        return (resolve: (value: unknown) => void) => resolve(queue.shift());
      }
      return (...args: unknown[]) => {
        calls.push(`${String(property)}(${args.length})`);
        return proxy;
      };
    },
    apply() {
      return proxy;
    },
  });
  return proxy;
}

const db = makeChain();

jest.mock("@repo/database", () => ({
  getDb: () => db,
  and: (...conditions: unknown[]) => ({ and: conditions }),
  eq: (left: unknown, right: unknown) => ({ eq: [left, right] }),
  isNull: (value: unknown) => ({ isNull: value }),
  count: () => "count",
  visaEligibility: {
    destinationCode: "destinationCode",
    passportCode: "passportCode",
    visaTypeId: "visaTypeId",
    deletedAt: "deletedAt",
    isActive: "isActive",
  },
  visaEligibilityProposals: {
    id: "id",
    state: "state",
    version: "version",
    detectedAt: "detectedAt",
    destinationCode: "destinationCode",
    passportCode: "passportCode",
    visaTypeId: "visaTypeId",
    travelnowStatus: "travelnowStatus",
    travelnowMaxStayDays: "travelnowMaxStayDays",
    riedelStatus: "riedelStatus",
    riedelMaxStayDays: "riedelMaxStayDays",
  },
}));

const NOW = new Date("2026-12-19T12:00:00Z");

function pendingRow(
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    id: 7,
    destinationCode: "CN",
    passportCode: "SA",
    visaTypeId: 4,
    currentStatus: "required",
    currentMaxStayDays: null,
    travelnowStatus: "required",
    travelnowMaxStayDays: null,
    riedelStatus: "visa_free",
    riedelMaxStayDays: 30,
    changeKind: "status",
    version: 1,
    state: "pending",
    detectedAt: NOW,
    ...overrides,
  };
}

describe("visa proposal decisions", () => {
  beforeEach(() => {
    queue.length = 0;
    calls.length = 0;
  });

  it("approves with the travelnow values and records the approver", async () => {
    queue.push([pendingRow()], undefined);

    const result = await approveProposal({
      id: 7,
      source: "travelnow",
      actor: "user_test",
      expectedVersion: 1,
      note: "government page confirms",
    });

    expect(result).toMatchObject({
      id: 7,
      state: "approved",
      destinationCode: "CN",
      passportCode: "SA",
      visaTypeId: 4,
      appliedStatus: "required",
      appliedMaxStayDays: null,
      decidedBy: "user_test",
    });
    expect(result.decidedAt).toEqual(expect.any(String));
    expect(calls.some(call => call.startsWith("update("))).toBe(true);
  });

  it("approves with the Riedel values when that source wins", async () => {
    queue.push([pendingRow()], undefined);

    const result = await approveProposal({
      id: 7,
      source: "riedel",
      actor: "user_test",
      expectedVersion: 1,
    });

    expect(result).toMatchObject({
      appliedStatus: "visa_free",
      appliedMaxStayDays: 30,
    });
  });

  it("refuses an id that is not pending or has moved on", async () => {
    queue.push([]);

    await expect(
      approveProposal({
        id: 7,
        source: "riedel",
        actor: "user_test",
        expectedVersion: 1,
      })
    ).rejects.toThrow(ProposalConflictError);
  });

  it("refuses a decision against a version that is no longer current", async () => {
    // The row moved to version 2 while the reviewer was looking at 1: the
    // version-gated update matches nothing, so nothing is written.
    queue.push([]);

    await expect(
      approveProposal({
        id: 7,
        source: "travelnow",
        actor: "user_test",
        expectedVersion: 1,
      })
    ).rejects.toThrow(/changed while you were deciding/);
    expect(calls.some(call => call.startsWith("insert("))).toBe(false);
  });

  it("applies a decision whose version still matches", async () => {
    queue.push([pendingRow({ version: 4 })], undefined);

    const result = await approveProposal({
      id: 7,
      source: "riedel",
      actor: "user_test",
      expectedVersion: 4,
    });

    expect(result).toMatchObject({
      state: "approved",
      appliedStatus: "visa_free",
    });
    expect(calls.some(call => call.startsWith("insert("))).toBe(true);
  });

  it("refuses a source it does not know", async () => {
    await expect(
      approveProposal({
        id: 7,
        source: "wikipedia" as never,
        actor: "user_test",
        expectedVersion: 1,
      })
    ).rejects.toThrow(ProposalError);
  });

  it("requires an actor", async () => {
    await expect(
      approveProposal({
        id: 7,
        source: "riedel",
        actor: "  ",
        expectedVersion: 1,
      })
    ).rejects.toThrow(/actor is required/);
  });

  it("rejects a note longer than the limit", async () => {
    await expect(
      approveProposal({
        id: 7,
        source: "riedel",
        actor: "user_test",
        expectedVersion: 1,
        note: "x".repeat(501),
      })
    ).rejects.toThrow(/500 characters/);
  });

  it("rejects a proposal without touching visa data", async () => {
    queue.push([pendingRow()]);

    const result = await rejectProposal({
      id: 7,
      actor: "user_test",
      expectedVersion: 1,
      note: "keep the stored rule",
    });

    expect(result).toMatchObject({
      id: 7,
      state: "rejected",
      decidedBy: "user_test",
    });
    expect(calls.some(call => call.startsWith("insert("))).toBe(false);
  });

  it("parses ids and sources strictly", () => {
    expect(parseProposalId("12")).toBe(12);
    expect(() => parseProposalId("abc")).toThrow(ProposalError);
    expect(() => parseProposalId(0)).toThrow(ProposalError);
    expect(parseProposalSource("riedel")).toBe("riedel");
    expect(() => parseProposalSource("other")).toThrow(ProposalError);
    expect(parseProposalVersion("3")).toBe(3);
    expect(() => parseProposalVersion(0)).toThrow(ProposalError);
    expect(() => parseProposalVersion("1.5")).toThrow(ProposalError);
  });
});

describe("proposal queue reads", () => {
  beforeEach(() => {
    queue.length = 0;
    calls.length = 0;
  });

  it("lists pending proposals with the values a reviewer decides on", async () => {
    queue.push([pendingRow()], [{ value: 1 }]);

    const queueResult = await listPendingProposals({ limit: 25 });

    expect(queueResult.total).toBe(1);
    expect(queueResult.rows[0]).toMatchObject({
      id: 7,
      destinationCode: "CN",
      passportCode: "SA",
      travelnowStatus: "required",
      riedelStatus: "visa_free",
      riedelMaxStayDays: 30,
    });
  });

  it("counts proposals by state", async () => {
    queue.push([
      { state: "pending", value: 3 },
      { state: "approved", value: 2 },
    ]);

    await expect(getProposalCounts()).resolves.toEqual({
      pending: 3,
      approved: 2,
      rejected: 0,
      superseded: 0,
    });
  });
});
