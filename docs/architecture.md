# GetTravelVisa.com Fullstack Architecture Document

**Version**: v2.0  
**Date**: December 2024  
**Status**: Production Deployed

This document outlines the complete fullstack architecture for GetTravelVisa.com, reflecting the **actual production implementation** as a PNPM monorepo with two Next.js applications deployed to Cloudflare Workers via OpenNext.js.

---

## 📋 Change Log

| Date       | Version | Description                                         | Author                     |
| ---------- | ------- | --------------------------------------------------- | -------------------------- |
| 2025-01-13 | v1.0    | Initial fullstack architecture document             | Winston (System Architect) |
| 2024-12-19 | v2.0    | Updated to reflect production monorepo architecture | Architecture Team          |

---

## 🏗️ High Level Architecture

### Technical Summary

GetTravelVisa.com employs a **serverless-first monorepo architecture** optimized for Cloudflare's edge computing platform. The system consists of **two Next.js 15 applications** (public website + admin panel) sharing common packages (database, UI, utils, auth), deployed as separate Cloudflare Workers via OpenNext.js. The platform integrates a **multilingual destination-driven catalog** with sophisticated visa eligibility matching, leveraging D1 SQLite for performant queries and Workers Cache API for aggressive optimization. The architecture prioritizes **single-query patterns** to eliminate N+1 database issues, ensuring consistent performance across 8 supported languages while maintaining RTL layout support. All components are designed for **edge-first deployment** via OpenNext.js, enabling global scale with Cloudflare's 200+ data center CDN infrastructure.

### Platform and Infrastructure Choice

**Platform:** Cloudflare Workers + Edge Infrastructure  
**Key Services:**

- Cloudflare Workers (compute) - Two workers: website + admin
- Cloudflare D1 (SQLite database) - Shared `gtv-db` database
- Cloudflare R2 (file storage) - Assets, blog images
- Cloudflare CDN (global distribution) - 200+ data centers
- Cloudflare Cache API (performance optimization) - Edge caching
- Cloudflare KV (optional) - Session/cache storage

**Deployment Host and Regions:** Global edge deployment via Cloudflare's 200+ data centers

### Repository Structure (Monorepo)

```
evisa/
├── apps/
│   ├── website/                 # Public-facing Next.js application (port 3000)
│   │   ├── src/
│   │   │   ├── app/             # Next.js App Router pages
│   │   │   │   ├── [locale]/    # Internationalized routes (8 languages)
│   │   │   │   │   ├── d/       # Destination catalog
│   │   │   │   │   ├── blog/    # Travel blog
│   │   │   │   │   ├── about/, contact/, privacy/, terms/  # Static pages
│   │   │   │   │   └── page.tsx # Homepage
│   │   │   │   ├── globals.css  # Global styles + design tokens
│   │   │   │   ├── layout.tsx   # Root layout
│   │   │   │   └── sitemap.ts   # Sitemap generation
│   │   │   ├── components/      # Reusable UI components
│   │   │   ├── lib/             # Utilities, services, SEO, JSON-LD
│   │   │   └── i18n/            # Internationalization setup
│   │   ├── package.json
│   │   ├── next.config.ts
│   │   ├── wrangler.jsonc       # Cloudflare Workers config
│   │   └── open-next.config.ts  # OpenNext configuration
│   │
│   └── admin/                   # Admin panel Next.js application (port 3001)
│       ├── src/
│       │   ├── app/
│       │   │   ├── countries/   # Country management
│       │   │   ├── visa-types/  # Visa type management
│       │   │   ├── eligibility/ # Visa eligibility management
│       │   │   └── blog-posts/  # Blog post management (MDX)
│       │   ├── middleware.ts    # Clerk authentication
│       │   └── ...
│       ├── package.json
│       ├── next.config.ts
│       ├── wrangler.jsonc
│       └── open-next.config.ts
│
├── packages/
│   ├── database/                # Shared Drizzle schema and database logic
│   │   ├── src/
│   │   │   ├── schema/          # Database schema definitions
│   │   │   ├── connection.ts    # Database connection
│   │   │   └── index.ts         # Package exports
│   │   └── package.json
│   ├── ui/                      # Shared UI components (shadcn/MagicUI)
│   ├── utils/                   # Shared utilities and helpers
│   ├── auth/                    # Shared Clerk authentication utilities
│   └── typescript-config/       # Shared TypeScript configurations
│
├── pnpm-workspace.yaml          # PNPM workspace configuration
├── package.json                 # Root package.json
├── turbo.json                   # Turborepo configuration
└── tsconfig.json                # Root TypeScript config
```

### High Level Architecture Diagram

```mermaid
graph TB
    Users[Global Users] --> CF[Cloudflare CDN/Edge]

    subgraph "Cloudflare Workers"
        WebsiteWorker[Website Worker<br/>gettravelvisa.com]
        AdminWorker[Admin Worker<br/>admin.gettravelvisa.com]
    end

    CF --> WebsiteWorker
    CF --> AdminWorker

    WebsiteWorker --> Cache[Workers Cache API]
    WebsiteWorker --> D1[(Cloudflare D1<br/>gtv-db)]
    WebsiteWorker --> R2[R2 File Storage]

    AdminWorker --> D1
    AdminWorker --> R2

    subgraph "Shared Packages (PNPM Workspace)"
        DBPkg[@repo/database<br/>Drizzle Schema + Connection]
        UIPkg[@repo/ui<br/>Shared Components]
        UtilsPkg[@repo/utils<br/>Shared Utilities]
        AuthPkg[@repo/auth<br/>Clerk Utilities]
    end

    WebsiteWorker --> DBPkg
    WebsiteWorker --> UIPkg
    WebsiteWorker --> UtilsPkg
    WebsiteWorker --> AuthPkg

    AdminWorker --> DBPkg
    AdminWorker --> UIPkg
    AdminWorker --> UtilsPkg
    AdminWorker --> AuthPkg

    subgraph "External Services"
        Clerk[Clerk Auth<br/>Admin only]
        Sentry[Sentry<br/>Errors + Performance]
        Jitsu[Jitsu Analytics]
        GTM[Google Tag Manager]
    end

    WebsiteWorker --> Sentry
    WebsiteWorker --> Jitsu
    WebsiteWorker --> GTM
    AdminWorker --> Clerk
    AdminWorker --> Sentry
```

---

## 🔧 Tech Stack (Definitive Versions)

| Category               | Technology           | Version  | Purpose                      |
| ---------------------- | -------------------- | -------- | ---------------------------- |
| **Frontend Framework** | Next.js              | 15.4.7+  | App Router, Turbopack dev    |
| **Language**           | TypeScript           | 5.6+     | Strict mode, type safety     |
| **UI/Styling**         | Tailwind CSS         | 4.1.13+  | Utility-first, RTL support   |
| **Font**               | Cairo (Google Fonts) | Latest   | Multilingual via `next/font` |
| **Database**           | Cloudflare D1        | Latest   | SQLite at edge               |
| **ORM**                | Drizzle ORM          | 0.44.5+  | Type-safe, migrations        |
| **i18n**               | i18next              | 25.5.2+  | 8 languages, locale routing  |
| **Auth (Admin)**       | Clerk                | Latest   | `@clerk/nextjs`              |
| **Deployment**         | OpenNext.js          | 1.8.0+   | Cloudflare Workers transform |
| **Package Manager**    | PNPM                 | 9+       | Workspace protocol           |
| **Build Tool**         | Turbopack            | Built-in | Fast dev builds              |
| **CI/CD**              | GitHub Actions       | Latest   | Test, lint, deploy           |
| **Monitoring**         | Sentry               | 8.x      | Errors + Performance         |
| **Analytics**          | Jitsu                | Latest   | `@jitsu/jitsu-react`         |
| **Tag Manager**        | GTM                  | Latest   | `@next/third-parties`        |
| **Testing**            | Jest + RTL           | 29+      | Unit + Integration           |
| **E2E Testing**        | Playwright           | 1.40+    | Cross-browser                |
| **IaC**                | Wrangler             | 3.x      | Cloudflare management        |

---

## 🗄️ Database Architecture

### Drizzle ORM + Cloudflare D1 (SQLite)

**Schema Location**: `packages/database/src/schema/`

```
packages/database/src/schema/
├── countries.ts           # Countries (destinations & passports)
├── visa-types.ts          # Visa types per destination
├── visa-eligibility.ts    # Passport × Destination × Visa relationships
├── blog-posts.ts          # Travel blog content (MDX)
├── affiliate-partners.ts  # Visa service partners
└── index.ts               # Exports
```

### Core Tables

| Table                | Purpose                           | Key Fields                                                                                  |
| -------------------- | --------------------------------- | ------------------------------------------------------------------------------------------- |
| `countries`          | Destinations & passport countries | `code` (PK, ISO), `continent`, `heroImage`, `flagImage`, `isPopular`                        |
| `countries_i18n`     | Multilingual names/descriptions   | `countryCode` (FK), `locale`, `name`, `nameLong`, `about`                                   |
| `visa_types`         | Visa options per destination      | `id` (PK), `destinationCode` (FK), `fee`, `processingTime`, `validity`, `requirements[]`    |
| `visa_types_i18n`    | Multilingual visa content         | `visaTypeId` (FK), `locale`, `name`, `description`, `requirements[]`                        |
| `visa_eligibility`   | Passport × Destination × Visa     | `passportCountryCode`, `destinationCode`, `visaTypeId`, `eligibilityStatus`, `maxStayDays`  |
| `blog_posts`         | Travel blog content               | `slug` (PK), `locale`, `title`, `content` (MDX), `destinationCode`, `tags[]`, `publishedAt` |
| `affiliate_partners` | Visa service partners             | `id`, `urlTemplate`, `supportedDestinations[]`, `commissionRate`                            |

### Key Design Decisions

1. **Separate i18n Tables** - Multilingual content in dedicated tables for flexible locale management
2. **Soft Deletes** - All tables have `deleted_at` for data recovery
3. **Auto Timestamps** - `created_at` / `updated_at` managed by Drizzle
4. **Proper Indexes** - Composite indexes on frequently queried columns
5. **Foreign Keys** - Drizzle references for type-safe relationships

### Critical Indexes for Performance

```sql
-- Countries catalog queries
CREATE INDEX idx_countries_catalog ON countries(is_active, is_popular, popularity_score DESC)
WHERE is_active = 1 AND deleted_at IS NULL;

-- I18n lookups
CREATE UNIQUE INDEX idx_countries_i18n_unique ON countries_i18n(country_code, locale);

-- Visa types by destination
CREATE INDEX idx_visa_types_dest_active ON visa_types(destination_code, is_active)
WHERE is_active = 1 AND deleted_at IS NULL;

-- Eligibility (most critical - passport × destination lookups)
CREATE INDEX idx_visa_eligibility_passport_dest
  ON visa_eligibility(passport_country_code, destination_code)
  WHERE is_active = 1 AND deleted_at IS NULL;

-- Blog posts by locale + published
CREATE INDEX idx_blog_posts_locale_pub ON blog_posts(locale, is_published, published_at DESC)
WHERE is_published = 1 AND deleted_at IS NULL;
```

---

## 🔄 Data Flow & Rendering Strategies

### Rendering Strategy by Page Type

| Page Type                                 | Strategy            | Revalidation | Notes                            |
| ----------------------------------------- | ------------------- | ------------ | -------------------------------- |
| Homepage                                  | SSG + ISR           | 1 hour       | Dynamic destinations, blog posts |
| Destination Pages (`/d/[code]`)           | SSG (popular) + ISR | 24 hours     | Top 20 pre-built, rest on-demand |
| Visa Detail (`/d/[code]/v/[visa]`)        | ISR                 | 24 hours     |                                  |
| Passport Pages (`/d/[code]/p/[passport]`) | SSR                 | On-demand    | Client-side passport filtering   |
| All Destinations (`/d/`)                  | ISR                 | 1 hour       | Searchable grid                  |
| Blog Listing (`/blog`)                    | ISR                 | 1 hour       | Paginated, filterable            |
| Blog Posts (`/blog/[slug]`)               | SSG + ISR           | 24 hours     | MDX content                      |
| Destination Blog (`/d/[code]/blog`)       | ISR                 | 24 hours     | Filtered by destination          |
| Admin Pages                               | SSR                 | N/A          | Clerk authenticated              |

### Caching Strategy

```
┌─────────────────────────────────────────────────────────────┐
│                    Request Flow                              │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│  Cloudflare CDN (Static Assets, HTML)                       │
│  - Cache-Control: public, max-age=31536000, immutable       │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│  Cloudflare Workers Cache API (API Responses, HTML)         │
│  - TTL: 1hr (destinations), 24hr (details), 30min (blog)   │
│  - Key: URL + Locale + Query Params                         │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│  Next.js Cache (unstable_cache)                             │
│  - Service layer function results                           │
│  - Tags: 'destinations', 'blog', 'eligibility'              │
│  - Revalidation: Time-based + On-demand (webhook)           │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│  Cloudflare D1 (SQLite)                                     │
│  - Single-query patterns (JOINs)                            │
│  - Prepared statements for repeated queries                 │
│  - Connection pooling via Drizzle                           │
└─────────────────────────────────────────────────────────────┘
```

---

## 🌐 Internationalization Architecture

### Locale Structure

```
/                          → English (default, no prefix)
/en/                       → English
/ar/                       → Arabic (RTL)
/es/                       → Spanish
/pt/                       → Portuguese
/ru/                       → Russian
/de/                       → German
/fr/                       → French
/it/                       → Italian
```

### Implementation

- **Routing**: `[locale]` segment in App Router (`src/app/[locale]/`)
- **Translations**: JSON files in `src/app/i18n/locales/{locale}/`
- **Namespaces**: `common`, `homepage`, `destination-page`, `blog`, `visa`, `forms`, `meta`, `navigation`, `footer`, `errors`
- **RTL**: Dynamic `dir` attribute on `<html>` via layout.tsx
- **Tailwind**: `rtl:` and `ltr:` prefixes for directional styles
- **Fallback**: English fallback for missing translations via i18next config

### Language Detection

1. URL locale segment (primary)
2. `Accept-Language` header (fallback for root `/`)
3. User preference cookie (persistence)

---

## 🔐 Authentication Architecture

### Public Website

- **No authentication required** - Fully public access
- **Client-side passport preference** - Stored in localStorage/cookies
- **No user accounts** - Anonymous visa research

### Admin Worker (headless)

- **No UI, no pages, no server actions** — deleted December 2026
- **Serves** the MCP endpoint `/api/mcp`, its OAuth discovery documents and `/api/health`; everything else is a 404
- **Clerk OAuth** - access token verified per request in the route handler (`clerkInstrumentHandler`), no session cookies
- **Rebuild policy** - a future admin is built from scratch on the design system (`@repo/ui`), not restored from history
- See `apps/admin/README.md` and `apps/admin/MCP.md`

---

## 🚀 Deployment Architecture

### Cloudflare Workers via OpenNext.js

```
GitHub Actions CI/CD
        │
        ▼
┌───────────────────┐
│  pnpm build       │
│  (Turbopack)      │
└─────────┬─────────┘
          │
          ▼
┌───────────────────┐
│  npx @opennext/   │
│  cloudflare       │
└─────────┬─────────┘
          │
          ▼
┌───────────────────┐
│  .open-next/      │
│  (Worker artifacts)    │
└─────────┬─────────┘
          │
    ┌─────┴─────┐
    ▼           ▼
Website      Admin
Worker       Worker
    │           │
    ▼           ▼
Staging     Staging
Prod        Prod
```

### Environments

| Environment | Website URL               | Admin URL                       | Database      | Purpose          |
| ----------- | ------------------------- | ------------------------------- | ------------- | ---------------- |
| Development | localhost:3000            | localhost:3001                  | Local D1      | Local dev        |
| Staging     | staging.gettravelvisa.com | admin-staging.gettravelvisa.com | Staging D1    | Pre-prod testing |
| Production  | gettravelvisa.com         | admin.gettravelvisa.com         | Production D1 | Live users       |

### Build Commands

```bash
# Development
pnpm dev                    # Both apps
pnpm dev:website           # Website only
pnpm dev:admin             # Admin only

# Building
pnpm build                 # All apps
pnpm build:website         # Website only
pnpm build:admin           # Admin only

# Deployment
pnpm deploy:website        # Deploy website to Cloudflare
pnpm deploy:admin          # Deploy admin to Cloudflare

# Database
pnpm db:generate           # Generate migrations
pnpm db:migrate            # Apply to local D1
pnpm db:migrate:remote     # Apply to remote D1
```

---

## 📦 Package Dependencies (Workspace)

### Root `package.json`

```json
{
  "name": "evisa",
  "private": true,
  "workspaces": ["apps/*", "packages/*"],
  "scripts": {
    "dev": "turbo run dev",
    "build": "turbo run build",
    "build:website": "turbo run build --filter=@repo/website",
    "build:admin": "turbo run build --filter=@repo/admin",
    "deploy:website": "pnpm --filter @repo/website deploy",
    "deploy:admin": "pnpm --filter @repo/admin deploy",
    "db:generate": "pnpm --filter @repo/database db:generate",
    "db:migrate": "pnpm --filter @repo/database db:migrate",
    "db:migrate:remote": "pnpm --filter @repo/database db:migrate:remote",
    "lint": "turbo run lint",
    "type-check": "turbo run type-check",
    "test": "turbo run test"
  }
}
```

### Internal Package Imports

```typescript
// ✅ Correct - Use workspace packages
import { getCountryByCode } from "@repo/database";
import { Button } from "@repo/ui";
import { cn } from "@repo/utils";
import { useAuth } from "@repo/auth";

// ❌ Wrong - Don't use relative imports for shared code
import { getCountryByCode } from "../../../packages/database";
```

---

## 🎯 Performance Optimizations

### Database

- **Single-Query Patterns** - JOIN operations eliminate N+1 queries
- **Prepared Statements** - Drizzle prepared statements for repeated queries
- **Indexes** - Composite indexes on `(is_active, is_popular, code)`, `(country_code, locale)`, etc.
- **Connection Pooling** - Drizzle managed

### Caching

- **Workers Cache API** - Edge caching for API responses
- **Next.js Cache** - `unstable_cache` for service layer functions
- **ISR Revalidation** - Time-based (1hr-24hr) + on-demand via webhook
- **Static Generation** - Popular destinations at build time (top 20)

### Frontend

- **Next.js Image** - Optimized images with Cloudflare Image Optimization
- **Code Splitting** - Automatic via App Router
- **Dynamic Imports** - `next/dynamic` for heavy components
- **Font Optimization** - `next/font/google` with self-hosting
- **Bundle Analysis** - Regular monitoring via `@next/bundle-analyzer`

---

## 🔒 Security

### Implemented

- **Input Validation** - Zod schemas on all Server Actions
- **SQL Injection Prevention** - Drizzle ORM parameterized queries
- **XSS Protection** - React auto-escaping, MDX sanitization via remark/rehype
- **CSRF Protection** - Next.js built-in (Server Actions)
- **Content Security Policy** - Configured via headers
- **Secrets Management** - Cloudflare Workers secrets (not in code)

**Rate limiting is not configured in this repository.** There is no rate-limiting binding and no rule in `wrangler.jsonc`, and `/api/mcp` answers without a credential; the cache-purge route is the only public endpoint that authenticates. A Cloudflare-side rule would live in the dashboard and would not appear here; the gap is recorded as an accepted risk in `SECURITY_MODEL.md`. The `RateLimit` interface in `cloudflare-env.d.ts` is wrangler's generated typing for the Workers runtime API, not a configured binding.

### Admin Panel

- **Clerk Auth** - Enterprise-grade authentication
- **Route Protection** - Middleware + Server Components
- **Audit Logging** - Sentry for admin actions

---

## 📊 Monitoring & Observability

### Sentry

- **Error Tracking** - All unhandled exceptions with context
- **Performance Monitoring** - Core Web Vitals, API latency, DB queries
- **Release Tracking** - Source maps uploaded on deploy
- **Alerting** - Error rate spikes, performance regressions

### Cloudflare Analytics

- **Request Logs** - Workers requests, errors, latency
- **Cache Analytics** - Hit/miss ratios, bandwidth
- **D1 Metrics** - Query performance, storage usage

### Jitsu Analytics

- **Event Tracking** - Page views, searches, CTA clicks
- **User Journeys** - Funnel analysis (visa check → partner click)
- **Custom Events** - Visa checks, applications started

---

## 🔄 CI/CD Pipeline

```yaml
# .github/workflows/ci.yml (simplified)
jobs:
  lint-and-typecheck:
    runs: pnpm lint && pnpm type-check

  test:
    runs: pnpm test && pnpm test:coverage
    # Upload to Codecov

  build:
    needs: [lint-and-typecheck, test]
    runs: pnpm build
    # Upload .open-next artifacts

  deploy-staging:
    needs: build
    if: github.ref == 'refs/heads/main'
    runs: pnpm deploy:website && pnpm deploy:admin
    # Run migrations on staging D1

  deploy-production:
    needs: build
    if: github.event_name == 'release'
    runs: pnpm deploy:website && pnpm deploy:admin
    # Run migrations on production D1
```

---

## 🧪 Testing Strategy

### Test Pyramid

```
                    E2E Tests (Playwright) - 10%
                   /                    \
          Integration Tests (Jest) - 20%
         /                              \
Frontend Unit Tests (Jest+RTL) - 70%
```

### Test Organization

```
apps/website/src/
├── lib/services/__tests__/      # Service layer tests
├── components/__tests__/        # UI component tests
├── lib/utils/__tests__/         # Utility tests (json-ld, seo, flags)
└── app/[locale]/**/__tests__/   # Page component tests

apps/admin/src/
├── app/**/__tests__/            # Admin page tests
├── components/__tests__/
└── lib/__tests__/

tests/
├── e2e/                         # Playwright E2E tests
├── fixtures/                    # Test data
└── utils/                       # Test helpers
```

### Coverage Targets

- **Statements**: 80%
- **Branches**: 70%
- **Functions**: 80%
- **Lines**: 80%
- **Critical Paths**: 100% (eligibility, SEO, JSON-LD, URLs)

---

## 📈 Scalability Considerations

### Current Limits

- **Cloudflare Workers**: 50ms CPU time, 128MB memory
- **D1 Database**: 10GB storage, 100k rows/reads per query
- **Workers Cache**: 512MB per zone

### Optimization Strategies

1. **Query Optimization** - Single-query patterns, proper indexes
2. **Aggressive Caching** - Cache at edge, revalidate smartly
3. **Static Generation** - Pre-build popular pages
4. **Code Splitting** - Load only needed JS
5. **Image Optimization** - WebP, responsive, lazy loading

---

## 🔗 External Integrations

| Service                | Purpose            | Integration                   |
| ---------------------- | ------------------ | ----------------------------- |
| **Clerk**              | Admin auth         | `@clerk/nextjs` middleware    |
| **Sentry**             | Error/performance  | `@sentry/nextjs`              |
| **Jitsu**              | Analytics          | `@jitsu/jitsu-react`          |
| **GTM**                | Tag management     | `@next/third-parties`         |
| **Cloudflare R2**      | File storage       | S3-compatible API             |
| **Unsplash**           | Destination images | Direct URLs in DB             |
| **Affiliate Partners** | Visa applications  | URL templates + UTM (planned) |

---

## 📝 Conventions & Standards

### Code Style

- **TypeScript**: Strict mode, interfaces over types, no `any`
- **Components**: Named exports, Server Components by default
- **Naming**: kebab-case files, PascalCase components
- **Imports**: `@repo/*` for internal packages
- **Documentation**: JSDoc for all public functions

### Git Workflow

- **Branches**: `feature/*`, `bugfix/*`, `chore/*`
- **Commits**: Conventional commits (`feat(scope): description`)
- **PRs**: Required reviews, CI must pass

### Database

- **Migrations**: Drizzle Kit, version controlled
- **Seeding**: Scripts for development data
- **Soft Deletes**: Always use `deleted_at` filter

---

## 🎯 Current Gaps / Technical Debt

1. **Partner Integration** - Affiliate system not yet connected to UI
2. **Subdomain Routing** - Country subdomains not implemented
3. **Document Center** - User document upload not built
4. **User Accounts** - No authentication for public site
5. **Real-time Updates** - No webhook for visa policy changes
6. **Advanced Search** - No Elasticsearch/Algolia integration
7. **A/B Testing** - No experimentation framework
8. **Feature Flags** - No flag system for gradual rollouts
9. **Test Coverage** - Service layer ~35%, target 85%+
10. **E2E Coverage** - Missing critical journey tests

---

## 📚 Related Documentation

- **Implementation Details**: `docs/implemented-features.md`
- **Service APIs**: `docs/service-layer-api.md`
- **Database Schema**: `docs/database-schema.md`
- **Deployment Guide**: `docs/deployment-guide.md`
- **Admin Panel**: `docs/admin-panel.md`
- **Testing Strategy**: `docs/testing-strategy.md`
- **Project Brief**: `docs/brief.md`
- **PRD**: `docs/prd.md`
- **Frontend Spec**: `docs/front-end-spec.md`
