# Database Schema Documentation

**Last Updated**: December 2024  
**Version**: 1.0  
**Status**: Production Deployed

Complete Drizzle ORM schema for Cloudflare D1 (SQLite) database.

---

## 📊 Schema Overview

```
packages/database/src/schema/
├── countries.ts           # Countries (destinations & passports)
├── visa-types.ts          # Visa types per destination
├── visa-eligibility.ts    # Passport × Destination × Visa relationships
├── blog-posts.ts          # Travel blog content
├── affiliate-partners.ts  # Visa service partners
└── index.ts               # Exports
```

---

## 🌍 Countries Table

**File**: `countries.ts`  
**Purpose**: Core country data - used for both destinations and passport countries.

```typescript
export const countries = sqliteTable(
  "countries",
  {
    code: text("code").primaryKey(), // ISO 3166-1 alpha-2 (e.g., 'US', 'AE', 'JP')
    continent: text("continent").notNull(), // 'Africa', 'Asia', 'Europe', etc.
    region: text("region"), // Subregion (e.g., 'Western Europe')
    heroImage: text("hero_image"), // Unsplash/hero image URL
    flagImage: text("flag_image"), // Flag SVG/PNG URL
    isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
    isPopular: integer("is_popular", { mode: "boolean" })
      .default(false)
      .notNull(),
    popularityScore: integer("popularity_score").default(0).notNull(),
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
    index("idx_countries_is_active").on(table.isActive),
    index("idx_countries_is_popular").on(table.isPopular),
    index("idx_countries_continent").on(table.continent),
  ]
);
```

### Countries I18n Table

```typescript
export const countriesI18n = sqliteTable(
  "countries_i18n",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    countryCode: text("country_code")
      .references(() => countries.code)
      .notNull(),
    locale: text("locale").notNull(), // 'en', 'ar', 'es', 'pt', 'ru', 'de', 'fr', 'it'
    name: text("name").notNull(), // Localized country name
    nameLong: text("name_long"), // Official/formal name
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
    index("idx_countries_i18n_locale").on(table.locale),
  ]
);
```

### TypeScript Types

```typescript
export type Country = typeof countries.$inferSelect;
export type NewCountry = typeof countries.$inferInsert;
export type CountryI18n = typeof countriesI18n.$inferSelect;
export type NewCountryI18n = typeof countriesI18n.$inferInsert;

// Combined type for queries with JOIN
export type CountryWithI18n = Country & {
  name: string; // Localized (fallback to English)
  nameLong?: string;
  about?: string;
};
```

---

## 🛂 Visa Types Table

**File**: `visa-types.ts`  
**Purpose**: Visa options available for each destination.

```typescript
export const visaTypes = sqliteTable(
  "visa_types",
  {
    id: text("id").primaryKey(), // UUID or slug (e.g., 'ae-tourist')
    destinationCode: text("destination_code")
      .references(() => countries.code)
      .notNull(),
    name: text("name").notNull(), // 'Tourist Visa', 'Business Visa'
    slug: text("slug").notNull(), // URL-friendly (e.g., 'tourist')
    description: text("description"), // Detailed description
    processingTime: integer("processing_time").notNull(), // Days
    fee: integer("fee").notNull(), // Fee amount (cents or base unit)
    currency: text("currency").notNull(), // 'USD', 'EUR', 'AED'
    validity: integer("validity").notNull(), // Visa validity in days
    stayDuration: integer("stay_duration").notNull(), // Max stay in days
    entryType: text("entry_type", {
      enum: ["single", "multiple", "transit"],
    }).notNull(),
    category: text("category").notNull(), // 'tourism', 'business', 'transit', 'study', 'work'
    requirements: text("requirements", { mode: "json" })
      .$type<string[]>()
      .notNull(),
    isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
    isPopular: integer("is_popular", { mode: "boolean" })
      .default(false)
      .notNull(),
    displayOrder: integer("display_order").default(0).notNull(),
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
    index("idx_visa_types_destination_active").on(
      table.destinationCode,
      table.isActive
    ),
    index("idx_visa_types_category").on(table.category),
    index("idx_visa_types_slug").on(table.slug),
  ]
);
```

### Visa Types I18n Table

```typescript
export const visaTypesI18n = sqliteTable(
  "visa_types_i18n",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    visaTypeId: text("visa_type_id")
      .references(() => visaTypes.id)
      .notNull(),
    locale: text("locale").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    requirements: text("requirements", { mode: "json" }).$type<string[]>(),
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
    index("idx_visa_types_i18n_visa_locale").on(table.visaTypeId, table.locale),
  ]
);
```

### TypeScript Types

```typescript
export type VisaType = typeof visaTypes.$inferSelect;
export type NewVisaType = typeof visaTypes.$inferInsert;
export type VisaTypeI18n = typeof visaTypesI18n.$inferSelect;
export type NewVisaTypeI18n = typeof visaTypesI18n.$inferInsert;

export type VisaTypeWithI18n = VisaType & {
  name: string; // Localized
  description?: string;
  requirements: string[]; // Localized
};
```

---

## 🔗 Visa Eligibility Table

**File**: `visa-eligibility.ts`  
**Purpose**: Many-to-many relationship defining visa requirements for passport-destination-visa combinations.

```typescript
export const visaEligibility = sqliteTable(
  "visa_eligibility",
  {
    id: text("id").primaryKey(), // UUID
    passportCountryCode: text("passport_country_code")
      .references(() => countries.code)
      .notNull(),
    destinationCode: text("destination_code")
      .references(() => countries.code)
      .notNull(),
    visaTypeId: text("visa_type_id")
      .references(() => visaTypes.id)
      .notNull(),
    eligibilityStatus: text("eligibility_status", {
      enum: ["visa_free", "visa_on_arrival", "visa_required", "not_allowed"],
    }).notNull(),
    maxStayDays: integer("max_stay_days"), // For visa_free/on_arrival
    notes: text("notes"), // Special conditions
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
    unique().on(
      table.passportCountryCode,
      table.destinationCode,
      table.visaTypeId
    ),
    index("idx_visa_eligibility_passport_dest").on(
      table.passportCountryCode,
      table.destinationCode
    ),
    index("idx_visa_eligibility_dest_visa").on(
      table.destinationCode,
      table.visaTypeId
    ),
    index("idx_visa_eligibility_status").on(table.eligibilityStatus),
  ]
);
```

### TypeScript Types

```typescript
export type VisaEligibility = typeof visaEligibility.$inferSelect;
export type NewVisaEligibility = typeof visaEligibility.$inferInsert;

export type VisaEligibilityWithDetails = VisaEligibility & {
  visaType: VisaTypeWithI18n;
  destination: CountryWithI18n;
  passportCountry: CountryWithI18n;
};

export type EligibilityStatus =
  "visa_free" | "visa_on_arrival" | "visa_required" | "not_allowed";
```

---

## 📝 Blog Posts Table

**File**: `blog-posts.ts`  
**Purpose**: Travel blog content with MDX support and rich metadata.

```typescript
export const blogPosts = sqliteTable(
  "blog_posts",
  {
    slug: text("slug").primaryKey(), // URL-friendly unique identifier
    locale: text("locale").notNull(), // Content language
    title: text("title").notNull(),
    description: text("description").notNull(), // Meta description
    content: text("content").notNull(), // MDX content
    destinationCode: text("destination_code") // Associated destination
      .references(() => countries.code),
    passportCode: text("passport_code") // Relevant passport
      .references(() => countries.code),
    relatedVisaTypeIds: text("related_visa_type_ids", { mode: "json" })
      .$type<string[]>()
      .default([]),
    tags: text("tags", { mode: "json" }).$type<string[]>().default([]),
    image: text("image"), // Featured image URL
    imageAlt: text("image_alt"), // Alt text for accessibility
    publishedAt: integer("published_at", { mode: "timestamp" }),
    isPublished: integer("is_published", { mode: "boolean" })
      .default(false)
      .notNull(),
    isFeatured: integer("is_featured", { mode: "boolean" })
      .default(false)
      .notNull(),
    readingTime: integer("reading_time"), // Estimated minutes
    authorName: text("author_name"),
    authorAvatar: text("author_avatar"),
    seoTitle: text("seo_title"), // Override for SEO
    seoDescription: text("seo_description"), // Override for SEO
    canonicalUrl: text("canonical_url"), // For cross-posting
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
    index("idx_blog_posts_locale_published").on(
      table.locale,
      table.isPublished
    ),
    index("idx_blog_posts_destination").on(table.destinationCode),
    index("idx_blog_posts_published_at").on(table.publishedAt),
    index("idx_blog_posts_featured").on(table.isFeatured),
    index("idx_blog_posts_tags").on(table.tags), // SQLite JSON1 extension
  ]
);
```

### TypeScript Types

```typescript
export type BlogPost = typeof blogPosts.$inferSelect;
export type NewBlogPost = typeof blogPosts.$inferInsert;

export type BlogPostWithRelations = BlogPost & {
  destination?: CountryWithI18n;
  passport?: CountryWithI18n;
  relatedVisas: VisaTypeWithI18n[];
};
```

---

## 🤝 Affiliate Partners Table

**File**: `affiliate-partners.ts`  
**Purpose**: Visa service agency partners with URL templates for application links.

```typescript
export const affiliatePartners = sqliteTable(
  "affiliate_partners",
  {
    id: text("id").primaryKey(), // UUID
    name: text("name").notNull(), // Partner display name
    logoUrl: text("logo_url"), // Partner logo
    websiteUrl: text("website_url"), // Partner website
    urlTemplate: text("url_template").notNull(), // Template with placeholders
    // Placeholders: {destinationCode}, {passportCode}, {visaTypeId}, {utm_source}, {utm_medium}, {utm_campaign}
    utmSource: text("utm_source").default("gettravelvisa").notNull(),
    utmMedium: text("utm_medium").default("affiliate").notNull(),
    utmCampaign: text("utm_campaign"),
    supportedDestinations: text("supported_destinations", { mode: "json" })
      .$type<string[]>()
      .default([]), // ISO codes, empty = all
    supportedVisaTypes: text("supported_visa_types", { mode: "json" })
      .$type<string[]>()
      .default([]), // Visa type IDs, empty = all
    commissionRate: integer("commission_rate"), // Basis points (e.g., 2000 = 20%)
    isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
    priority: integer("priority").default(0).notNull(), // Display priority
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
    index("idx_affiliate_partners_active").on(table.isActive),
    index("idx_affiliate_partners_priority").on(table.priority),
  ]
);
```

### URL Template Examples

```typescript
// Example templates:
// "https://partner.com/apply?dest={destinationCode}&passport={passportCode}&visa={visaTypeId}&utm_source={utm_source}&utm_medium={utm_medium}&utm_campaign={utm_campaign}"
// "https://visa-agency.com/{destinationCode}/{visaTypeId}?ref=gtv&passport={passportCode}"
```

### TypeScript Types

```typescript
export type AffiliatePartner = typeof affiliatePartners.$inferSelect;
export type NewAffiliatePartner = typeof affiliatePartners.$inferInsert;
```

---

## 🔗 Relationships Diagram

```
┌─────────────┐       ┌──────────────────┐       ┌─────────────┐
│  countries  │◀──────│  visa_eligibility │──────▶│ visa_types  │
│             │       │                  │       │             │
│ code (PK)   │       │ passport_code    │       │ id (PK)     │
│ continent   │       │ destination_code │       │ dest_code   │
│ region      │       │ visa_type_id     │       │ name        │
│ hero_image  │       │ eligibility_status│      │ fee         │
│ flag_image  │       │ max_stay_days    │       │ validity    │
│ is_popular  │       │ notes            │       │ requirements│
└─────────────┘       └──────────────────┘       └─────────────┘
       ▲                                                    ▲
       │                                                    │
       │              ┌──────────────────┐                  │
       └──────────────│  countries_i18n  │◀─────────────────┘
                      │                  │
                      │ country_code (FK)│
                      │ locale           │
                      │ name             │
                      │ about            │
                      └──────────────────┘
```

---

## 📈 Key Indexes for Performance

### Countries

```sql
-- Primary lookup by active/popular
CREATE INDEX idx_countries_is_active ON countries(is_active);
CREATE INDEX idx_countries_is_popular ON countries(is_popular);
CREATE INDEX idx_countries_continent ON countries(continent);

-- Composite for catalog queries
CREATE INDEX idx_countries_catalog ON countries(is_active, is_popular, popularity_score DESC)
WHERE is_active = 1 AND deleted_at IS NULL;
```

### Countries I18n

```sql
-- Primary lookup by country + locale
CREATE UNIQUE INDEX idx_countries_i18n_unique ON countries_i18n(country_code, locale);
CREATE INDEX idx_countries_i18n_locale ON countries_i18n(locale);
```

### Visa Types

```sql
-- Destination visa lookup
CREATE INDEX idx_visa_types_dest_active ON visa_types(destination_code, is_active)
WHERE is_active = 1 AND deleted_at IS NULL;

-- Category filtering
CREATE INDEX idx_visa_types_category ON visa_types(category);
```

### Visa Eligibility (Critical for Performance)

```sql
-- Core eligibility query: passport × destination
CREATE INDEX idx_visa_eligibility_passport_dest
  ON visa_eligibility(passport_country_code, destination_code)
  WHERE is_active = 1 AND deleted_at IS NULL;

-- Destination visa types with eligibility
CREATE INDEX idx_visa_eligibility_dest_visa
  ON visa_eligibility(destination_code, visa_type_id)
  WHERE is_active = 1 AND deleted_at IS NULL;

-- Status filtering
CREATE INDEX idx_visa_eligibility_status
  ON visa_eligibility(eligibility_status)
  WHERE is_active = 1 AND deleted_at IS NULL;
```

### Blog Posts

```sql
-- Published posts by locale
CREATE INDEX idx_blog_posts_locale_pub ON blog_posts(locale, is_published, published_at DESC)
WHERE is_published = 1 AND deleted_at IS NULL;

-- Destination filtering
CREATE INDEX idx_blog_posts_dest ON blog_posts(destination_code)
WHERE is_published = 1 AND deleted_at IS NULL;

-- Tag filtering (requires JSON1 extension)
CREATE INDEX idx_blog_posts_tags ON blog_posts(tags);
```

---

## 🔄 Migration Commands

### Generate Migrations

```bash
# From packages/database
pnpm db:generate

# Or from root
pnpm --filter @repo/database db:generate
```

### Apply Migrations (Local)

```bash
pnpm db:migrate
```

### Apply Migrations (Production)

```bash
pnpm db:migrate:remote
```

### Drizzle Studio (Visual DB)

```bash
pnpm db:studio
```

---

## 🌱 Seed Data

### Development Seed Script

```typescript
// packages/database/scripts/seed.ts
import { db } from "../src/connection";
import {
  countries,
  countriesI18n,
  visaTypes,
  visaTypesI18n,
  visaEligibility,
} from "../src/schema";

async function seed() {
  // 1. Insert countries (top 25 destinations + major passport countries)
  await db.insert(countries).values([
    {
      code: "AE",
      continent: "Asia",
      region: "Western Asia",
      heroImage: "/uae.jpg",
      flagImage: "/flags/ae.svg",
      isActive: true,
      isPopular: true,
      popularityScore: 95,
    },
    {
      code: "US",
      continent: "North America",
      region: "Northern America",
      heroImage: "/usa.jpg",
      flagImage: "/flags/us.svg",
      isActive: true,
      isPopular: true,
      popularityScore: 90,
    },
    // ... more countries
  ]);

  // 2. Insert i18n names (all 8 languages)
  await db.insert(countriesI18n).values([
    {
      countryCode: "AE",
      locale: "en",
      name: "United Arab Emirates",
      about: "Modern metropolis meets ancient tradition",
    },
    {
      countryCode: "AE",
      locale: "ar",
      name: "الإمارات العربية المتحدة",
      about: "عصرنة تلتقي بالتقاليد العريقة",
    },
    // ... all locales for all countries
  ]);

  // 3. Insert visa types per destination
  await db.insert(visaTypes).values([
    {
      id: "ae-tourist",
      destinationCode: "AE",
      name: "Tourist Visa",
      slug: "tourist",
      processingTime: 3,
      fee: 10000,
      currency: "USD",
      validity: 30,
      stayDuration: 30,
      entryType: "single",
      category: "tourism",
      requirements: ["Passport", "Photo", "Hotel booking"],
      isActive: true,
      isPopular: true,
    },
    // ... more visa types
  ]);

  // 4. Insert visa eligibility (passport × destination × visa)
  await db.insert(visaEligibility).values([
    {
      id: "us-ae-tourist",
      passportCountryCode: "US",
      destinationCode: "AE",
      visaTypeId: "ae-tourist",
      eligibilityStatus: "visa_on_arrival",
      maxStayDays: 30,
      isActive: true,
    },
    {
      id: "in-ae-tourist",
      passportCountryCode: "IN",
      destinationCode: "AE",
      visaTypeId: "ae-tourist",
      eligibilityStatus: "visa_required",
      isActive: true,
    },
    // ... thousands of combinations
  ]);
}

seed().catch(console.error);
```

---

## 📝 Schema Conventions

### Naming

- **Tables**: snake_case, plural (`countries`, `visa_types`)
- **Columns**: snake_case (`created_at`, `destination_code`)
- **Primary Keys**: `code` for countries (ISO), `id` (UUID) for others
- **Foreign Keys**: `{table}_code` or `{table}_id`
- **Indexes**: `idx_{table}_{columns}`

### Soft Deletes

- All tables have `deleted_at` timestamp
- Queries must filter: `WHERE deleted_at IS NULL`
- Use `isActive` boolean for business logic, `deleted_at` for audit

### Timestamps

- `created_at`: Set on insert, never changes
- `updated_at`: Auto-updated via `.$onUpdate()`
- Stored as Unix timestamps (integer) for SQLite compatibility

### Multilingual Content

- Core tables: language-agnostic data (codes, numbers, booleans)
- I18n tables: Separate table per entity (`{entity}_i18n`)
- Composite unique key: `(entity_id, locale)`
- Fallback: Application-level fallback to English

### JSON Columns

- Use `text(..., { mode: 'json' }).$type<T[]>()`
- SQLite JSON1 extension for querying
- Store arrays of strings (tags, requirements, visa IDs)

---

## 🔗 Related Documentation

- [Service Layer API](./service-layer-api.md) - How services use this schema
- [Architecture Overview](./architecture-overview.md) - Database in system context
- [Implemented Features](./implemented-features.md) - Features powered by this schema
- [Deployment Guide](./deployment-guide.md) - Migration deployment
