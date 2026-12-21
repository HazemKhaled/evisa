# Current Architecture Overview

**Last Updated**: December 2024  
**Version**: 2.0  
**Status**: Production Deployed

This document reflects the **actual current architecture** of the GetTravelVisa.com platform as implemented.

---

## 🏗️ Monorepo Structure

```
evisa/
├── apps/
│   ├── website/                 # Public-facing Next.js application (port 3000)
│   │   ├── src/
│   │   │   ├── app/             # Next.js App Router pages
│   │   │   │   ├── [locale]/    # Internationalized routes
│   │   │   │   │   ├── d/       # Destination catalog
│   │   │   │   │   │   ├── [destination]/
│   │   │   │   │   │   │   ├── page.tsx          # Destination page
│   │   │   │   │   │   │   ├── blog/page.tsx     # Destination blog
│   │   │   │   │   │   │   ├── v/[visa]/page.tsx # Visa detail
│   │   │   │   │   │   │   └── p/[passport]/page.tsx # Passport eligibility
│   │   │   │   │   ├── blog/    # Travel blog
│   │   │   │   │   │   ├── page.tsx              # Blog listing
│   │   │   │   │   │   ├── [slug]/page.tsx       # Blog post
│   │   │   │   │   │   └── t/[tag]/page.tsx      # Tag filtering
│   │   │   │   │   ├── about/, contact/, privacy/, terms/  # Static pages
│   │   │   │   │   └── page.tsx                  # Homepage
│   │   │   │   ├── globals.css                   # Global styles + design tokens
│   │   │   │   ├── layout.tsx                    # Root layout
│   │   │   │   └── sitemap.ts                    # Sitemap generation
│   │   │   ├── components/                       # Reusable UI components
│   │   │   │   ├── destinations/                 # Destination-specific components
│   │   │   │   ├── blog/                         # Blog components
│   │   │   │   ├── ui/                           # Base UI components (shadcn-based)
│   │   │   │   └── json-ld/                      # Structured data components
│   │   │   ├── lib/                              # Utilities and services
│   │   │   │   ├── services/                     # Business logic (country, visa, blog)
│   │   │   │   ├── db/                           # Database connection (if used directly)
│   │   │   │   ├── utils.ts                      # Utility functions
│   │   │   │   ├── json-ld.ts                    # JSON-LD generators
│   │   │   │   ├── seo-metadata.ts               # SEO metadata helpers
│   │   │   │   └── consts.ts                     # Environment constants
│   │   │   ├── app/i18n/                         # Internationalization
│   │   │   │   ├── settings.ts                   # Locale configuration
│   │   │   │   ├── locales/                      # Translation JSON files
│   │   │   │   └── index.ts                      # i18n setup
│   │   │   └── middleware.ts                     # (if any)
│   │   ├── package.json
│   │   ├── next.config.ts
│   │   ├── wrangler.jsonc                        # Cloudflare Workers config
│   │   └── open-next.config.ts                   # OpenNext configuration
│   │
│   └── admin/                      # Admin panel Next.js application (port 3001)
│       ├── src/
│       │   ├── app/
│       │   │   ├── countries/        # Country management
│       │   │   ├── visa-types/       # Visa type management
│       │   │   ├── eligibility/      # Visa eligibility management
│       │   │   └── blog-posts/       # Blog post management (MDX)
│       │   ├── middleware.ts         # Clerk authentication
│       │   └── ...
│       ├── package.json
│       ├── next.config.ts
│       ├── wrangler.jsonc
│       └── open-next.config.ts
│
├── packages/
│   ├── database/                   # Shared Drizzle schema and database logic
│   │   ├── src/
│   │   │   ├── schema/             # Database schema definitions
│   │   │   │   ├── countries.ts
│   │   │   │   ├── countries-i18n.ts
│   │   │   │   ├── visa-types.ts
│   │   │   │   ├── visa-types-i18n.ts
│   │   │   │   ├── visa-eligibility.ts
│   │   │   │   ├── blog-posts.ts
│   │   │   │   └── affiliate-partners.ts
│   │   │   ├── connection.ts       # Database connection (D1)
│   │   │   └── index.ts            # Package exports
│   │   └── package.json
│   │
│   ├── ui/                         # Shared UI components (shadcn/MagicUI based)
│   │   ├── src/components/
│   │   └── package.json
│   │
│   ├── utils/                      # Shared utilities and helpers
│   │   ├── src/
│   │   └── package.json
│   │
│   ├── auth/                       # Shared Clerk authentication utilities
│   │   ├── src/
│   │   └── package.json
│   │
│   └── typescript-config/          # Shared TypeScript configurations
│       ├── base.json
│       ├── nextjs.json
│       └── package.json
│
├── docs/                           # Documentation (this folder)
│   ├── archive/                    # Historical/outdated docs
│   └── current/                    # Current implementation docs
│
├── pnpm-workspace.yaml             # PNPM workspace configuration
├── package.json                    # Root package.json
├── turbo.json                      # Turborepo configuration
└── tsconfig.json                   # Root TypeScript config
```

---

## 🔧 Technology Stack (Current)

| Category            | Technology           | Version | Notes                        |
| ------------------- | -------------------- | ------- | ---------------------------- |
| **Framework**       | Next.js              | 15.4.7+ | App Router, Turbopack dev    |
| **Language**        | TypeScript           | 5.6+    | Strict mode                  |
| **UI/Styling**      | Tailwind CSS         | 4.1.13+ | Custom design tokens, RTL    |
| **Font**            | Cairo (Google Fonts) | Latest  | Via `next/font/google`       |
| **Database**        | Cloudflare D1        | Latest  | SQLite at edge               |
| **ORM**             | Drizzle ORM          | 0.44.5+ | Type-safe, migrations        |
| **i18n**            | i18next              | 25.5.2+ | 8 languages, locale routing  |
| **Auth (Admin)**    | Clerk                | Latest  | `@clerk/nextjs`              |
| **Deployment**      | OpenNext.js          | 1.8.0+  | Cloudflare Workers           |
| **CI/CD**           | GitHub Actions       | Latest  | Test, lint, deploy           |
| **Monitoring**      | Sentry               | 8.x     | Error tracking + performance |
| **Analytics**       | Jitsu                | Latest  | `@jitsu/jitsu-react`         |
| **Tag Manager**     | Google Tag Manager   | Latest  | Via `@next/third-parties`    |
| **Testing**         | Jest + RTL           | 29+     | Unit + integration           |
| **E2E Testing**     | Playwright           | 1.40+   | Cross-browser                |
| **Package Manager** | PNPM                 | 9+      | Workspace protocol           |

---

## 🗄️ Database Architecture

### Drizzle ORM + Cloudflare D1

```
┌─────────────────────────────────────────────────────────────┐
│                    Cloudflare D1 (SQLite)                   │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │  countries  │  │visa_types   │  │ visa_eligibility    │  │
│  ├─────────────┤  ├─────────────┤  ├─────────────────────┤  │
│  │ code (PK)   │  │ id (PK)     │  │ id (PK)             │  │
│  │ continent   │  │ destination │  │ passport_country_id │  │
│  │ region      │  │ name        │  │ destination_id      │  │
│  │ hero_image  │  │ description │  │ visa_type_id        │  │
│  │ flag_image  │  │ processing  │  │ eligibility_status  │  │
│  │ is_active   │  │ fee         │  │ max_stay_days       │  │
│  │ is_popular  │  │ validity    │  │ notes               │  │
│  │ deleted_at  │  │ stay_dur    │  │ is_active           │  │
│  └─────────────┘  │ entry_type  │  │ deleted_at          │  │
│                   │ category    │  └─────────────────────┘  │
│  ┌─────────────┐  │ requirements│                           │
│  │countries_i18n│  │ is_active   │  ┌─────────────────────┐  │
│  ├─────────────┤  │ is_popular  │  │    blog_posts       │  │
│  │ id (PK)     │  │ deleted_at  │  ├─────────────────────┤  │
│  │ country_code│  └─────────────┘  │ slug (PK)           │  │
│  │ locale      │                   │ title               │  │
│  │ name        │  ┌─────────────┐  │ description         │  │
│  │ name_long   │  │visa_types_  │  │ content (MDX)       │  │
│  │ about       │  │i18n         │  │ destination         │  │
│  └─────────────┘  ├─────────────┤  │ passport            │  │
│                   │ id (PK)     │  │ related_visas[]     │  │
│  ┌─────────────┐  │ visa_type_id│  │ tags[]              │  │
│  │affiliate_   │  │ locale      │  │ image               │  │
│  │partners     │  │ name        │  │ published_at        │  │
│  ├─────────────┤  │ description │  │ locale              │  │
│  │ id (PK)     │  │ requirements│  │ is_published        │  │
│  │ name        │  └─────────────┘  └─────────────────────┘  │
│  │ url_template│                                 │
│  │ utm_params  │                                 │
│  └─────────────┘                                 │
└─────────────────────────────────────────────────────────────┘
```

### Key Design Decisions

1. **Separate i18n Tables** - Multilingual content in dedicated tables (`countries_i18n`, `visa_types_i18n`) for flexible locale management
2. **Soft Deletes** - All tables have `deleted_at` for data recovery
3. **Auto Timestamps** - `created_at` / `updated_at` managed by Drizzle
4. **Proper Indexes** - Composite indexes on frequently queried columns
5. **Foreign Keys** - Drizzle references for type-safe relationships

---

## 🔄 Data Flow Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Client    │────▶│  Next.js    │────▶│  Service    │
│  (Browser)  │     │  App Router │     │   Layer     │
└─────────────┘     └──────┬──────┘     └──────┬──────┘
                           │                   │
                    ┌──────▼──────┐     ┌──────▼──────┐
                    │   Cache     │     │  Drizzle    │
                    │  (Workers   │     │  ORM + D1   │
                    │   Cache API)│     │  (SQLite)   │
                    └─────────────┘     └─────────────┘
```

### Rendering Strategies

| Page Type         | Strategy            | Revalidation |
| ----------------- | ------------------- | ------------ |
| Homepage          | SSG + ISR           | 1 hour       |
| Destination Pages | SSG (popular) + ISR | 24 hours     |
| Visa Detail Pages | ISR                 | 24 hours     |
| Passport Pages    | SSR                 | On-demand    |
| Blog Listing      | ISR                 | 1 hour       |
| Blog Posts        | SSG + ISR           | 24 hours     |
| Admin Pages       | SSR (authenticated) | N/A          |

---

## 🌐 Internationalization Architecture

### Locale Structure

```
/                          → English (default)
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

- **Routing**: `[locale]` segment in App Router
- **Translations**: JSON files in `src/app/i18n/locales/{locale}/`
- **RTL**: Dynamic `dir` attribute on `<html>` based on locale
- **Tailwind**: `rtl:` and `ltr:` prefixes for directional styles
- **Fallback**: English fallback for missing translations

---

## 🔐 Authentication Architecture

### Public Website

- **No authentication required** - Fully public access
- **Client-side passport preference** - Stored in localStorage/cookies

### Admin Panel

- **Clerk Authentication** - `@clerk/nextjs`
- **Middleware Protection** - `middleware.ts` protects all `/admin/*` routes
- **Role-based Access** - Admin role required
- **Session Management** - Handled by Clerk

---

## 🚀 Deployment Architecture

### Cloudflare Workers via OpenNext.js

```
GitHub Actions CI/CD
        │
        ▼
┌───────────────────┐
│  pnpm build       │
│  (Next.js +       │
│   OpenNext)       │
└─────────┬─────────┘
          │
          ▼
┌───────────────────┐
│  .open-next/      │
│  (Workers         │
│   artifacts)      │
└─────────┬─────────┘
          │
          ▼
┌───────────────────┐
│  wrangler deploy  │
│  (Cloudflare      │
│   Workers)        │
└─────────┬─────────┘
          │
    ┌─────┴─────┐
    ▼           ▼
Staging      Production
.gtv.io      gettravelvisa.com
```

### Environments

| Environment      | URL                             | Database      | Purpose                |
| ---------------- | ------------------------------- | ------------- | ---------------------- |
| Development      | localhost:3000                  | Local D1      | Local development      |
| Staging          | staging.gettravelvisa.com       | Staging D1    | Pre-production testing |
| Production       | gettravelvisa.com               | Production D1 | Live users             |
| Admin Staging    | admin-staging.gettravelvisa.com | Staging D1    | Admin testing          |
| Admin Production | admin.gettravelvisa.com         | Production D1 | Content management     |

---

## 📦 Package Dependencies (Workspace)

### Root `package.json` Workspaces

```json
{
  "workspaces": ["apps/*", "packages/*"]
}
```

### Key Internal Dependencies

```json
// apps/website/package.json
{
  "dependencies": {
    "@repo/database": "workspace:*",
    "@repo/ui": "workspace:*",
    "@repo/utils": "workspace:*",
    "@repo/auth": "workspace:*"
  }
}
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
- **Static Generation** - Popular destinations at build time

### Frontend

- **Next.js Image** - Optimized images with Cloudflare Image Optimization
- **Code Splitting** - Automatic via App Router
- **Dynamic Imports** - `next/dynamic` for heavy components
- **Font Optimization** - `next/font/google` with self-hosting
- **Bundle Analysis** - Regular monitoring

---

## 🔒 Security

### Implemented

- **Input Validation** - Zod schemas on all Server Actions
- **SQL Injection Prevention** - Drizzle ORM parameterized queries
- **XSS Protection** - React auto-escaping, MDX sanitization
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

- **Error Tracking** - All unhandled exceptions
- **Performance Monitoring** - Core Web Vitals, API latency
- **Release Tracking** - Source maps uploaded on deploy
- **Alerting** - Error rate spikes, performance regressions

### Cloudflare Analytics

- **Request Logs** - Workers requests, errors, latency
- **Cache Analytics** - Hit/miss ratios
- **D1 Metrics** - Query performance, storage

### Jitsu Analytics

- **Event Tracking** - Page views, searches, CTA clicks
- **User Journeys** - Funnel analysis
- **Custom Events** - Visa checks, applications started

---

## 🔄 CI/CD Pipeline

```yaml
# .github/workflows/ci.yml (simplified)
jobs:
  lint:
    runs: pnpm lint
  type-check:
    runs: pnpm type-check
  test:
    runs: pnpm test
  build:
    needs: [lint, type-check, test]
    runs: pnpm build
  deploy-staging:
    needs: build
    if: github.ref == 'refs/heads/main'
    runs: pnpm deploy:website && pnpm deploy:admin
  deploy-production:
    needs: build
    if: github.event_name == 'release'
    runs: pnpm deploy:website && pnpm deploy:admin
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
├── lib/services/__tests__/      # Service layer (country, visa, blog)
├── components/__tests__/        # UI components
├── lib/utils/__tests__/         # Utilities (json-ld, seo, flags)
├── app/[locale]/**/__tests__/   # Page components
```

### Key Test Patterns

- **Database Mocking** - Drizzle ORM mock with Promise chains
- **i18n Testing** - All 8 locales tested
- **RTL Testing** - Arabic layout verification
- **Accessibility** - axe-core in CI
- **Performance** - Lighthouse CI budgets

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

| Service                | Purpose            | Integration                |
| ---------------------- | ------------------ | -------------------------- |
| **Clerk**              | Admin auth         | `@clerk/nextjs` middleware |
| **Sentry**             | Error/performance  | `@sentry/nextjs`           |
| **Jitsu**              | Analytics          | `@jitsu/jitsu-react`       |
| **GTM**                | Tag management     | `@next/third-parties`      |
| **Cloudflare R2**      | File storage       | S3-compatible API          |
| **Unsplash**           | Destination images | Direct URLs in DB          |
| **Affiliate Partners** | Visa applications  | URL templates + UTM        |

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

---

## 📚 Related Documentation

- [Implemented Features](./implemented-features.md) - Complete feature list
- [Service Layer API](./service-layer-api.md) - Service function documentation
- [Database Schema](./database-schema.md) - Detailed schema documentation
- [Deployment Guide](./deployment-guide.md) - Deployment procedures
- [Admin Panel](./admin-panel.md) - Admin features documentation
- [Testing Strategy](./testing-strategy.md) - Testing approaches
