# Admin Panel Documentation

**Last Updated**: December 2024  
**Version**: 1.0  
**Status**: Production Deployed

Complete documentation for the GetTravelVisa.com admin panel (`apps/admin`).

---

## 🎯 Overview

The admin panel is a separate Next.js application providing CRUD interfaces for managing all content and data in the platform.

- **URL**: `https://admin.gettravelvisa.com` (production), `https://admin-staging.gettravelvisa.com` (staging)
- **Port**: 3001 (local development)
- **Framework**: Next.js 15 with App Router
- **Authentication**: Clerk (`@clerk/nextjs`)
- **Deployment**: Cloudflare Workers via OpenNext.js

---

## 🔐 Authentication

### Clerk Integration

- **Package**: `@clerk/nextjs` (latest)
- **Middleware**: `apps/admin/src/middleware.ts` protects all routes
- **Access model**: there is no application-level role check. Access is controlled in Clerk:
  sign-up is disabled and only invited accounts exist, so every account that can sign in has full
  admin access. Server actions are reachable by POST from anyone, so each one must enforce auth
  itself (see `SECURITY_MODEL.md`)
- **Session**: Handled by Clerk (JWT in cookies)

### Environment Variables

```env
# apps/admin/.env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_...
CLERK_SECRET_KEY=sk_live_...
CLERK_WEBHOOK_SECRET=whsec_...
NEXT_PUBLIC_APP_URL=https://admin.gettravelvisa.com
```

### Middleware Protection

```typescript
// apps/admin/src/middleware.ts
import { authMiddleware } from "@clerk/nextjs/server";

export default authMiddleware({
  publicRoutes: ["/api/webhook/clerk"], // Only webhook is public
  ignoredRoutes: ["/api/webhook/clerk"],
});

export const config = {
  matcher: ["/((?!.*\\..*|_next).*)", "/", "/(api|trpc)(.*)"],
};
```

---

## 📁 Route Structure

```
apps/admin/src/app/
├── layout.tsx              # Root layout with Clerk provider
├── page.tsx                # Dashboard (redirects to /countries)
├── globals.css             # Admin-specific styles
├── middleware.ts           # Clerk auth middleware
├── countries/              # Country management
│   ├── page.tsx            # List all countries
│   ├── new/page.tsx        # Create new country
│   ├── [code]/page.tsx     # View/edit country
│   └── [code]/i18n/page.tsx # Manage translations
├── visa-types/             # Visa type management
│   ├── page.tsx            # List all visa types
│   ├── new/page.tsx        # Create visa type
│   └── [id]/page.tsx       # View/edit visa type
├── eligibility/            # Visa eligibility management
│   ├── page.tsx            # Matrix view
│   ├── new/page.tsx        # Create eligibility rule
│   └── [id]/page.tsx       # Edit eligibility rule
└── blog-posts/             # Blog post management
    ├── page.tsx            # List all posts
    ├── new/page.tsx        # Create new post (MDX editor)
    ├── [slug]/page.tsx     # View/edit post
    └── components/         # Blog-specific components
```

---

## 🌍 Countries Management

### Features

- **List View**: Paginated table with search, filter by continent, active status
- **Create/Edit**: Form with all country fields
- **Multilingual**: Separate tab/page for managing translations (8 languages)
- **Images**: Hero image and flag URL fields
- **Popular Flag**: Mark destinations as popular for homepage featuring

### Fields

| Field            | Type        | Required | Description                    |
| ---------------- | ----------- | -------- | ------------------------------ |
| Code             | ISO Alpha-2 | Yes      | Primary key (e.g., 'AE', 'US') |
| Continent        | Select      | Yes      | Africa, Asia, Europe, etc.     |
| Region           | Text        | No       | Subregion                      |
| Hero Image       | URL         | No       | Unsplash or CDN URL            |
| Flag Image       | URL         | No       | Flag SVG/PNG URL               |
| Is Active        | Boolean     | Yes      | Visible in catalog             |
| Is Popular       | Boolean     | No       | Featured on homepage           |
| Popularity Score | Number      | No       | Sort order for popular         |

### I18n Management

- Separate page for each country: `/countries/[code]/i18n`
- Table with 8 language rows
- Fields per locale: Name, Official Name, About (2-line description)
- Inline editing with save per row

---

## 🛂 Visa Types Management

### Features

- **List View**: Filter by destination, category, active status
- **Create/Edit**: Comprehensive form with all visa fields
- **Multilingual**: Translations for name, description, requirements
- **Requirements**: JSON array editor for document requirements

### Fields

| Field           | Type       | Required | Description                             |
| --------------- | ---------- | -------- | --------------------------------------- |
| ID              | Text       | Yes      | Unique slug (e.g., 'ae-tourist')        |
| Destination     | Select     | Yes      | Country code reference                  |
| Name            | Text       | Yes      | Visa type name                          |
| Slug            | Text       | Yes      | URL-friendly identifier                 |
| Description     | Textarea   | No       | Detailed description                    |
| Processing Time | Number     | Yes      | Business days                           |
| Fee             | Number     | Yes      | Amount in base currency unit            |
| Currency        | Select     | Yes      | USD, EUR, AED, etc.                     |
| Validity        | Number     | Yes      | Visa validity in days                   |
| Stay Duration   | Number     | Yes      | Max stay in days                        |
| Entry Type      | Select     | Yes      | Single / Multiple / Transit             |
| Category        | Select     | Yes      | Tourism, Business, Transit, Study, Work |
| Requirements    | JSON Array | Yes      | Document list                           |
| Is Active       | Boolean    | Yes      | Available for applications              |
| Is Popular      | Boolean    | No       | Featured display                        |
| Display Order   | Number     | No       | Sort order                              |

### I18n Fields (per locale)

- Name (localized)
- Description (localized)
- Requirements (localized array)

---

## 🔗 Visa Eligibility Management

### Features

- **Matrix View**: Visual grid of Passport × Destination × Visa Type
- **Bulk Operations**: Create multiple eligibility rules at once
- **Filtering**: By passport, destination, visa type, status
- **Validation**: Prevents duplicate passport-destination-visa combinations

### Fields

| Field              | Type     | Required    | Description                                            |
| ------------------ | -------- | ----------- | ------------------------------------------------------ |
| Passport Country   | Select   | Yes         | Passport issuing country                               |
| Destination        | Select   | Yes         | Destination country                                    |
| Visa Type          | Select   | Yes         | Specific visa type                                     |
| Eligibility Status | Select   | Yes         | visa_free, visa_on_arrival, visa_required, not_allowed |
| Max Stay Days      | Number   | Conditional | For visa_free/on_arrival                               |
| Notes              | Textarea | No          | Special conditions                                     |
| Is Active          | Boolean  | Yes         | Rule active                                            |

### Bulk Create

- Select multiple passport countries
- Select destination
- Select visa type
- Set status for all combinations
- Creates N×M records in one operation

---

## 📝 Blog Posts Management

### Features

- **MDX Editor**: TipTap/ProseMirror-based editor with live preview
- **Frontmatter UI**: Structured form for all metadata
- **Image Upload**: Drag-drop to R2 via presigned URLs
- **Publishing Workflow**: Draft → Review → Published
- **SEO Fields**: Custom title, description, canonical URL
- **Relations**: Link to destinations, passports, visa types, tags

### Frontmatter Fields

```yaml
# Required
title: "string"
description: "string" # Meta description
locale: "en|ar|es|pt|ru|de|fr|it"
destination: "AE" # Optional destination code
passport: "US" # Optional passport code

# Optional
relatedVisas: ["ae-tourist"] # Visa type IDs
tags: ["visa-guide", "tips"] # Category tags
image: "https://..." # Featured image URL
imageAlt: "string" # Accessibility alt text
publishedAt: "2024-12-01" # Publication date
isPublished: false # Publication status
isFeatured: false # Featured on homepage
readingTime: 5 # Auto-calculated
authorName: "string"
authorAvatar: "https://..."
seoTitle: "string" # Override SEO title
seoDescription: "string" # Override SEO description
canonicalUrl: "https://..." # For cross-posting
```

### MDX Content Features

- **Components**: Can embed `<VisaTypeCard />`, `<DestinationCard />`, etc.
- **Syntax Highlighting**: Code blocks with Shiki
- **Images**: Next.js Image optimization via R2
- **Frontmatter Validation**: Zod schema validation on save

---

## 🎨 UI Components (Admin-Specific)

### Data Table

- **Location**: `apps/admin/src/components/ui/data-table.tsx`
- **Features**: Sorting, filtering, pagination, row selection, bulk actions
- **Server-side**: Uses TanStack Table with server-side pagination

### Form Components

- **Select with Search**: For country/visa type selection (200+ options)
- **JSON Editor**: Monaco-based for requirements, tags arrays
- **Image Picker**: R2 upload with preview
- **MDX Editor**: TipTap with custom extensions

### Layout

- **Sidebar**: Navigation with active state
- **Header**: User menu, Clerk avatar, logout
- **Breadcrumbs**: Context-aware navigation

---

## 🔧 API Routes (Admin)

### Webhooks

```
POST /api/webhook/clerk          # Clerk user sync
POST /api/revalidate             # ISR cache invalidation
```

### Revalidation Endpoint

```typescript
// apps/admin/src/app/api/revalidate/route.ts
export async function POST(request: Request) {
  const { tags, paths } = await request.json();

  // Revalidate Next.js cache tags
  if (tags) {
    for (const tag of tags) {
      revalidateTag(tag);
    }
  }

  // Revalidate specific paths
  if (paths) {
    for (const path of paths) {
      revalidatePath(path);
    }
  }

  return Response.json({ success: true });
}
```

### Called From

- Country create/update/delete → `revalidateTag('destinations')`
- Visa type changes → `revalidateTag('destinations')` + `revalidatePath('/d/[code]')`
- Eligibility changes → `revalidateTag('eligibility')`
- Blog publish → `revalidateTag('blog')` + `revalidatePath('/blog/[slug]')`

---

## 🚀 Deployment

### Build & Deploy

```bash
# Build
pnpm --filter @repo/admin build

# Deploy to staging
wrangler deploy --env staging --config apps/admin/wrangler.jsonc

# Deploy to production
wrangler deploy --env production --config apps/admin/wrangler.jsonc
```

### Wrangler Config Differences (vs Website)

- No R2 bucket binding needed (assets served from website)
- No KV namespace (unless needed for admin caching)
- Same D1 database binding

### Environment Variables (Production)

```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_...
CLERK_SECRET_KEY=sk_live_...
CLERK_WEBHOOK_SECRET=whsec_...
NEXT_PUBLIC_APP_URL=https://admin.gettravelvisa.com
SENTRY_DSN=https://xxx@sentry.io/xxx
```

---

## 🔒 Security

### Access Control

- **Clerk Authentication**: All routes protected
- **Session Check**: `requireAdminAuth()` (`packages/auth/src/server.ts`) only verifies that a
  Clerk session exists (`userId`); it does not read a role or `publicMetadata`. The real boundary
  is Clerk's sign-up setting plus invited accounts. The MCP endpoint is the exception: it takes a
  Clerk OAuth access token with this server as its audience, verified by `clerkInstrumentHandler`
  from `@clerk/mcp-tools`. There is no static or machine token
- **IP Allowlist**: Optional Cloudflare Access policy

### Data Validation

- **Zod Schemas**: All forms validated client + server
- **Sanitization**: DOMPurify for MDX content
- **Rate Limiting**: Cloudflare Workers rate limiting on API routes

### Audit Logging

- **Sentry**: All admin actions logged with user context
- **Custom Events**: `admin.action` with resource, action, user

---

## 🧪 Testing

### Test Structure

```
apps/admin/src/
├── app/
│   ├── countries/__tests__/
│   ├── visa-types/__tests__/
│   ├── eligibility/__tests__/
│   └── blog-posts/__tests__/
├── components/__tests__/
└── lib/__tests__/
```

### Key Test Scenarios

1. **Authentication**: Redirect to sign-in, session required
2. **CRUD Operations**: Create, read, update, delete for each entity
3. **Multilingual**: I18n save/load for all 8 languages
4. **Validation**: Form validation, error states
5. **Revalidation**: Cache invalidation triggers
6. **MDX Rendering**: Blog post preview accuracy

---

## 📊 Monitoring

### Sentry Dashboard

- **Errors**: Admin-specific error tracking
- **Performance**: Page load times, API latency
- **Releases**: Track admin deployments separately

### Cloudflare Analytics

- **Request Volume**: Admin panel usage
- **Error Rates**: Worker errors
- **Cache Performance**: KV/R2 if used

---

## 🔄 Common Operations

### Adding a New Country

1. Navigate to `/countries/new`
2. Fill required fields (Code, Continent, Hero/Flag images)
3. Save → redirects to country detail
4. Click "Manage Translations" tab
5. Add names for all 8 languages
6. Mark as "Popular" if should appear on homepage
7. Verify on staging: `/en/d/[code]`

### Adding a Visa Type

1. Navigate to `/visa-types/new`
2. Select destination country
3. Fill all visa details (fees, processing, requirements)
4. Save → adds to destination's visa options
5. Add translations if needed
6. Create eligibility rules for major passport countries

### Publishing a Blog Post

1. Navigate to `/blog-posts/new`
2. Write content in MDX editor
3. Fill frontmatter (title, description, destination, tags)
4. Upload featured image
5. Save as draft → preview
6. Set `isPublished: true`, `publishedAt: now`
7. Save → triggers revalidation
8. Verify on staging: `/en/blog/[slug]`

### Bulk Eligibility Updates

1. Navigate to `/eligibility/new`
2. Select "Bulk Create" mode
3. Choose destination (e.g., 'AE')
4. Choose visa type (e.g., 'ae-tourist')
5. Select multiple passport countries
6. Set status (e.g., 'visa_required' for all)
7. Submit → creates N records
8. Verify on destination page with passport selector

---

## 🔗 Related Documentation

- [Architecture Overview](./architecture-overview.md) - Admin in system context
- [Deployment Guide](./deployment-guide.md) - Admin deployment specifics
- [Database Schema](./database-schema.md) - Admin-managed tables
- [Service Layer API](./service-layer-api.md) - Services used by admin
- [Implemented Features](./implemented-features.md) - Admin features summary
