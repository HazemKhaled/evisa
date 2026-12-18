import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  unique,
} from "drizzle-orm/sqlite-core";

export const countries = sqliteTable(
  "countries",
  {
    code: text("code").primaryKey(), // ISO 3166-1 alpha-2
    continent: text("continent").notNull(), // e.g., "Africa", "Asia", "Europe"
    region: text("region"), // e.g., "Western Europe", "Southeast Asia"
    heroImage: text("hero_image"), // Unsplash or other hero image URL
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
  table => [index("idx_countries_is_active").on(table.isActive)]
);

export const countriesI18n = sqliteTable(
  "countries_i18n",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    countryCode: text("country_code")
      .references(() => countries.code)
      .notNull(),
    locale: text("locale").notNull(), // e.g., "en", "ar", "es"
    name: text("name").notNull(),
    name_long: text("name_long"), // Official/formal country name
    about: text("about"), // 2-line catchy description
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .$onUpdate(() => sql`(strftime('%s', 'now'))`)
      .notNull(),
  },
  table => [
    unique().on(table.countryCode, table.locale),
    index("idx_countries_i18n_country_locale").on(
      table.countryCode,
      table.locale
    ),
  ]
);

export type Country = typeof countries.$inferSelect;
export type NewCountry = typeof countries.$inferInsert;
export type CountryI18n = typeof countriesI18n.$inferSelect;
export type NewCountryI18n = typeof countriesI18n.$inferInsert;
