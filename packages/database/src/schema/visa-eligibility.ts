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
    // HAZ-231: Partial covering index for existence checks (visa_free/on_arrival)
    // Supports optimized EXISTS subqueries in getDestinationContinents, getVisaStatsForDestinations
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
