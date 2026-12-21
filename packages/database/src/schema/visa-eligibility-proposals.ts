import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  unique,
} from "drizzle-orm/sqlite-core";

import { countries } from "./countries";
import { visaTypes } from "./visa-types";

/**
 * A row the two live sources disagree about. Nothing here reaches a visa page
 * until an admin approves it; the consensus path in the ingestion job writes
 * straight to `visa_eligibility` and never touches this table.
 */
export const PROPOSAL_STATES = ["pending", "approved", "rejected"] as const;

export type ProposalState = (typeof PROPOSAL_STATES)[number];

/**
 * Which source decided the pair when the two disagree. "authority" is not one of the
 * two datasets: it is an official page an editor read, which outranks both.
 */
export const PROPOSAL_SOURCES = ["travelnow", "riedel", "authority"] as const;

export type ProposalSource = (typeof PROPOSAL_SOURCES)[number];

export const PROPOSAL_CHANGE_KINDS = [
  "status",
  "max_stay",
  "status_and_max_stay",
  "missing_rule",
] as const;

export type ProposalChangeKind = (typeof PROPOSAL_CHANGE_KINDS)[number];

export const visaEligibilityProposals = sqliteTable(
  "visa_eligibility_proposals",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    destinationCode: text("destination_code")
      .references(() => countries.code)
      .notNull(),
    passportCode: text("passport_code")
      .references(() => countries.code)
      .notNull(),
    visaTypeId: integer("visa_type_id")
      .references(() => visaTypes.id)
      .notNull(),
    /** What `visa_eligibility` held when the disagreement was detected. */
    currentStatus: text("current_status"),
    currentMaxStayDays: integer("current_max_stay_days"),
    travelnowStatus: text("travelnow_status").notNull(),
    travelnowMaxStayDays: integer("travelnow_max_stay_days"),
    travelnowObservedAt: integer("travelnow_observed_at", {
      mode: "timestamp",
    }).notNull(),
    riedelStatus: text("riedel_status").notNull(),
    riedelMaxStayDays: integer("riedel_max_stay_days"),
    riedelObservedAt: integer("riedel_observed_at", {
      mode: "timestamp",
    }).notNull(),
    riedelRevision: text("riedel_revision"),
    changeKind: text("change_kind").notNull(),
    /**
     * Bumped only when the compared values move. A decision carries the version
     * the reviewer saw, so a proposal that changed under the queue cannot be
     * approved or rejected against values nobody read. An unchanged re-ingest
     * leaves it alone, so a re-run never invalidates a pending decision.
     */
    version: integer("version").default(1).notNull(),
    state: text("state").default("pending").notNull(),
    detectedAt: integer("detected_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .$onUpdate(() => sql`(strftime('%s', 'now'))`)
      .notNull(),
    /** Who approved or rejected it, and when. Set only by a human decision. */
    decidedBy: text("decided_by"),
    decidedAt: integer("decided_at", { mode: "timestamp" }),
    decisionNote: text("decision_note"),
    /** The source whose values were written when the proposal was approved. */
    appliedSource: text("applied_source"),
  },
  table => [
    unique("uq_visa_eligibility_proposals_rule").on(
      table.destinationCode,
      table.passportCode,
      table.visaTypeId
    ),
    index("idx_visa_eligibility_proposals_state").on(
      table.state,
      table.detectedAt
    ),
  ]
);

export type VisaEligibilityProposal =
  typeof visaEligibilityProposals.$inferSelect;
export type NewVisaEligibilityProposal =
  typeof visaEligibilityProposals.$inferInsert;
