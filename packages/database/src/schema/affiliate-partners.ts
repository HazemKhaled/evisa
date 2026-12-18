import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  unique,
} from "drizzle-orm/sqlite-core";

import { visaTypes } from "./visa-types";

export const affiliatePartners = sqliteTable(
  "affiliate_partners",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(), // e.g., "iVisa", "Veeza.ai", "Airalo"
    domain: text("domain").notNull(), // e.g., "www.visa.com", "veezaportal.com", "airalo.com"
    baseUrl: text("base_url").notNull(), // The main URL for the partner
    slug: text("slug").notNull(), // e.g., "iVisa", "veezaportal", "airalo"
    logoUrl: text("logo_url"), // Optional logo URL
    commissionRate: real("commission_rate"), // Percentage commission
    isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
    isAvailable: integer("is_available", { mode: "boolean" })
      .default(true)
      .notNull(),
    priority: integer("priority").default(0).notNull(),
    countryRestrictions: text("country_restrictions"), // ISO country codes comma-separated, or "*" for all
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .$onUpdate(() => sql`(strftime('%s', 'now'))`)
      .notNull(),
    deletedAt: integer("deleted_at", { mode: "timestamp" }),
  },
  table => [unique().on(table.slug)]
);

export const visaTypeAffiliatePartners = sqliteTable(
  "visa_type_affiliate_partners",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    visaTypeId: integer("visa_type_id")
      .references(() => visaTypes.id)
      .notNull(),
    affiliatePartnerId: integer("affiliate_partner_id")
      .references(() => affiliatePartners.id)
      .notNull(),
    isAvailable: integer("is_available", { mode: "boolean" })
      .default(true)
      .notNull(),
    isPrimary: integer("is_primary", { mode: "boolean" })
      .default(false)
      .notNull(),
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
    unique().on(table.visaTypeId, table.affiliatePartnerId),
    // Hotspot: partner lookup per visa type
    index("idx_vtap_visa_type").on(table.visaTypeId),
  ]
);

// Type definitions
export type AffiliatePartner = typeof affiliatePartners.$inferSelect;
export type NewAffiliatePartner = typeof affiliatePartners.$inferInsert;
export type VisaTypeAffiliatePartner =
  typeof visaTypeAffiliatePartners.$inferSelect;
export type NewVisaTypeAffiliatePartner =
  typeof visaTypeAffiliatePartners.$inferInsert;
