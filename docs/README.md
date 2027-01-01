# GetTravelVisa.com Documentation

**Last Updated**: December 2024  
**Version**: 2.0

This directory contains all project documentation, organized by purpose and currency.

---

## 📁 Directory Structure

```
docs/
├── architecture.md               # 🏗️ Fullstack Architecture Document (updated)
├── prd.md                        # 📋 Product Requirements Document (v3.0 - production)
├── front-end-spec.md             # 🎨 UI/UX Specification (v2.0 - implemented)
├── current-ui-enhancements.md    # 📈 Enhancement tracking & roadmap
├── brief.md                      # 📄 Project Brief (business context)
├── competitor-analysis.md        # 🏆 Competitive Analysis
├── market-research.md            # 📊 Market Research & SEO Strategy
├── content-strategy-2025–2026.md # ✍️ Content Strategy (2025-2026)
├── seo-metadata-system.md        # 🔍 SEO Metadata System Documentation
├── seo-audit-2026-03-05.md       # 📈 SEO Audit Results
├── accessibility-improvements.md # ♿ WCAG 2.1 AA Implementation Log
├── tasks.marketing.md            # ✅ Marketing Task Checklist
├── references.md                 # 🔗 External References
├── implemented-features.md       # 📋 Complete feature inventory (MVP + deployed)
├── architecture-overview.md      # 🏛️ Production monorepo architecture
├── service-layer-api.md          # 🔌 Country, Visa, Blog service function APIs
├── database-schema.md            # 🗄️ Complete Drizzle schema with indexes
├── deployment-guide.md           # ☁️ Cloudflare Workers deployment procedures
├── admin-panel.md                # 🛠️ Admin panel features and operations
├── cache-invalidation.md         # ♻️ Public site cache layers, purges and stale 404s
├── testing-strategy.md           # 🧪 Comprehensive testing approach
└── ui-architecture/              # 🏛️ UI Architecture Decision Records (legacy)
```

---

## 📚 Document Categories

### 🎯 Core Reference (Start Here)

| Document                                             | Purpose                                                | Audience                      |
| ---------------------------------------------------- | ------------------------------------------------------ | ----------------------------- |
| [`prd.md`](prd.md)                                   | Product requirements, implemented features, roadmap    | PMs, Developers, Stakeholders |
| [`architecture.md`](architecture.md)                 | System architecture, tech stack, data flows            | Architects, Developers        |
| [`implemented-features.md`](implemented-features.md) | Complete feature inventory with implementation details | All Team Members              |

### 🔧 Technical Implementation

| Document                                               | Purpose                                           | Audience           |
| ------------------------------------------------------ | ------------------------------------------------- | ------------------ |
| [`architecture-overview.md`](architecture-overview.md) | Monorepo structure, deployment, data flows        | Developers, DevOps |
| [`service-layer-api.md`](service-layer-api.md)         | Country, Visa, Blog service function APIs         | Developers         |
| [`database-schema.md`](database-schema.md)             | Drizzle schema, tables, indexes, migrations       | Developers, DBAs   |
| [`deployment-guide.md`](deployment-guide.md)           | Cloudflare Workers deployment, CI/CD, secrets     | DevOps, Developers |
| [`cache-invalidation.md`](cache-invalidation.md)       | Cache layers, purge paths and stale 404 entries   | Developers, DevOps |
| [`testing-strategy.md`](testing-strategy.md)           | Unit, integration, E2E, a11y, performance testing | QA, Developers     |

### 🎨 Design & UX

| Document                                                         | Purpose                                    | Audience                   |
| ---------------------------------------------------------------- | ------------------------------------------ | -------------------------- |
| [`front-end-spec.md`](front-end-spec.md)                         | Complete UI/UX specification (implemented) | Designers, Developers      |
| [`current-ui-enhancements.md`](current-ui-enhancements.md)       | Enhancement status tracking & roadmap      | PMs, Designers, Developers |
| [`accessibility-improvements.md`](accessibility-improvements.md) | WCAG 2.1 AA implementation log             | QA, Developers             |

### 📈 Product & Marketing

| Document                                                         | Purpose                                | Audience           |
| ---------------------------------------------------------------- | -------------------------------------- | ------------------ |
| [`brief.md`](brief.md)                                           | Business context, user personas, goals | PMs, Stakeholders  |
| [`competitor-analysis.md`](competitor-analysis.md)               | Market positioning, differentiation    | PMs, Marketing     |
| [`market-research.md`](market-research.md)                       | SEO strategy, keyword research         | Marketing, SEO     |
| [`content-strategy-2025–2026.md`](content-strategy-2025–2026.md) | Editorial calendar, content pillars    | Content, Marketing |
| [`tasks.marketing.md`](tasks.marketing.md)                       | Marketing setup checklist              | Marketing          |

### 🔍 SEO & Technical

| Document                                             | Purpose                                    | Audience        |
| ---------------------------------------------------- | ------------------------------------------ | --------------- |
| [`seo-metadata-system.md`](seo-metadata-system.md)   | Metadata, JSON-LD, sitemaps implementation | Developers, SEO |
| [`seo-audit-2026-03-05.md`](seo-audit-2026-03-05.md) | SEO audit results & recommendations        | SEO, PMs        |

---

## 🚀 Quick Start for New Team Members

1. **Read** [`brief.md`](brief.md) - Understand the product vision
2. **Review** [`prd.md`](prd.md) - See what's implemented and what's next
3. **Explore** [`implemented-features.md`](implemented-features.md) - Feature inventory
4. **Reference** [`architecture-overview.md`](architecture-overview.md) - System structure
5. **Use** [`service-layer-api.md`](service-layer-api.md) - When working with services
6. **Follow** [`deployment-guide.md`](deployment-guide.md) - For deployments

---

## 📝 Documentation Standards

### Versioning

- **Major** (v1.0 → v2.0): Significant structural changes, new architecture
- **Minor** (v2.0 → v2.1): New features, significant updates
- **Patch** (v2.1 → v2.1.1): Corrections, small clarifications

### Status Indicators

- 🟢 **Production** - Live and verified
- 🟡 **Staging** - Deployed to staging, under review
- 🔄 **In Progress** - Active development
- 📋 **Planned** - Scheduled, not started
- 🚫 **Deprecated** - No longer maintained

### Update Triggers

Update documentation when:

- ✅ New feature deployed to production
- 🏗️ Architecture changes (database, deployment, auth)
- 🔧 API changes (service layer, public endpoints)
- 🐛 Significant bug fixes affecting user flows
- 📊 Metrics/analytics changes

---

## 🔗 Related Repositories

| Repo                | Purpose                                        |
| ------------------- | ---------------------------------------------- |
| `evisa` (this repo) | Main monorepo: website, admin, shared packages |
| `packages/database` | Drizzle schema, migrations, connection         |
| `packages/ui`       | Shared UI components (shadcn-based)            |
| `packages/utils`    | Shared utilities                               |
| `packages/auth`     | Clerk authentication utilities                 |

---

## 📞 Contacts

| Area              | Contact            |
| ----------------- | ------------------ |
| Architecture      | Architecture Team  |
| Frontend/UI       | UX Expert Team     |
| Backend/Services  | Backend Team       |
| DevOps/Deployment | DevOps Team        |
| Product           | Product Management |
| Content/SEO       | Marketing Team     |

---

## 📄 License

Internal documentation - GetTravelVisa.com proprietary. Do not distribute externally.
