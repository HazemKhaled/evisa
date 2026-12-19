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
      detectedAt: row.detectedAt.toISOString(),
    })),
  };
}

/** Counts by state, for the admin header and the periodic nudge. */
export async function getProposalCounts(): Promise<{
  pending: number;
  approved: number;
  rejected: number;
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
  };
}

async function loadPendingProposal(id: number) {
  const db = getDb();
  const [proposal] = await db
    .select()
    .from(visaEligibilityProposals)
    .where(
      and(
        eq(visaEligibilityProposals.id, id),
        eq(visaEligibilityProposals.state, "pending")
      )
    )
    .limit(1);
  if (!proposal) {
    throw new ProposalError(
      `No pending proposal with id ${id}. It may already have been decided.`
    );
  }
  return proposal;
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
  const note = normaliseNote(input.note);
  if (!input.actor || !input.actor.trim()) {
    throw new ProposalError("actor is required");
  }

  const proposal = await loadPendingProposal(id);
  const db = getDb();
  const decidedAt = new Date();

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

  await db
    .update(visaEligibilityProposals)
    .set({
      state: "approved",
      decidedBy: input.actor,
      decidedAt,
      decisionNote: note,
      appliedSource: source,
    })
    .where(eq(visaEligibilityProposals.id, id));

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
  const note = normaliseNote(input.note);
  if (!input.actor || !input.actor.trim()) {
    throw new ProposalError("actor is required");
  }

  const proposal = await loadPendingProposal(id);
  const db = getDb();
  const decidedAt = new Date();

  await db
    .update(visaEligibilityProposals)
    .set({
      state: "rejected",
      decidedBy: input.actor,
      decidedAt,
      decisionNote: note,
      appliedSource: null,
    })
    .where(eq(visaEligibilityProposals.id, id));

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
