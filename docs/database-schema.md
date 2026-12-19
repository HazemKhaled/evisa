# Database Schema Documentation

**Last Updated**: December 2026  
**Version**: 2.0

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

## 🗄️ Tables

`packages/database/src/schema/*.ts` is the source of truth. The tables below are the schema as it
stands in this commit, generated from those files; when they disagree, the Drizzle definitions
win. Twelve tables across five schema files.

Content tables are split: the base table holds language-neutral columns and the matching `_i18n`
table holds per-locale text (`en`, `ar`, `es`, ...).

### `affiliate_partners`

**Drizzle export**: `affiliatePartners` in `packages/database/src/schema/affiliate-partners.ts`

| Column                 | Field                 | Type    | Notes                                  |
| ---------------------- | --------------------- | ------- | -------------------------------------- |
| `id`                   | `id`                  | integer | autoincrement                          |
| `name`                 | `name`                | text    | not null                               |
| `domain`               | `domain`              | text    | not null                               |
| `base_url`             | `baseUrl`             | text    | not null                               |
| `slug`                 | `slug`                | text    | not null                               |
| `logo_url`             | `logoUrl`             | text    |                                        |
| `commission_rate`      | `commissionRate`      | real    |                                        |
| `is_active`            | `isActive`            | integer | not null; mode: boolean; default true  |
| `is_available`         | `isAvailable`         | integer | not null; mode: boolean; default true  |
| `priority`             | `priority`            | integer | not null; default 0                    |
| `country_restrictions` | `countryRestrictions` | text    |                                        |
| `created_at`           | `createdAt`           | integer | not null; mode: timestamp; default now |
| `updated_at`           | `updatedAt`           | integer | not null; mode: timestamp; default now |
| `deleted_at`           | `deletedAt`           | integer | mode: timestamp                        |

### `visa_type_affiliate_partners`

**Drizzle export**: `visaTypeAffiliatePartners` in `packages/database/src/schema/affiliate-partners.ts`

| Column                 | Field                | Type    | Notes                                  |
| ---------------------- | -------------------- | ------- | -------------------------------------- |
| `id`                   | `id`                 | integer | autoincrement                          |
| `visa_type_id`         | `visaTypeId`         | integer | not null; FK -> visaTypes.id           |
| `affiliate_partner_id` | `affiliatePartnerId` | integer | not null; FK -> affiliatePartners.id   |
| `is_available`         | `isAvailable`        | integer | not null; mode: boolean; default true  |
| `is_primary`           | `isPrimary`          | integer | not null; mode: boolean; default false |
| `created_at`           | `createdAt`          | integer | not null; mode: timestamp; default now |
| `updated_at`           | `updatedAt`          | integer | not null; mode: timestamp; default now |
| `deleted_at`           | `deletedAt`          | integer | mode: timestamp                        |

Indexes: `idx_vtap_visa_type` on table.visaTypeId

### `blog_posts`

**Drizzle export**: `blogPosts` in `packages/database/src/schema/blog-posts.ts`

| Column         | Field          | Type    | Notes                                  |
| -------------- | -------------- | ------- | -------------------------------------- |
| `id`           | `id`           | integer | autoincrement                          |
| `slug`         | `slug`         | text    | not null; unique                       |
| `author`       | `author`       | text    | not null                               |
| `destinations` | `destinations` | text    |                                        |
| `passports`    | `passports`    | text    |                                        |
| `image`        | `image`        | text    |                                        |
| `published_at` | `publishedAt`  | integer | not null; mode: timestamp              |
| `is_published` | `isPublished`  | integer | not null; mode: boolean; default true  |
| `created_at`   | `createdAt`    | integer | not null; mode: timestamp; default now |
| `updated_at`   | `updatedAt`    | integer | not null; mode: timestamp; default now |
| `deleted_at`   | `deletedAt`    | integer | mode: timestamp                        |

Indexes: `idx_blog_posts_published_at` on table.isPublished, table.publishedAt

### `blog_posts_i18n`

**Drizzle export**: `blogPostsI18n` in `packages/database/src/schema/blog-posts.ts`

| Column          | Field          | Type    | Notes                                  |
| --------------- | -------------- | ------- | -------------------------------------- |
| `id`            | `id`           | integer | autoincrement                          |
| `post_id`       | `postId`       | integer | not null; FK -> blogPosts.id           |
| `locale`        | `locale`       | text    | not null                               |
| `title`         | `title`        | text    | not null                               |
| `description`   | `description`  | text    | not null                               |
| `content`       | `content`      | text    | not null                               |
| `meta_keywords` | `metaKeywords` | text    |                                        |
| `created_at`    | `createdAt`    | integer | not null; mode: timestamp; default now |
| `updated_at`    | `updatedAt`    | integer | not null; mode: timestamp; default now |

Indexes: `idx_blog_posts_i18n_post_locale` on table.postId, table.locale

### `blog_tags`

**Drizzle export**: `blogTags` in `packages/database/src/schema/blog-posts.ts`

| Column       | Field       | Type    | Notes                                  |
| ------------ | ----------- | ------- | -------------------------------------- |
| `id`         | `id`        | integer | autoincrement                          |
| `post_id`    | `postId`    | integer | not null; FK -> blogPosts.id           |
| `tag_id`     | `tagId`     | integer | not null; FK -> blogTags.id            |
| `created_at` | `createdAt` | integer | not null; mode: timestamp; default now |

### `blog_post_tags`

**Drizzle export**: `blogPostTags` in `packages/database/src/schema/blog-posts.ts`

| Column       | Field       | Type    | Notes                                  |
| ------------ | ----------- | ------- | -------------------------------------- |
| `id`         | `id`        | integer | autoincrement                          |
| `post_id`    | `postId`    | integer | not null; FK -> blogPosts.id           |
| `tag_id`     | `tagId`     | integer | not null; FK -> blogTags.id            |
| `created_at` | `createdAt` | integer | not null; mode: timestamp; default now |

### `countries`

**Drizzle export**: `countries` in `packages/database/src/schema/countries.ts`

| Column       | Field       | Type    | Notes                                  |
| ------------ | ----------- | ------- | -------------------------------------- |
| `code`       | `code`      | text    | PK                                     |
| `continent`  | `continent` | text    | not null                               |
| `region`     | `region`    | text    |                                        |
| `hero_image` | `heroImage` | text    |                                        |
| `is_active`  | `isActive`  | integer | not null; mode: boolean; default true  |
| `created_at` | `createdAt` | integer | not null; mode: timestamp; default now |
| `updated_at` | `updatedAt` | integer | not null; mode: timestamp; default now |
| `deleted_at` | `deletedAt` | integer | mode: timestamp                        |

Indexes: `idx_countries_is_active` on table.isActive

### `countries_i18n`

**Drizzle export**: `countriesI18n` in `packages/database/src/schema/countries.ts`

| Column         | Field         | Type    | Notes                                  |
| -------------- | ------------- | ------- | -------------------------------------- |
| `id`           | `id`          | integer | autoincrement                          |
| `country_code` | `countryCode` | text    | not null; FK -> countries.code         |
| `locale`       | `locale`      | text    | not null                               |
| `name`         | `name`        | text    | not null                               |
| `name_long`    | `name_long`   | text    |                                        |
| `about`        | `about`       | text    |                                        |
| `created_at`   | `createdAt`   | integer | not null; mode: timestamp; default now |
| `updated_at`   | `updatedAt`   | integer | not null; mode: timestamp; default now |

Indexes: `idx_countries_i18n_country_locale` on table.countryCode, table.locale

### `visa_eligibility`

**Drizzle export**: `visaEligibility` in `packages/database/src/schema/visa-eligibility.ts`

| Column               | Field               | Type    | Notes                                  |
| -------------------- | ------------------- | ------- | -------------------------------------- |
| `id`                 | `id`                | integer | autoincrement                          |
| `destination_code`   | `destinationCode`   | text    | not null; FK -> countries.code         |
| `passport_code`      | `passportCode`      | text    | not null; FK -> countries.code         |
| `visa_type_id`       | `visaTypeId`        | integer | not null; FK -> visaTypes.id           |
| `eligibility_status` | `eligibilityStatus` | text    | not null                               |
| `max_stay_days`      | `maxStayDays`       | integer |                                        |
| `last_updated`       | `lastUpdated`       | integer | not null; mode: timestamp; default now |
| `is_active`          | `isActive`          | integer | not null; mode: boolean; default true  |
| `created_at`         | `createdAt`         | integer | not null; mode: timestamp; default now |
| `updated_at`         | `updatedAt`         | integer | not null; mode: timestamp; default now |
| `deleted_at`         | `deletedAt`         | integer | mode: timestamp                        |

Indexes: `idx_visa_eligibility_passport_destination` on table.passportCode, table.destinationCode

### `visa_eligibility_i18n`

**Drizzle export**: `visaEligibilityI18n` in `packages/database/src/schema/visa-eligibility.ts`

| Column                | Field               | Type    | Notes                                  |
| --------------------- | ------------------- | ------- | -------------------------------------- |
| `id`                  | `id`                | integer | autoincrement                          |
| `visa_eligibility_id` | `visaEligibilityId` | integer | not null; FK -> visaEligibility.id     |
| `locale`              | `locale`            | text    | not null                               |
| `notes`               | `notes`             | text    |                                        |
| `created_at`          | `createdAt`         | integer | not null; mode: timestamp; default now |
| `updated_at`          | `updatedAt`         | integer | not null; mode: timestamp; default now |

### `visa_types`

**Drizzle export**: `visaTypes` in `packages/database/src/schema/visa-types.ts`

| Column               | Field               | Type    | Notes                                  |
| -------------------- | ------------------- | ------- | -------------------------------------- |
| `id`                 | `id`                | integer | autoincrement                          |
| `destination_code`   | `destinationCode`   | text    | not null; FK -> countries.code         |
| `type`               | `type`              | text    | not null                               |
| `duration`           | `duration`          | integer |                                        |
| `max_stay`           | `maxStay`           | integer |                                        |
| `processing_time`    | `processingTime`    | integer |                                        |
| `fee`                | `fee`               | real    |                                        |
| `currency`           | `currency`          | text    | not null; default "USD"                |
| `requires_interview` | `requiresInterview` | integer | not null; mode: boolean; default false |
| `is_multi_entry`     | `isMultiEntry`      | integer | not null; mode: boolean; default false |
| `requirements`       | `requirements`      | text    | mode: json                             |
| `documents`          | `documents`         | text    | mode: json                             |
| `is_active`          | `isActive`          | integer | not null; mode: boolean; default true  |
| `created_at`         | `createdAt`         | integer | not null; mode: timestamp; default now |
| `updated_at`         | `updatedAt`         | integer | not null; mode: timestamp; default now |
| `deleted_at`         | `deletedAt`         | integer | mode: timestamp                        |
| `is_free`            | `isFree`            | integer | not null; mode: boolean; default false |
| `source_url`         | `sourceUrl`         | text    |                                        |
| `last_verified_at`   | `lastVerifiedAt`    | integer | mode: timestamp                        |

Indexes: `idx_visa_types_destination_type` on table.destinationCode, table.type

### `visa_types_i18n`

**Drizzle export**: `visaTypesI18n` in `packages/database/src/schema/visa-types.ts`

| Column         | Field         | Type    | Notes                                  |
| -------------- | ------------- | ------- | -------------------------------------- |
| `id`           | `id`          | integer | autoincrement                          |
| `visa_type_id` | `visaTypeId`  | integer | not null; FK -> visaTypes.id           |
| `locale`       | `locale`      | text    | not null                               |
| `name`         | `name`        | text    | not null                               |
| `description`  | `description` | text    |                                        |
| `created_at`   | `createdAt`   | integer | not null; mode: timestamp; default now |
| `updated_at`   | `updatedAt`   | integer | not null; mode: timestamp; default now |

Indexes: `idx_visa_types_i18n_type_locale` on table.visaTypeId, table.locale

---

## 🔗 Relationships

Every foreign key in the schema, as defined in the Drizzle files:

| Child                          | Column                  | References              |
| ------------------------------ | ----------------------- | ----------------------- |
| `countries_i18n`               | `country_code`          | `countries.code`        |
| `visa_types`                   | `destination_code`      | `countries.code`        |
| `visa_types_i18n`              | `visa_type_id`          | `visa_types.id`         |
| `visa_eligibility`             | `passport_country_code` | `countries.code`        |
| `visa_eligibility`             | `destination_code`      | `countries.code`        |
| `visa_eligibility`             | `visa_type_id`          | `visa_types.id`         |
| `visa_eligibility_i18n`        | `visa_eligibility_id`   | `visa_eligibility.id`   |
| `blog_posts_i18n`              | `post_id`               | `blog_posts.id`         |
| `blog_post_tags`               | `post_id`               | `blog_posts.id`         |
| `blog_post_tags`               | `tag_id`                | `blog_tags.id`          |
| `visa_type_affiliate_partners` | `visa_type_id`          | `visa_types.id`         |
| `visa_type_affiliate_partners` | `affiliate_partner_id`  | `affiliate_partners.id` |

`countries.code` is the ISO 3166-1 alpha-2 primary key; every other table uses an autoincrement
integer `id`. Tags are a real join table (`blog_tags` + `blog_post_tags`), not a JSON column on
`blog_posts`.

---

## 📈 Indexes

These are the indexes the schema defines. Each table's index list is also shown with the table
above.

| Index                                       | Table                          | Columns                                     |
| ------------------------------------------- | ------------------------------ | ------------------------------------------- |
| `idx_countries_is_active`                   | `countries`                    | `is_active`                                 |
| `idx_countries_i18n_country_locale`         | `countries_i18n`               | `country_code`, `locale`                    |
| `idx_visa_types_destination_type`           | `visa_types`                   | `destination_code`, `id`                    |
| `idx_visa_types_i18n_type_locale`           | `visa_types_i18n`              | `visa_type_id`, `locale`                    |
| `idx_visa_eligibility_passport_destination` | `visa_eligibility`             | `passport_country_code`, `destination_code` |
| `idx_blog_posts_published_at`               | `blog_posts`                   | `is_published`, `published_at`              |
| `idx_blog_posts_i18n_post_locale`           | `blog_posts_i18n`              | `post_id`, `locale`                         |
| `idx_vtap_visa_type`                        | `visa_type_affiliate_partners` | `visa_type_id`                              |

Migrations are the authority for what is actually in D1; read
`packages/database/drizzle/*.sql` before assuming an index exists in production.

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

This runs `wrangler d1 migrations apply DB --remote --config ../../apps/website/wrangler.jsonc`,
so it targets the `DB` binding of the `gtv` Worker, which is the `gtv-db` database. There is no
separate staging database.

### Drizzle Studio (Visual DB)

No `db:studio` script is defined in any package. `drizzle-kit` is a dev dependency of
`@repo/database`, so invoke it directly when you want the visual browser:

```bash
pnpm --filter @repo/database exec drizzle-kit studio
```

---

## 🌱 Seed Data

There is no seed script in the repository. `packages/database/scripts/` does not exist, and
content is not seeded by code: countries, visa types, eligibility rows and blog posts are created
and edited through the admin panel (`admin.gettravelvisa.com`), which writes to D1 through the
admin Worker.

The one data job that runs from code is the visa eligibility ingestion:

```bash
# Local
pnpm db:ingest-visa-eligibility --target production

# Remote (production D1)
pnpm db:ingest-visa-eligibility --target preview
```

It reads two live community datasets (travelnow.info's open data and
`Riedel-David/Visa-requirements`), and for every passport/destination pair both of them carry:

- **Both sources agree** on the status and the stay length: the rule is written to
  `visa_eligibility`.
- **The sources disagree**, including a status spelled differently or a stay given in days by one
  and in months by the other: a row is written to `visa_eligibility_proposals` and an admin decides
  it in `/eligibility/proposals` or through the admin MCP. Nothing reaches a visa page from a
  disagreement without that decision.
- **Only one source carries the pair**: nothing is applied and nothing is queued.

The job refuses to run when either source has stopped refreshing, rather than re-importing stale
rows. The admin Worker's cron trigger (`apps/admin/src/worker.ts`, 03:10 UTC) runs it daily. Do not add content seeds or content-writing
migrations; the database is edited through the admin UI or the admin MCP.

---

## 📝 Schema Conventions

### Naming

- **Tables**: snake_case, plural (`countries`, `visa_types`)
- **Columns**: snake_case (`created_at`, `destination_code`)
- **Primary Keys**: `code` (ISO 3166-1 alpha-2) for `countries`, autoincrement integer `id` for every other table
- **Foreign Keys**: `{table}_code` or `{table}_id`
- **Indexes**: `idx_{table}_{columns}`

### Soft Deletes

- Base tables carry `deleted_at` (the `_i18n` and join tables do not)
- Queries filter `WHERE deleted_at IS NULL`
- `is_active` is business state; `deleted_at` is the audit trail

### Timestamps

- `created_at`: Set on insert, never changes
- `updated_at`: Auto-updated via `.$onUpdate()`
- Stored as Unix timestamps (integer) for SQLite compatibility

### Multilingual Content

- Core tables: language-agnostic data (codes, numbers, booleans)
- I18n tables: Separate table per entity (`{entity}_i18n`)
- Composite unique key: `(entity_id, locale)`
- Fallback: Application-level fallback to English

### No JSON Columns

- Lists are comma-separated text, not JSON: `blog_posts.destinations` (`"US,CA,FR"`),
  `blog_posts.passports`, `affiliate_partners.country_restrictions`
- Tags are relational: `blog_tags` plus the `blog_post_tags` join table
- Split the string in application code; do not rely on the SQLite JSON1 extension

---

## 🔗 Related Documentation

- [Service Layer API](./service-layer-api.md) - How services use this schema
- [Architecture Overview](./architecture-overview.md) - Database in system context
- [Implemented Features](./implemented-features.md) - Features powered by this schema
- [Deployment Guide](./deployment-guide.md) - Migration deployment
