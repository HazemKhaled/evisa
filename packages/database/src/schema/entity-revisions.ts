import { sql } from "drizzle-orm";
import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

import { countries } from "./countries";
import { visaTypes } from "./visa-types";

/**
 * Pending change sets for countries (MCP writes; publish applies).
 */
export const countryPendingRevisions = pgTable("country_pending_revisions", {
  id: serial("id").primaryKey(),
  countryCode: text("country_code")
    .references(() => countries.code)
    .notNull(),
  /** Locale this revision targets; null means country-level fields only. */
  locale: text("locale"),
  /** JSON object of field → { before, after }. */
  fieldDiffs: text("field_diffs").notNull(),
  authorMachineId: text("author_machine_id").notNull(),
  reason: text("reason"),
  /** pending | approved | rejected | rolled_back */
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at")
    .default(sql`now()`)
    .notNull(),
  reviewedAt: timestamp("reviewed_at"),
  reviewedByUserId: text("reviewed_by_user_id"),
});

/**
 * Pending change sets for visa types (MCP writes; publish applies).
 */
export const visaTypePendingRevisions = pgTable("visa_type_pending_revisions", {
  id: serial("id").primaryKey(),
  visaTypeId: integer("visa_type_id")
    .references(() => visaTypes.id)
    .notNull(),
  locale: text("locale"),
  fieldDiffs: text("field_diffs").notNull(),
  authorMachineId: text("author_machine_id").notNull(),
  reason: text("reason"),
  /** pending | approved | rejected | rolled_back */
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at")
    .default(sql`now()`)
    .notNull(),
  reviewedAt: timestamp("reviewed_at"),
  reviewedByUserId: text("reviewed_by_user_id"),
});

export type CountryPendingRevision =
  typeof countryPendingRevisions.$inferSelect;
export type NewCountryPendingRevision =
  typeof countryPendingRevisions.$inferInsert;
export type VisaTypePendingRevision =
  typeof visaTypePendingRevisions.$inferSelect;
export type NewVisaTypePendingRevision =
  typeof visaTypePendingRevisions.$inferInsert;
