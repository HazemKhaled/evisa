# Deployment Guide

**Last Updated**: December 2024  
**Version**: 1.0  
**Status**: Production Deployed

Complete deployment procedures for GetTravelVisa.com on Cloudflare Workers via OpenNext.js.

---

## 🏗️ Prerequisites

### Required Tools

- **Node.js**: 20+ (LTS)
- **PNPM**: 9+ (workspace support)
- **Wrangler CLI**: 3.x (`npm install -g wrangler`)
- **Cloudflare Account**: With Workers, D1, R2 access

### Required Cloudflare Resources

| Resource         | Staging                 | Production           |
| ---------------- | ----------------------- | -------------------- |
| **Workers**      | `gettravelvisa-staging` | `gettravelvisa-prod` |
| **D1 Database**  | `gtv-db-staging`        | `gtv-db-prod`        |
| **R2 Bucket**    | `gtv-assets-staging`    | `gtv-assets-prod`    |
| **KV Namespace** | `gtv-cache-staging`     | `gtv-cache-prod`     |

### Environment Variables

#### Website App (`apps/website/.env`)

```env
# Public (client-side)
NEXT_PUBLIC_APP_URL=https://staging.gettravelvisa.com
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...

# Private (server-side)
CLERK_SECRET_KEY=sk_test_...
SENTRY_DSN=https://xxx@sentry.io/xxx
JITSU_API_KEY=xxx
JITSU_HOST=https://track.example.com
GTM_CONTAINER_ID=GTM-XXXXX

# Database (injected by Wrangler)
# DATABASE_URL - auto-injected from D1 binding
```

#### Admin App (`apps/admin/.env`)

```env
# Public
NEXT_PUBLIC_APP_URL=https://admin-staging.gettravelvisa.com
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...

# Private
CLERK_SECRET_KEY=sk_test_...
CLERK_WEBHOOK_SECRET=whsec_...
SENTRY_DSN=https://xxx@sentry.io/xxx

# Database (injected by Wrangler)
```

---

## 🔧 Local Development

### Initial Setup

```bash
# Clone and install
git clone <repo>
cd evisa
pnpm install

# Setup Husky hooks
pnpm exec husky init

# Generate D1 types
pnpm db:generate

# Apply local migrations
pnpm db:migrate

# Start development servers
pnpm dev                    # Both apps (website:3000, admin:3001)
# Or individually:
pnpm dev:website           # Website only
pnpm dev:admin             # Admin only
```

### Local D1 Database

```bash
# Start local D1
wrangler d1 execute gtv-db --local --file=./migrations/0001_initial.sql

# Or use Wrangler dev with local D1
wrangler dev --local --persist-to=.wrangler/state
```

### Environment Files

```bash
# Copy examples
cp apps/website/.env.example apps/website/.env
cp apps/admin/.env.example apps/admin/.env

# Edit with your local values
```

---

## 🏭 Build Process

### Build Commands

```bash
# Build all apps
pnpm build

# Build specific app
pnpm build:website
pnpm build:admin

# Build with OpenNext transformation
pnpm --filter @repo/website build
pnpm --filter @repo/admin build
```

### Build Output

```
apps/website/
├── .open-next/              # OpenNext Cloudflare artifacts
│   ├── worker.js            # Main worker entry
│   ├── assets/              # Static assets for R2/CDN
│   └── ...                  # Other worker files

apps/admin/
├── .open-next/              # Admin worker artifacts
```

### Build Verification

```bash
# Type checking
pnpm type-check

# Linting
pnpm lint

# Tests
pnpm test
pnpm test:coverage
```

---

## 🚀 Deployment

### Staging Deployment

```bash
# 1. Ensure on main branch with latest changes
git checkout main
git pull origin main

# 2. Run full CI checks locally
pnpm type-check && pnpm lint && pnpm test

# 3. Build
pnpm build

# 4. Deploy website to staging
wrangler deploy --env staging --config apps/website/wrangler.jsonc

# 5. Deploy admin to staging
wrangler deploy --env staging --config apps/admin/wrangler.jsonc

# 6. Run database migrations on staging D1
wrangler d1 migrations apply gtv-db-staging --remote --config apps/website/wrangler.jsonc

# 7. Verify deployment
curl -I https://staging.gettravelvisa.com
curl -I https://admin-staging.gettravelvisa.com
```

### Production Deployment

```bash
# 1. Create release tag
git tag -a v1.2.0 -m "Release v1.2.0: Feature description"
git push origin v1.2.0

# 2. GitHub Actions will trigger production deployment
#    Or manually:
wrangler deploy --env production --config apps/website/wrangler.jsonc
wrangler deploy --env production --config apps/admin/wrangler.jsonc

# 3. Run production migrations
wrangler d1 migrations apply gtv-db-prod --remote --config apps/website/wrangler.jsonc

# 4. Verify production
curl -I https://gettravelvisa.com
curl -I https://admin.gettravelvisa.com

# 5. Upload Sentry source maps (if configured)
pnpm sentry:upload-sourcemaps
```

---

## 📦 Wrangler Configuration

### Website `wrangler.jsonc`

```jsonc
{
  "$schema": "https://wrangler.cloudflare.com/wrangler.json",
  "name": "gettravelvisa-website",
  "main": ".open-next/worker.js",
  "compatibility_date": "2024-12-01",
  "compatibility_flags": ["nodejs_compat"],

  "vars": {
    "NEXT_PUBLIC_APP_URL": "https://gettravelvisa.com",
  },

  "d1_databases": [
    { "binding": "DB", "database_name": "gtv-db", "database_id": "xxx" },
  ],

  "r2_buckets": [{ "binding": "ASSETS", "bucket_name": "gtv-assets" }],

  "kv_namespaces": [{ "binding": "CACHE", "id": "xxx", "preview_id": "xxx" }],

  "observability": {
    "enabled": true,
  },

  "env": {
    "staging": {
      "name": "gettravelvisa-staging",
      "vars": { "NEXT_PUBLIC_APP_URL": "https://staging.gettravelvisa.com" },
      "d1_databases": [
        {
          "binding": "DB",
          "database_name": "gtv-db-staging",
          "database_id": "xxx",
        },
      ],
      "r2_buckets": [
        { "binding": "ASSETS", "bucket_name": "gtv-assets-staging" },
      ],
      "kv_namespaces": [{ "binding": "CACHE", "id": "xxx" }],
    },
    "production": {
      "name": "gettravelvisa-prod",
      "vars": { "NEXT_PUBLIC_APP_URL": "https://gettravelvisa.com" },
      "d1_databases": [
        {
          "binding": "DB",
          "database_name": "gtv-db-prod",
          "database_id": "xxx",
        },
      ],
      "r2_buckets": [{ "binding": "ASSETS", "bucket_name": "gtv-assets-prod" }],
      "kv_namespaces": [{ "binding": "CACHE", "id": "xxx" }],
    },
  },
}
```

### Admin `wrangler.jsonc`

```jsonc
{
  "$schema": "https://wrangler.cloudflare.com/wrangler.json",
  "name": "gettravelvisa-admin",
  "main": ".open-next/worker.js",
  "compatibility_date": "2024-12-01",
  "compatibility_flags": ["nodejs_compat"],

  "vars": {
    "NEXT_PUBLIC_APP_URL": "https://admin.gettravelvisa.com",
  },

  "d1_databases": [
    { "binding": "DB", "database_name": "gtv-db", "database_id": "xxx" },
  ],

  "env": {
    "staging": {
      "name": "gettravelvisa-admin-staging",
      "vars": {
        "NEXT_PUBLIC_APP_URL": "https://admin-staging.gettravelvisa.com",
      },
    },
    "production": {
      "name": "gettravelvisa-admin-prod",
      "vars": { "NEXT_PUBLIC_APP_URL": "https://admin.gettravelvisa.com" },
    },
  },
}
```

---

## 🗄️ Database Migrations

### Migration Workflow

```bash
# 1. Make schema changes in packages/database/src/schema/*.ts

# 2. Generate migration
pnpm db:generate
# Creates: packages/database/migrations/0002_change_description.sql

# 3. Review generated SQL
cat packages/database/migrations/0002_*.sql

# 4. Apply locally for testing
pnpm db:migrate

# 5. Test locally with pnpm dev

# 6. Commit migration file
git add packages/database/migrations/0002_*.sql
git commit -m "db: add visa_eligibility.notes column"

# 7. Deploy migration with code (CI/CD handles this)
```

### Migration Commands

```bash
# Local development
pnpm db:migrate                    # Apply to local D1
pnpm db:migrate:remote             # Apply to remote (staging/prod via env)

# Check migration status
wrangler d1 migrations list gtv-db --remote
wrangler d1 migrations list gtv-db-staging --remote

# Rollback (if needed)
wrangler d1 migrations apply gtv-db --remote --dry-run
# Then manually create rollback migration
```

### Production Migration Safety

- **Always backup** before production migrations
- **Test on staging** first
- **Run during low traffic** windows
- **Monitor Sentry** for errors post-migration
- **Have rollback plan** ready

---

## 🔐 Secrets Management

### Setting Secrets

```bash
# Website secrets
wrangler secret put CLERK_SECRET_KEY --env staging --config apps/website/wrangler.jsonc
wrangler secret put SENTRY_DSN --env staging --config apps/website/wrangler.jsonc
wrangler secret put JITSU_API_KEY --env staging --config apps/website/wrangler.jsonc

# Admin secrets
wrangler secret put CLERK_SECRET_KEY --env staging --config apps/admin/wrangler.jsonc
wrangler secret put CLERK_WEBHOOK_SECRET --env staging --config apps/admin/wrangler.jsonc

# Production
wrangler secret put CLERK_SECRET_KEY --env production --config apps/website/wrangler.jsonc
# ... etc
```

### Listing Secrets

```bash
wrangler secret list --env staging --config apps/website/wrangler.jsonc
wrangler secret list --env production --config apps/website/wrangler.jsonc
```

### GitHub Actions Secrets

Configure in GitHub repo settings → Secrets and variables → Actions:

| Secret                     | Description                              |
| -------------------------- | ---------------------------------------- |
| `CLOUDFLARE_API_TOKEN`     | API token with Workers/D1/R2 permissions |
| `CLOUDFLARE_ACCOUNT_ID`    | Cloudflare account ID                    |
| `STAGING_DATABASE_ID`      | Staging D1 database ID                   |
| `PROD_DATABASE_ID`         | Production D1 database ID                |
| `CLERK_SECRET_KEY_STAGING` | Staging Clerk secret                     |
| `CLERK_SECRET_KEY_PROD`    | Production Clerk secret                  |
| `SENTRY_DSN`               | Sentry DSN                               |
| `JITSU_API_KEY`            | Jitsu API key                            |

---

## 🔄 CI/CD Pipeline

### GitHub Actions Workflow (`.github/workflows/deploy.yml`)

```yaml
name: Deploy to Cloudflare

on:
  push:
    branches: [main]
  release:
    types: [published]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v2
      - uses: actions/setup-node@v4
        with: { node-version: "20", cache: "pnpm" }
      - run: pnpm install --frozen-lockfile
      - run: pnpm type-check
      - run: pnpm lint
      - run: pnpm test
      - run: pnpm test:coverage

  build:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v2
      - uses: actions/setup-node@v4
        with: { node-version: "20", cache: "pnpm" }
      - run: pnpm install --frozen-lockfile
      - run: pnpm build
      - uses: actions/upload-artifact@v4
        with:
          name: open-next-output
          path: |
            apps/website/.open-next
            apps/admin/.open-next

  deploy-staging:
    needs: build
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/download-artifact@v4
        with: { name: open-next-output }
      - run: wrangler deploy --env staging --config apps/website/wrangler.jsonc
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
      - run: wrangler deploy --env staging --config apps/admin/wrangler.jsonc
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}

  deploy-production:
    needs: build
    if: github.event_name == 'release'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/download-artifact@v4
        with: { name: open-next-output }
      - run: wrangler deploy --env production --config apps/website/wrangler.jsonc
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
      - run: wrangler deploy --env production --config apps/admin/wrangler.jsonc
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
      - run: wrangler d1 migrations apply gtv-db-prod --remote
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          DATABASE_ID: ${{ secrets.PROD_DATABASE_ID }}
```

---

## ✅ Post-Deployment Verification

### Health Checks

```bash
# Website
curl -s https://gettravelvisa.com/api/health | jq .
curl -s https://gettravelvisa.com/en/d/ae | grep -c "United Arab Emirates"

# Admin
curl -s https://admin.gettravelvisa.com/api/health | jq .

# Sitemaps
curl -s https://gettravelvisa.com/sitemap-index.xml | xmllint --format -
curl -s https://gettravelvisa.com/en/d/ae/sitemap.xml | xmllint --format -

# SEO Metadata
curl -s https://gettravelvisa.com/en/d/ae | grep -A5 "json-ld"
```

### Smoke Tests

```bash
# Critical user journeys
1. Homepage loads with destinations
2. Search form works (passport + destination)
3. Destination page loads with visa options
4. Visa detail page shows requirements
5. Blog listing loads
6. Blog post renders MDX
7. Language switcher works (all 8)
8. RTL layout works (Arabic)
9. Admin login works
10. Admin CRUD operations work
```

### Monitoring

- **Sentry**: Check for new errors/releases
- **Cloudflare Analytics**: Request volume, errors, latency
- **Jitsu**: Event tracking verification
- **Lighthouse CI**: Performance budgets

---

## 🔄 Rollback Procedures

### Worker Rollback

```bash
# List deployments
wrangler deployments list --env production --config apps/website/wrangler.jsonc

# Rollback to previous
wrangler rollback <deployment-id> --env production --config apps/website/wrangler.jsonc
```

### Database Rollback

```bash
# Create rollback migration
pnpm db:generate --name rollback_description

# Apply rollback
wrangler d1 migrations apply gtv-db-prod --remote
```

### Full Rollback

```bash
# 1. Rollback workers (both apps)
# 2. Rollback database (if migration was applied)
# 3. Verify health checks
# 4. Notify team
```

---

## 🚨 Troubleshooting

### Common Issues

| Issue                       | Cause              | Solution                                            |
| --------------------------- | ------------------ | --------------------------------------------------- |
| `D1 connection failed`      | Binding mismatch   | Check `wrangler.jsonc` D1 binding name matches code |
| `Worker CPU limit exceeded` | Slow queries       | Optimize queries, add caching, check indexes        |
| `Assets not loading`        | R2 binding missing | Verify R2 bucket binding in wrangler.jsonc          |
| `i18n not working`          | Locale detection   | Check middleware and `[locale]` routing             |
| `Admin auth loop`           | Clerk config       | Verify Clerk domain, publishable/secret keys        |

### Debug Commands

```bash
# Worker logs
wrangler tail --env staging --config apps/website/wrangler.jsonc

# D1 query
wrangler d1 execute gtv-db-staging --remote --command "SELECT * FROM countries LIMIT 5"

# Check bindings
wrangler dev --env staging --config apps/website/wrangler.jsonc
```

---

## 📋 Deployment Checklist

### Pre-Deployment

- [ ] All tests pass (`pnpm test`)
- [ ] Type checking passes (`pnpm type-check`)
- [ ] Linting passes (`pnpm lint`)
- [ ] Build succeeds (`pnpm build`)
- [ ] Migration reviewed and tested on staging
- [ ] Secrets configured for target environment
- [ ] Changelog updated

### Deployment

- [ ] Staging deployed and verified
- [ ] Staging smoke tests pass
- [ ] Production deployed (via release or manual)
- [ ] Production migrations applied
- [ ] Production smoke tests pass
- [ ] Sentry release created with source maps

### Post-Deployment

- [ ] Monitor Sentry for 30 minutes
- [ ] Check Cloudflare Analytics
- [ ] Verify Jitsu events flowing
- [ ] Confirm sitemaps accessible
- [ ] Test critical user journeys
- [ ] Notify team of deployment

---

## 🔗 Related Documentation

- [Architecture Overview](./architecture-overview.md) - System architecture
- [Database Schema](./database-schema.md) - Migration details
- [Admin Panel](./admin-panel.md) - Admin deployment specifics
- [Service Layer API](./service-layer-api.md) - Service deployment considerations
