import {
  and,
  count,
  eq,
  getDb,
  isNull,
  type ProposalSource,
  visaEligibility,
  visaEligibilityProposals,
} from "@repo/database";

/**
 * One implementation of the proposal queue, shared by the admin screen and the
 * admin MCP tools so both enforce the same rules: only a pending proposal can
 * be decided, the approver chooses which source wins, and the decision records
 * who decided and when.
 */

export interface ProposalDecisionInput {
  id: number;
  actor: string;
  source?: ProposalSource;
  note?: string | null;
  /**
   * The proposal version the reviewer was looking at. The decision is refused
   * if the row has moved on since, so a value nobody read is never applied.
   */
  expectedVersion: number;
}

export interface ProposalDecisionResult {
  id: number;
  state: "approved" | "rejected";
  destinationCode: string;
  passportCode: string;
  visaTypeId: number;
  decidedBy: string;
  decidedAt: string;
  appliedStatus?: string;
  appliedMaxStayDays?: number | null;
}

export class ProposalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProposalError";
  }
}

/**
 * The row changed under the reviewer: the ingest bumped its version, or another
 * reviewer decided it. Nothing is written; the queue re-renders the new values.
 */
export class ProposalConflictError extends ProposalError {
  readonly id: number;

  constructor(id: number) {
    super(
      `Proposal ${id} changed while you were deciding it. Review the new values and decide again.`
    );
    this.name = "ProposalConflictError";
    this.id = id;
  }
}

const PROPOSAL_SOURCES = ["travelnow", "riedel"] as const;

export function parseProposalSource(value: unknown): ProposalSource {
  if (typeof value === "string" && PROPOSAL_SOURCES.includes(value as never)) {
    return value as ProposalSource;
  }
  throw new ProposalError(
    `source must be one of ${PROPOSAL_SOURCES.join(", ")}`
  );
}

export function parseProposalId(value: unknown): number {
  const id =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : Number.NaN;
  if (!Number.isInteger(id) || id <= 0) {
    throw new ProposalError("id must be a positive integer");
  }
  return id;
}

export function parseProposalVersion(value: unknown): number {
  const version =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : Number.NaN;
  if (!Number.isInteger(version) || version < 1) {
    throw new ProposalError("version must be a positive integer");
  }
  return version;
}

function normaliseNote(note: string | null | undefined): string | null {
  if (note === undefined || note === null) {
    return null;
  }
  const trimmed = note.trim();
  if (trimmed.length > 500) {
    throw new ProposalError("note must be 500 characters or fewer");
  }
  return trimmed || null;
}

export interface PendingProposalRow {
  id: number;
  destinationCode: string;
  passportCode: string;
  visaTypeId: number;
  currentStatus: string | null;
  currentMaxStayDays: number | null;
  travelnowStatus: string;
  travelnowMaxStayDays: number | null;
  riedelStatus: string;
  riedelMaxStayDays: number | null;
  changeKind: string;
  version: number;
  detectedAt: string;
}

export interface PendingProposalFilters {
  destinationCode?: string;
  passportCode?: string;
  limit?: number;
}

/** Pending proposals, oldest first, with the fields a reviewer decides on. */
export async function listPendingProposals(
  filters: PendingProposalFilters = {}
): Promise<{ total: number; rows: PendingProposalRow[] }> {
  const db = getDb();
  const conditions = [eq(visaEligibilityProposals.state, "pending")];
  if (filters.destinationCode) {
    conditions.push(
      eq(
        visaEligibilityProposals.destinationCode,
        filters.destinationCode.trim().toUpperCase()
      )
    );
  }
  if (filters.passportCode) {
    conditions.push(
      eq(
        visaEligibilityProposals.passportCode,
        filters.passportCode.trim().toUpperCase()
      )
    );
  }

  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 200);

  const [rows, totals] = await Promise.all([
    db
      .select()
      .from(visaEligibilityProposals)
      .where(and(...conditions))
      .orderBy(visaEligibilityProposals.detectedAt)
      .limit(limit),
    db
      .select({ value: count() })
      .from(visaEligibilityProposals)
      .where(and(...conditions)),
  ]);

  return {
    total: Number(totals[0]?.value ?? 0),
    rows: rows.map(row => ({
      id: row.id,
      destinationCode: row.destinationCode,
      passportCode: row.passportCode,
      visaTypeId: row.visaTypeId,
      currentStatus: row.currentStatus,
      currentMaxStayDays: row.currentMaxStayDays,
      travelnowStatus: row.travelnowStatus,
      travelnowMaxStayDays: row.travelnowMaxStayDays,
      riedelStatus: row.riedelStatus,
      riedelMaxStayDays: row.riedelMaxStayDays,
      changeKind: row.changeKind,
      version: row.version,
      detectedAt: row.detectedAt.toISOString(),
    })),
  };
}

/** Counts by state, for the admin header and the periodic nudge. */
export async function getProposalCounts(): Promise<{
  pending: number;
  approved: number;
  rejected: number;
  /**
   * Closed without a decision: an authority rule now covers the pair, so the
   * disagreement the proposal was filed for is settled. Counted here so it is
   * visible instead of vanishing from the totals.
   */
  superseded: number;
}> {
  const db = getDb();
  const rows = await db
    .select({ state: visaEligibilityProposals.state, value: count() })
    .from(visaEligibilityProposals)
    .groupBy(visaEligibilityProposals.state);

  const byState = new Map(rows.map(row => [row.state, Number(row.value)]));
  return {
    pending: byState.get("pending") ?? 0,
    approved: byState.get("approved") ?? 0,
    rejected: byState.get("rejected") ?? 0,
    superseded: byState.get("superseded") ?? 0,
  };
}

/**
 * Approve a pending proposal: write the chosen source's values to
 * `visa_eligibility` and record who approved it and when. Returns the values
 * that were actually applied.
 */
export async function approveProposal(
  input: ProposalDecisionInput
): Promise<ProposalDecisionResult> {
  const id = parseProposalId(input.id);
  const source = parseProposalSource(input.source);
  const expectedVersion = parseProposalVersion(input.expectedVersion);
  const note = normaliseNote(input.note);
  if (!input.actor || !input.actor.trim()) {
    throw new ProposalError("actor is required");
  }

  const db = getDb();
  const decidedAt = new Date();

  // One statement claims the row and checks the version at the same time. If the
  // ingest bumped the version, or another reviewer already decided it, nothing
  // is returned and nothing is written - there is no read-then-write window for
  // a changed proposal to slip through.
  const claimed = await db
    .update(visaEligibilityProposals)
    .set({
      state: "approved",
      decidedBy: input.actor,
      decidedAt,
      decisionNote: note,
      appliedSource: source,
    })
    .where(
      and(
        eq(visaEligibilityProposals.id, id),
        eq(visaEligibilityProposals.state, "pending"),
        eq(visaEligibilityProposals.version, expectedVersion)
      )
    )
    .returning({
      destinationCode: visaEligibilityProposals.destinationCode,
      passportCode: visaEligibilityProposals.passportCode,
      visaTypeId: visaEligibilityProposals.visaTypeId,
      travelnowStatus: visaEligibilityProposals.travelnowStatus,
      travelnowMaxStayDays: visaEligibilityProposals.travelnowMaxStayDays,
      riedelStatus: visaEligibilityProposals.riedelStatus,
      riedelMaxStayDays: visaEligibilityProposals.riedelMaxStayDays,
    });

  const proposal = claimed[0];
  if (!proposal) {
    throw new ProposalConflictError(id);
  }

  const appliedStatus =
    source === "travelnow" ? proposal.travelnowStatus : proposal.riedelStatus;
  const appliedMaxStayDays =
    source === "travelnow"
      ? proposal.travelnowMaxStayDays
      : proposal.riedelMaxStayDays;

  await db
    .insert(visaEligibility)
    .values({
      destinationCode: proposal.destinationCode,
      passportCode: proposal.passportCode,
      visaTypeId: proposal.visaTypeId,
      eligibilityStatus: appliedStatus,
      maxStayDays: appliedMaxStayDays,
      lastUpdated: decidedAt,
      updatedAt: decidedAt,
      isActive: true,
      deletedAt: null,
    })
    .onConflictDoUpdate({
      target: [
        visaEligibility.destinationCode,
        visaEligibility.passportCode,
        visaEligibility.visaTypeId,
      ],
      set: {
        eligibilityStatus: appliedStatus,
        maxStayDays: appliedMaxStayDays,
        lastUpdated: decidedAt,
        updatedAt: decidedAt,
      },
      where: and(
        isNull(visaEligibility.deletedAt),
        eq(visaEligibility.isActive, true)
      ),
    });

  return {
    id,
    state: "approved",
    destinationCode: proposal.destinationCode,
    passportCode: proposal.passportCode,
    visaTypeId: proposal.visaTypeId,
    decidedBy: input.actor,
    decidedAt: decidedAt.toISOString(),
    appliedStatus,
    appliedMaxStayDays,
  };
}

/** Reject a pending proposal: no visa data changes, the decision is recorded. */
export async function rejectProposal(
  input: ProposalDecisionInput
): Promise<ProposalDecisionResult> {
  const id = parseProposalId(input.id);
  const expectedVersion = parseProposalVersion(input.expectedVersion);
  const note = normaliseNote(input.note);
  if (!input.actor || !input.actor.trim()) {
    throw new ProposalError("actor is required");
  }

  const db = getDb();
  const decidedAt = new Date();

  // Same version gate as approval: a rejection must dismiss the disagreement the
  // reviewer read, not one that has changed since.
  const claimed = await db
    .update(visaEligibilityProposals)
    .set({
      state: "rejected",
      decidedBy: input.actor,
      decidedAt,
      decisionNote: note,
      appliedSource: null,
    })
    .where(
      and(
        eq(visaEligibilityProposals.id, id),
        eq(visaEligibilityProposals.state, "pending"),
        eq(visaEligibilityProposals.version, expectedVersion)
      )
    )
    .returning({
      destinationCode: visaEligibilityProposals.destinationCode,
      passportCode: visaEligibilityProposals.passportCode,
      visaTypeId: visaEligibilityProposals.visaTypeId,
    });

  const proposal = claimed[0];
  if (!proposal) {
    throw new ProposalConflictError(id);
  }

  return {
    id,
    state: "rejected",
    destinationCode: proposal.destinationCode,
    passportCode: proposal.passportCode,
    visaTypeId: proposal.visaTypeId,
    decidedBy: input.actor,
    decidedAt: decidedAt.toISOString(),
  };
}
