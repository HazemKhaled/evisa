# Deployment Guide

**Last Updated**: December 2026  
**Version**: 2.0  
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

| Resource   | Name                 | Used by                       |
| ---------- | -------------------- | ----------------------------- |
| **Worker** | `gtv`                | website                       |
| **Worker** | `gtv-admin`          | admin panel                   |
| **D1**     | `gtv-db`             | application data (both)       |
| **D1**     | `gtv-opennext-cache` | Next.js tag/incremental cache |
| **R2**     | `gtv-cache`          | website cache                 |
| **R2**     | `gtv-admin-cache`    | admin cache                   |

There is no staging environment. Each config has a `previews` block that provisions separate
preview resources (`gtv-opennext-cache-preview`, `gtv-app-preview`, `gtv-cache-preview`,
`gtv-admin-cache-preview`), and preview URLs are how a change gets tested before production.

### Environment Variables

#### Website App (`apps/website/.env`)

```env
# Public (client-side)
NEXT_PUBLIC_APP_URL=https://gettravelvisa.com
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
NEXT_PUBLIC_APP_URL=https://admin.gettravelvisa.com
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

### How a deploy happens

There is no deploy workflow. `.github/workflows` holds two files: `test.yml` (type-check, lint,
tests and an OpenNext build on every push to `main` and every pull request) and
the admin Worker's cron trigger (daily visa eligibility ingestion). Nothing deploys from a merge, a
tag or a GitHub release, and pushing a tag does nothing.

Deploying is a manual `wrangler deploy` from a local checkout. Production is the top-level
configuration in each wrangler file, so there is no `--env` flag:

```bash
# 1. Latest main, clean tree
git checkout main && git pull origin main

# 2. Full checks
pnpm install --frozen-lockfile
pnpm type-check && pnpm lint && pnpm test

# 3. Build both OpenNext apps
pnpm --filter @repo/website exec opennextjs-cloudflare build
pnpm --filter @repo/admin exec opennextjs-cloudflare build

# 4. Deploy (top-level config = production)
wrangler deploy --config apps/website/wrangler.jsonc   # worker: gtv
wrangler deploy --config apps/admin/wrangler.jsonc     # worker: gtv-admin

# 5. Apply pending migrations to the production D1 (binding DB -> gtv-db)
pnpm db:migrate:remote

# 6. Verify
curl -I https://gettravelvisa.com
curl -I https://admin.gettravelvisa.com
```

Secrets are set per Worker and never committed to `wrangler.jsonc`; see
[Secrets Management](#-secrets-management). If Cloudflare's Git integration is enabled on a
Worker in the dashboard, that build deploys on its own schedule and is independent of this
procedure.

### Workers Builds: where the Preview commands live

The Workers Builds build and deploy commands are **not in this repository**. They live in the
Cloudflare dashboard (Workers & Pages -> the Worker -> Settings -> Build) and in the Builds API.
`wrangler.jsonc` describes the Worker; it does not describe the CI. Per Worker they must be:

| Setting        | Production | Preview                       |
| -------------- | ---------- | ----------------------------- |
| Build command  | _(empty)_  | `pnpm opennextjs-cloudflare build` |
| Deploy command | `pnpm deploy` | `npx wrangler preview`     |

Production's build command is deliberately empty. Its deploy command is the whole chain - the
pending-migrations gate, `opennextjs-cloudflare build`, the Sentry upload and
`opennextjs-cloudflare deploy` - run once, in the production context, where the Worker name in
`wrangler.jsonc` matches the Worker being deployed.

A Preview build cannot run that chain. It deploys a branch-isolated Worker, so the final
`wrangler deploy` refuses:

```
✘ [ERROR] The name in your wrangler.jsonc file (gtv) must match the name of your Worker.
  Please update the name field in your wrangler.jsonc file.
```

That is what a Preview build command set to `pnpm deploy` looks like: every branch build dies at
the last step, after a full OpenNext build, having already written into production's R2
incremental cache and tag database. Production stays green the whole time, so the failure reads as
PR-only and the check carries no error text.

Two things that are easy to lose an afternoon to:

- Editing `previews_base_config` only affects Previews created **afterwards**. To push the change
  into the existing ones, send the same PATCH with `?patch_existing_previews=true`:

  ```bash
  curl -X PATCH \
    "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/builds/workers/$WORKER_TAG?patch_existing_previews=true" \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    -H 'Content-Type: application/json' \
    --data '{"previews_base_config":{"build_command":"pnpm opennextjs-cloudflare build","deploy_command":"npx wrangler preview"}}'
  ```

- The Builds API only accepts a **user-owned** token (My Profile -> API Tokens). An account-owned
  token returns `401 12006 Invalid token` on every `/builds/` path whatever permissions it holds.

---

## 📦 Wrangler Configuration

Both configs are single production configs. Neither has an `env.staging` or `env.production`
block: the top-level keys describe the production Worker, and a `previews` block lists the
resources a preview deployment uses. `wrangler deploy --config apps/website/wrangler.jsonc` with
no `--env` deploys production.

`apps/website/wrangler.jsonc`, reduced to the keys that matter:

```jsonc
{
  "name": "gtv",
  "main": ".open-next/worker.js",
  "compatibility_date": "2026-03-15",
  "compatibility_flags": ["nodejs_compat", "global_fetch_strictly_public"],
  "assets": { "binding": "ASSETS", "directory": ".open-next/assets" },
  "routes": [
    { "pattern": "gettravelvisa.com", "custom_domain": true },
    { "pattern": "www.gettravelvisa.com", "custom_domain": true },
  ],
  "d1_databases": [
    { "binding": "NEXT_TAG_CACHE_D1", "database_name": "gtv-opennext-cache" },
    {
      "binding": "DB",
      "database_name": "gtv-db",
      "migrations_dir": "../../packages/database/drizzle",
    },
  ],
  "r2_buckets": [
    { "binding": "NEXT_INC_CACHE_R2_BUCKET", "bucket_name": "gtv-cache" },
  ],
  "vars": { "NEXT_PUBLIC_APP_URL": "https://gettravelvisa.com" },
  "previews": {
    // preview-only resources, e.g. gtv-opennext-cache-preview and gtv-cache-preview
  },
}
```

`apps/admin/wrangler.jsonc` has the same shape: `"name": "gtv-admin"`, R2 `gtv-admin-cache`, the
same `gtv-db` D1 database, and its own `previews` block. Treat the two files as the source of
truth for resource names; the table above mirrors them.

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

# 7. Commit the migration with the code; apply it with `pnpm db:migrate:remote` when you deploy
```

### Migration Commands

````bash
# Local development
pnpm db:migrate                    # Apply to the local D1
pnpm db:migrate:remote             # Apply to the production D1 (binding DB -> gtv-db)

# Migrations are a deliberate step, never a side effect of a deploy

Migrations run only through wrangler, by hand, with a command that names the
database:

```bash
# production (gtv-db)
pnpm --filter @repo/database db:migrate:remote

# preview (gtv-app-preview)
pnpm --filter @repo/database db:migrate:preview

# what is pending, without applying anything
pnpm --filter @repo/database db:migrations:check:prod
pnpm --filter @repo/database db:migrations:check:preview
````

Both Worker deploys run the pending-migrations gate before the build:
`node packages/database/scripts/check-pending-migrations.mjs --target production`.
The gate lists what is unapplied and fails the build. It never applies anything,
so a deploy either proceeds because the database is already migrated, or stops
and names the migration you forgot.

Preview builds additionally run `apply-preview-migrations.mjs`, which targets an
explicit preview config (`packages/database/wrangler.migrations.preview.jsonc`)
with the preview database at the top level. There is no `--preview` flag and no
fallback: if the resolved database id equals production's, the build fails.

This exists because a schema change reached code without reaching the database,
and nothing in either deploy path looked. The signal was missing, not the
tooling.

# Check migration status

wrangler d1 migrations list DB --remote --config apps/website/wrangler.jsonc

# Rollback (if needed)

wrangler d1 migrations apply gtv-db --remote --dry-run

# Then manually create rollback migration

````

### Production Migration Safety

- **Always backup** before production migrations
- **Apply and test locally first** (`pnpm db:migrate`, `pnpm dev`); there is no staging database
- **Run during low traffic** windows
- **Monitor Sentry** for errors post-migration
- **Have rollback plan** ready

---

## 🔐 Secrets Management

### Setting Secrets

Secrets belong to a Worker, so target the config file rather than an `--env`:

```bash
# Website worker (gtv)
wrangler secret put CLERK_SECRET_KEY --config apps/website/wrangler.jsonc
wrangler secret put SENTRY_DSN --config apps/website/wrangler.jsonc
wrangler secret put JITSU_API_KEY --config apps/website/wrangler.jsonc

# Admin worker (gtv-admin)
wrangler secret put CLERK_SECRET_KEY --config apps/admin/wrangler.jsonc
wrangler secret put CLERK_WEBHOOK_SECRET --config apps/admin/wrangler.jsonc
````

The admin MCP needs no extra secret: it accepts Clerk OAuth access tokens whose audience is
`https://admin.gettravelvisa.com/api/mcp`, the URL registered in the Clerk dashboard under
**Agents → MCP servers**. Set `MCP_RESOURCE_URL` only when that URL differs from the default.

### Listing Secrets

```bash
wrangler secret list --config apps/website/wrangler.jsonc
wrangler secret list --config apps/admin/wrangler.jsonc
```

### GitHub Actions Secrets

Only the two existing workflows read repository secrets:

| Secret                  | Workflow                      | Description                      |
| ----------------------- | ----------------------------- | -------------------------------- |
| `CODECOV_TOKEN`         | `test.yml`                    | Coverage upload                  |

There are no deployment secrets, because nothing in Actions deploys.

---

## 🔄 CI/CD Pipeline

CI runs checks; deployment is manual.

### `.github/workflows/test.yml` (Code checks)

- Triggers: push to `main`, every pull request, manual dispatch.
- A matrix job runs `type-check`, `lint` and `test:ci` (coverage goes to Codecov).
- A second job builds both OpenNext apps (`opennextjs-cloudflare build` for `@repo/website` and
  `@repo/admin`), so a build break fails the pull request.

### Visa eligibility ingest (Cloudflare Cron Trigger)

- Runs in the admin Worker, not in GitHub Actions: `apps/admin/src/worker.ts` wraps the generated
  OpenNext worker and adds a `scheduled` handler, and `apps/admin/wrangler.jsonc` declares
  `triggers.crons` at `10 3 * * *` (03:10 UTC, 06:10 Asia/Riyadh).
- It calls the same `runVisaEligibilityIngest` the CLI calls, so there is one implementation.
- Applies only rules both sources agree on, queues disagreements for an admin, and fails the
  invocation when either source has stopped refreshing.
- No Cloudflare API token or account id is involved: the Worker already has the `DB` binding.
- A failed run is visible in Workers Logs (observability is enabled for this Worker) rather than as
  a red GitHub job, which is the trade for not needing a token.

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
wrangler deployments list --config apps/website/wrangler.jsonc

# Rollback to previous
wrangler rollback <deployment-id> --config apps/website/wrangler.jsonc
```

### Database Rollback

```bash
# Create rollback migration
pnpm db:generate --name rollback_description

# Apply rollback
wrangler d1 migrations apply DB --remote --config apps/website/wrangler.jsonc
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
wrangler tail --config apps/website/wrangler.jsonc

# D1 query (read-only; content changes go through the admin panel)
wrangler d1 execute DB --remote --config apps/website/wrangler.jsonc --command "SELECT * FROM countries LIMIT 5"

# Local run against the real config
wrangler dev --config apps/website/wrangler.jsonc
```

---

## 📋 Deployment Checklist

### Pre-Deployment

- [ ] All tests pass (`pnpm test`)
- [ ] Type checking passes (`pnpm type-check`)
- [ ] Linting passes (`pnpm lint`)
- [ ] Build succeeds (`pnpm build`)
- [ ] Migration reviewed and applied locally first
- [ ] Secrets present on both Workers (`wrangler secret list`)
- [ ] Changelog updated

### Deployment

- [ ] Both Workers deployed manually (`gtv`, `gtv-admin`)
- [ ] Production migrations applied (`pnpm db:migrate:remote`)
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
