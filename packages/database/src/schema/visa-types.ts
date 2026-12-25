import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  unique,
} from "drizzle-orm/sqlite-core";

import { countries } from "./countries";

export const visaTypes = sqliteTable(
  "visa_types",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    destinationCode: text("destination_code")
      .references(() => countries.code)
      .notNull(),
    type: text("type").notNull(), // e.g., "tourist", "business", "transit", "student"
    duration: integer("duration"), // Duration in days; null = unknown per HAZ-89
    maxStay: integer("max_stay"), // Maximum stay duration in days
    processingTime: integer("processing_time"), // Processing time in days; null = unknown per HAZ-89
    fee: real("fee"), // Fee in USD; null = unknown per HAZ-89
    currency: text("currency").default("USD").notNull(),
    requiresInterview: integer("requires_interview", { mode: "boolean" })
      .default(false)
      .notNull(),
    isMultiEntry: integer("is_multi_entry", { mode: "boolean" })
      .default(false)
      .notNull(),
    requirements: text("requirements", { mode: "json" }).$type<string[]>(), // JSON array of requirement strings
    documents: text("documents", { mode: "json" }).$type<string[]>(), // JSON array of document type strings
    isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
    /**
     * Who the type applies to. "passport" (the default) means the answer lives
     * in visa_eligibility, one row per passport. "all" means the type is open
     * to every passport and carries its own answer, so it has no eligibility
     * rows at all: the matrix cannot express it, and a sentinel passport code
     * is impossible because passport_code is a foreign key to countries.
     */
    eligibilityScope: text("eligibility_scope")
      .default("passport")
      .notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .$onUpdate(() => sql`(strftime('%s', 'now'))`)
      .notNull(),
    deletedAt: integer("deleted_at", { mode: "timestamp" }),
    isFree: integer("is_free", { mode: "boolean" }).default(false).notNull(), // Explicit free flag; requires sourceUrl to display as Free
    sourceUrl: text("source_url"), // Official source for fee/requirements verification
    lastVerifiedAt: integer("last_verified_at", { mode: "timestamp" }), // Verification timestamp
    // Max stay provenance, kept separate from the human verification pair above:
    // a dataset-sourced stay length must not mark the record as human-verified.
    maxStaySourceUrl: text("max_stay_source_url"),
    maxStayUpdatedAt: integer("max_stay_updated_at", { mode: "timestamp" }),
  },
  table => [
    unique().on(table.destinationCode, table.type),
    // Hotspot: lookup by destination + type
    index("idx_visa_types_destination_type").on(
      table.destinationCode,
      table.type
    ),
  ]
);

export const visaTypesI18n = sqliteTable(
  "visa_types_i18n",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    visaTypeId: integer("visa_type_id")
      .references(() => visaTypes.id)
      .notNull(),
    locale: text("locale").notNull(), // e.g., "en", "ar", "es"
    name: text("name").notNull(),
    description: text("description"),
    // Localized requirement and document sentences. Null means "use the base
    // row", so the English columns on `visa_types` stay the source of truth and
    // a localized write never overwrites them.
    requirements: text("requirements", { mode: "json" }).$type<string[]>(),
    documents: text("documents", { mode: "json" }).$type<string[]>(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .$onUpdate(() => sql`(strftime('%s', 'now'))`)
      .notNull(),
  },
  table => [
    unique().on(table.visaTypeId, table.locale),
    index("idx_visa_types_i18n_type_locale").on(table.visaTypeId, table.locale),
  ]
);

// Type definitions for JSON fields
export type VisaRequirement = string; // e.g., "Valid passport", "Passport photos"
export type DocumentType = string; // e.g., "passport_copy", "photos", "flight_booking"

export type VisaType = typeof visaTypes.$inferSelect;
export type NewVisaType = typeof visaTypes.$inferInsert;
export type VisaTypeI18n = typeof visaTypesI18n.$inferSelect;
export type NewVisaTypeI18n = typeof visaTypesI18n.$inferInsert;
