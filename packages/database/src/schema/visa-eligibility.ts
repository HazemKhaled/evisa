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

export const visaEligibility = sqliteTable(
  "visa_eligibility",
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
    eligibilityStatus: text("eligibility_status").notNull(), // "required", "visa_free", "on_arrival", "eta", "not_allowed"
    maxStayDays: integer("max_stay_days"), // For visa-free or visa-on-arrival
    lastUpdated: integer("last_updated", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .notNull(),
    isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
    // Where an editor verified this row against an official page, and when.
    // Null means dataset-sourced, which is what most rows still are.
    sourceUrl: text("source_url"),
    lastVerifiedAt: integer("last_verified_at", { mode: "timestamp" }),
    // A dated rule: the status holds only between these two. Null means the rule
    // is not time-limited as far as we know. A row past valid_until must not keep
    // asserting its status; the ingest is meant to queue it for re-verification.
    validFrom: integer("valid_from", { mode: "timestamp" }),
    validUntil: integer("valid_until", { mode: "timestamp" }),
    // What kind of source the row rests on: "authority" for a page an editor read,
    // "aggregate" for the two community datasets the ingest reads. Null means
    // neither, and the row renders as unverified.
    sourceKind: text("source_kind"),
    // One URL for an authority row, both for an aggregate one.
    sourceUrls: text("source_urls", { mode: "json" }).$type<string[]>(),

    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .$onUpdate(() => sql`(strftime('%s', 'now'))`)
      .notNull(),
    deletedAt: integer("deleted_at", { mode: "timestamp" }),
  },
  table => [
    // Ensure unique eligibility rule for each destination-passport-visa combination
    unique().on(table.destinationCode, table.passportCode, table.visaTypeId),
    // Hotspot: lookup by passport + destination (visa eligibility queries)
    index("idx_visa_eligibility_passport_destination").on(
      table.passportCode,
      table.destinationCode
    ),
    // Hotspot: the destinations catalog probes "does this destination have any
    // visa-free / on-arrival rule" once per country (EXISTS subquery in
    // country-service). Without this the probe can only use the passport-first
    // index and reads the whole table.
    index("idx_visa_eligibility_destination_status").on(
      table.destinationCode,
      table.eligibilityStatus,
      table.isActive
    ),
    // HAZ-231: Partial covering index for existence checks (visa_free/on_arrival)
    // Supports optimized EXISTS subqueries in getDestinationContinents, getVisaStatsForDestinations
    // The non-partial index above already exists in production and serves any
    // query that does not filter on those statuses; dropping it is a separate
    // decision that should follow a rows_read measurement, not this PR.
    index("idx_visa_eligibility_dest_status_active")
      .on(
        table.destinationCode,
        table.eligibilityStatus,
        table.isActive,
        table.deletedAt
      )
      .where(
        sql`eligibility_status IN ('visa_free', 'on_arrival') AND is_active = 1 AND deleted_at IS NULL`
      ),
  ]
);

export const visaEligibilityI18n = sqliteTable(
  "visa_eligibility_i18n",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    visaEligibilityId: integer("visa_eligibility_id")
      .references(() => visaEligibility.id)
      .notNull(),
    locale: text("locale").notNull(), // e.g., "en", "ar", "es"
    notes: text("notes"),
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .$onUpdate(() => sql`(strftime('%s', 'now'))`)
      .notNull(),
  },
  table => [unique().on(table.visaEligibilityId, table.locale)]
);

export type VisaEligibility = typeof visaEligibility.$inferSelect;
export type NewVisaEligibility = typeof visaEligibility.$inferInsert;
export type VisaEligibilityI18n = typeof visaEligibilityI18n.$inferSelect;
export type NewVisaEligibilityI18n = typeof visaEligibilityI18n.$inferInsert;
