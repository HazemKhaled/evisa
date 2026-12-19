# GetTravelVisa.com UI/UX Specification

## Document Information

- **Version**: v2.0
- **Date**: December 2024
- **Author**: UX Expert Team
- **Status**: **Production Implemented** - Specification reflects deployed features

---

## Introduction

This document defines the user experience goals, information architecture, user flows, and visual design specifications for GetTravelVisa.com's user interface. It serves as the foundation for visual design and frontend development, ensuring a cohesive and user-centered experience.

**Note**: This specification has been updated to reflect the **currently deployed production implementation**. The features described herein are **live and functional**.

### Overall UX Goals & Principles

#### Target User Personas

- **International Travelers:** Individuals researching visa requirements before booking travel, often stressed about visa processes and needing clear, trustworthy information
- **Business Travelers:** Professionals requiring quick, accurate visa information for frequent travel
- **Travel Agents:** Consultants helping clients navigate visa requirements and application processes
- **Content Managers:** Admin users managing countries, visa types, eligibility rules, and blog content

#### Usability Goals

- **Ease of learning:** New users can check visa eligibility within 30 seconds
- **Efficiency of use:** Users can discover 3+ suitable destinations within 2 minutes
- **Error prevention:** Clear visual indicators for visa availability and requirements
- **Trust building:** Professional design that conveys reliability and expertise
- **Multilingual parity:** Identical functionality across all 8 supported languages
- **RTL equivalence:** Arabic users experience identical usability as LTR users

#### Design Principles

1. **Clarity over cleverness** - Prioritize clear communication over aesthetic innovation
2. **Progressive disclosure** - Show only what's needed, when it's needed
3. **Consistent patterns** - Use familiar UI patterns throughout the application
4. **Immediate feedback** - Every action should have a clear, immediate response
5. **Accessible by default** - Design for all users from the start (WCAG 2.1 AA)
6. **Performance first** - Sub-3s loads, optimized Core Web Vitals

### Change Log

| Date      | Version | Description                                               | Author         |
| --------- | ------- | --------------------------------------------------------- | -------------- |
| Sept 2024 | v1.0    | Initial frontend specification for unimplemented features | UX Expert Team |
| Dec 2024  | v2.0    | Updated to reflect production implementation              | UX Expert Team |

---

## Information Architecture (IA)

### Site Map / Screen Inventory

```mermaid
graph TD
    A[Homepage /] --> B[All Destinations /d/]
    A --> C[Travel Blog /blog]
    A --> D[Contact /contact]
    A --> E[About /about]
    A --> F[Terms /terms]
    A --> G[Privacy /privacy]

    B --> H[Destination Page /d/{country}]
    H --> I[Visa Detail /d/{country}/v/{visa}]
    H --> J[Passport Eligibility /d/{country}/p/{passport}]
    H --> K[Destination Blog /d/{country}/blog]

    C --> L[Blog Post /blog/{slug}]
    C --> M[Tag Filter /blog/t/{tag}]
    C --> N[Blog Sitemap /blog/sitemap.xml]

    H --> O[Destination Sitemap /d/{country}/sitemap.xml]
    A --> P[Sitemap Index /sitemap-index.xml]

    subgraph "Admin Panel (separate app)"
        AA[Admin Dashboard] --> AB[Countries Management]
        AA --> AC[Visa Types Management]
        AA --> AD[Eligibility Management]
        AA --> AE[Blog Posts Management]
    end
```

### Navigation Structure

**Primary Navigation (Public Website):**

- **Home** (`/`) - Hero, search, top destinations, latest blog posts
- **Destinations** (`/d/`) - All destinations listing with search/filter
- **Travel Blog** (`/blog`) - Blog listing with tags, featured posts
- **Contact** (`/contact`) - Contact form with reason categories

**Secondary Navigation:**

- **Language Switcher** - 8 languages (EN, AR, ES, PT, RU, DE, FR, IT)
- **Passport Selector** - On destination pages, syncs with URL
- **Breadcrumbs** - Home > Destinations > {Country} > {Visa Type}

**Admin Navigation (Protected):**

- **Countries** - CRUD with i18n management
- **Visa Types** - Per-destination CRUD with i18n
- **Eligibility** - Matrix view with bulk operations
- **Blog Posts** - MDX editor with frontmatter UI

---

## User Flows

### Flow 1: Visa Eligibility Check Flow (Homepage → Destination)

**User Goal:** Check visa requirements for a specific destination with my passport

**Entry Points:**

- Homepage search form
- Direct destination page access (SEO, links)
- "All Destinations" browsing

**Success Criteria:** User understands their visa options within 30 seconds

```mermaid
graph TD
    A[User enters homepage] --> B[Selects passport country]
    B --> C[Selects destination country]
    C --> D[Clicks 'Check Eligibility']
    D --> E[Destination page loads with ISR]
    E --> F[PassportSync client component hydrates]
    F --> G[URL updates with passport param]
    G --> H{Visa options filtered by passport}
    H -->|Available| I[Shows visa cards with status badges]
    H -->|Visa-free| J[Shows visa-free notice with max stay]
    H -->|Not allowed| K[Shows restriction notice]
    I --> L[User clicks specific visa]
    L --> M[Visa detail page with requirements]
    M --> N[Apply Now button if partner available]
```

**Edge Cases & Error Handling:**

- No visa required (passport allows visa-free travel) → Green "Visa-free" badge, max stay shown
- Multiple visa types available → All shown with status badges
- Affiliate partner unavailable → "Apply Now" hidden, "Check Embassy" link shown
- Country data incomplete → Graceful fallback with available info
- Network error → Skeleton loaders, retry button, error boundary

---

### Flow 2: Destination Discovery Flow

**User Goal:** Explore visa-friendly destinations for my passport

**Entry Points:**

- Navigation "Destinations" link
- Homepage destination cards
- Direct `/d/` URL

**Success Criteria:** User discovers 3+ suitable destinations within 2 minutes

```mermaid
graph TD
    A[User clicks 'Destinations'] --> B[All destinations page loads]
    B --> C[User sets passport filter in header]
    C --> D[Grid updates with visa status badges]
    D --> E{User finds interesting destination?}
    E -->|Yes| F[Clicks destination card]
    E -->|No| G[Adjusts filters: continent, search]
    G --> D
    F --> H[Destination page with full visa info]
    H --> I[Explores visa options]
    I --> J[Reads related blog content]
```

**Edge Cases & Error Handling:**

- No destinations found for passport filter → Empty state with suggestion to clear filter
- Network errors during filtering → Cached results shown, retry indicator
- Incomplete visa data for some destinations → Shows available info, notes data gaps

---

### Flow 3: Blog Content Discovery

**User Goal:** Read travel guides and visa-related articles

**Entry Points:**

- Navigation "Travel Blog" link
- Homepage "Latest Posts" section
- Destination page "Related Articles" section
- Search engines (SEO)

**Success Criteria:** User finds relevant content, spends 3+ minutes reading

```mermaid
graph TD
    A[User clicks 'Travel Blog'] --> B[Blog listing loads with featured posts]
    B --> C{User filters content?}
    C -->|By Destination| D[Clicks destination filter]
    C -->|By Tag| E[Clicks tag]
    C -->|Search| F[Types in search]
    C -->|Browse| G[Scrolls paginated list]
    D --> H[Destination-filtered posts]
    E --> H
    F --> H
    G --> H
    H --> I[Clicks blog post card]
    I --> J[Blog post page with MDX content]
    J --> K[Reads content, sees related visas]
    K --> L[Clicks related visa/destination]
```

---

### Flow 4: Admin Content Management

**User Goal:** Manage countries, visa types, eligibility, blog posts

**Entry Points:**

- Admin login → Dashboard

```mermaid
graph TD
    A[Admin logs in via Clerk] --> B[Dashboard redirects to Countries]
    B --> C{Selects entity to manage}
    C -->|Countries| D[List: search, filter, paginate]
    C -->|Visa Types| E[List: filter by destination]
    C -->|Eligibility| F[Matrix: passport × destination × visa]
    C -->|Blog Posts| G[List: filter by status, locale]
    D --> H[Create/Edit country form]
    H --> I[Manage translations tab - 8 languages]
    E --> J[Create/Edit visa type form]
    J --> K[Requirements JSON editor]
    F --> L[Bulk create eligibility rules]
    G --> M[MDX editor with frontmatter UI]
    M --> N[Image upload to R2]
    N --> O[Publish → triggers revalidation]
```

---

## Wireframes & Mockups

**Primary Design Files:** Next.js components as living documentation, with Figma references for complex layouts

### Key Screen Layouts (Implemented)

#### Homepage (`/`)

**Purpose:** Entry point with functional visa search and dynamic content

**Key Elements:**

- Hero section with gradient background, headline, sub-headline
- **Functional Search Form**: Passport + Destination selectors (populated from DB), "Check Eligibility" CTA
- **Top Destinations**: 8 popular destinations from DB (`getDestinationsListWithMetadata`)
- **Popular Visa Types**: Curated visa type cards
- **Why Choose Us**: 4 feature highlights (Speed, Trust, Global Reach, Support)
- **Latest Posts**: 3 latest blog posts from DB
- Footer with language switcher, links, contact info

**Responsive:** Mobile-first, 1-col → 2-col → 4-col grids

---

#### All Destinations Page (`/d/`)

**Purpose:** Discover and filter 200+ destinations by visa requirements

**Key Elements:**

- Sticky header with passport selector (syncs to URL)
- Search bar with autocomplete country names
- Continent filter pills
- Grid of `DestinationCard` components (20+ per page, paginated)
- Each card shows: flag, name, visa count, avg processing, min fee, visa status badge for selected passport
- Sort dropdown: Popular, Alphabetical, Visa Count

**Interactions:** Real-time filtering, smooth transitions, loading skeletons

---

#### Destination Page (`/d/{country}`)

**Purpose:** Comprehensive visa information hub for a specific destination

**Key Elements:**

- **DestinationHero**: Hero image, country name, continent, key stats (visa count, avg processing, min fee), passport selector
- **PassportSync**: Client component, updates URL with `?passport=XX`, shows visa status badge
- **VisaOptionsGrid**: Grid of `VisaTypeCard` components, filtered by passport eligibility
- **Related Blog Posts**: Up to 3 posts from `getBlogPostsByDestination`
- **FAQ Section**: Generated from visa data, JSON-LD structured data
- **Breadcrumbs**: Home > Destinations > {Country}

**Visa Status Badges:**

- 🟢 **Visa-free** - Green, "Visa-free entry", shows max stay days
- 🟡 **Visa on Arrival** - Amber, "Available on arrival", shows max stay
- 🔵 **Visa Required** - Blue, "Application required", shows "Apply Now" if partner
- 🔴 **Not Allowed** - Red, "Entry not permitted", shows restriction note

---

#### Visa Detail Page (`/d/{country}/v/{visa}`)

**Purpose:** Complete visa application requirements and process information

**Key Elements:**

- Visa type header: name, category, processing time, fee, validity, stay duration, entry type
- **Requirements Checklist**: Interactive checkboxes for each document
- **Application Steps**: Numbered step-by-step process
- **Fees Breakdown**: Government fee + service fee (if partner)
- **Important Notes**: Special conditions, restrictions
- **Partner CTA**: "Apply Now" button with UTM tracking (opens new tab)
- **Related Visas**: Other visa types for same destination
- **JSON-LD**: `Visa` structured data

---

#### Passport Eligibility Page (`/d/{country}/p/{passport}`)

**Purpose:** Personalized visa options for specific passport-destination pair

**Key Elements:**

- Header: "Visa requirements for {Passport} citizens visiting {Destination}"
- Summary badges: Count of visa-free, on-arrival, required, not-allowed
- Filtered visa grid showing only applicable options
- Detailed requirements per visa type
- Direct links to visa detail pages

---

#### Blog Listing (`/blog`)

**Purpose:** Discover travel guides and visa articles

**Key Elements:**

- Featured post hero (latest featured post)
- Tag filter pills (visa-guide, tips, destinations, etc.)
- Paginated grid of `BlogPostCard` components
- Each card: image, title, description, destination badge, visa badges, reading time, publish date
- Sidebar: Popular tags, newsletter signup

---

#### Blog Post (`/blog/{slug}`)

**Purpose:** Full article with rich content and contextual visa info

**Key Elements:**

- Hero image, title, meta (author, date, reading time, tags)
- **MDX Content**: Rendered with syntax highlighting, custom components
- **Related Visa Box**: Contextual visa info for mentioned destination
- **Related Destinations**: Links to destination pages
- **Social Sharing**: Twitter, LinkedIn, Facebook, Copy link
- **JSON-LD**: `BlogPosting` structured data

---

## Component Library / Design System

### Design System Approach

Built incrementally upon Tailwind CSS foundation with custom components, extending established patterns from shadcn/ui.

### Core Components (Implemented)

#### VisaEligibilityBadge

**Purpose:** Visual indicator of visa requirement status
**Variants:** visa-free (green), visa-on-arrival (amber), visa-required (blue), not-allowed (red), unknown (gray)
**States:** Default, hover, loading
**Usage:** Destination cards, visa grids, passport pages

#### CountrySelector

**Purpose:** Passport country selection with search and autocomplete
**Variants:** compact (header), prominent (homepage), inline (forms)
**States:** Closed, open, searching, selected, error
**Features:** Flags, keyboard navigation, RTL support

#### VisaTypeCard

**Purpose:** Display individual visa type with eligibility status
**Variants:** default (grid), detailed (visa page), compact (related)
**States:** Available, unavailable, loading, partner-available
**Features:** Requirements preview, status badge, CTA button

#### DestinationCard

**Purpose:** Country card with visa summary and navigation
**Props:** country data, visa stats, passport filter, locale
**Features:** Hero image, flag, stats, popular badge, CTA link

#### BlogPostCard

**Purpose:** Blog post preview with destination/visa context
**Features:** Image, title, description, destination badge, visa tags, reading time

#### PassportSync

**Purpose:** Client-side passport selection with URL synchronization
**Features:** Select dropdown, URL param sync, localStorage persistence, server hydration

#### PageBreadcrumb

**Purpose:** Hierarchical navigation with structured data
**Features:** Auto-generated from route, JSON-LD BreadcrumbList

#### MultipleJsonLd

**Purpose:** Render multiple JSON-LD blocks in `<head>`
**Features:** Deduplication, proper script tags

### Layout Components

#### Header

- Sticky, logo (links to `/`), primary nav (Home, Destinations, Blog, Contact)
- Language switcher (desktop: dropdown, mobile: sheet)
- Passport selector (on destination pages)

#### Footer

- 4 columns: Company, Services, Contact, Social
- Language switcher, copyright
- Responsive: stacked on mobile

#### LanguageSwitcher

- 8 languages with native names
- Flags optional
- Proper hreflang navigation

---

## Branding & Style Guide

### Visual Identity

**Brand Guidelines:** Blue-to-indigo gradient theme with Cairo font family for international appeal

### Color Palette

| Color Type   | Hex Code                | Usage                               |
| ------------ | ----------------------- | ----------------------------------- |
| Primary      | `#2563eb` (blue-600)    | CTAs, links, brand elements         |
| Primary Dark | `#1d4ed8` (blue-700)    | Hover states                        |
| Secondary    | `#6366f1` (indigo-500)  | Secondary actions, accents          |
| Accent       | `#3b82f6` (blue-500)    | Highlights, interactive elements    |
| Success      | `#059669` (emerald-600) | Visa-free status, positive feedback |
| Warning      | `#d97706` (amber-600)   | Visa on arrival, important notices  |
| Info         | `#2563eb` (blue-600)    | Visa required, information          |
| Error        | `#dc2626` (red-600)     | Not allowed, errors                 |
| Neutral      | `#374151` (gray-700)    | Primary text, headers               |
| Muted        | `#6b7280` (gray-500)    | Secondary text                      |
| Background   | `#ffffff` / `#f9fafb`   | Page backgrounds                    |
| Surface      | `#ffffff`               | Card backgrounds                    |

### Typography

**Font Families:**

- **Primary:** Cairo (via `next/font/google`) - supports Arabic, Latin, Cyrillic
- **Monospace:** JetBrains Mono (code blocks)

**Type Scale:**

| Element | Size            | Weight | Line Height |
| ------- | --------------- | ------ | ----------- |
| H1      | 3.75rem (60px)  | 700    | 1.1         |
| H2      | 2.25rem (36px)  | 600    | 1.2         |
| H3      | 1.5rem (24px)   | 600    | 1.3         |
| H4      | 1.25rem (20px)  | 600    | 1.4         |
| Body    | 1rem (16px)     | 400    | 1.6         |
| Small   | 0.875rem (14px) | 400    | 1.5         |
| Caption | 0.75rem (12px)  | 400    | 1.5         |

### Iconography

**Library:** Lucide React (consistent, tree-shakable)
**Usage:** Outline style for interactive, filled for status, 24px default

### Spacing & Layout

**Grid:** Tailwind 12-column, max-width `7xl` (1280px) / `8xl` (1440px) for wide
**Spacing:** Tailwind 4px base scale (4, 8, 12, 16, 20, 24, 32, 40, 48, 64)
**Container Padding:** `px-4 sm:px-6 lg:px-8`

---

## Accessibility Requirements

### Compliance Target

**Standard:** WCAG 2.1 AA (validated via axe-core in CI)

### Key Requirements

**Visual:**

- Color contrast: 4.5:1 normal text, 3:1 large text, 3:1 UI components
- Focus indicators: 2px solid blue (`focus:ring-2 focus:ring-blue-500 focus:ring-offset-2`)
- Text sizing: Support 200% zoom without horizontal scrolling
- No information conveyed by color alone

**Interaction:**

- Keyboard navigation: Full functionality via keyboard, logical tab order
- Screen readers: Semantic HTML, ARIA labels for complex widgets, live regions for dynamic content
- Touch targets: Minimum 44×44px for all interactive elements
- Focus management: Trapped in modals, restored on close

**Content:**

- Alt text: Descriptive for all images (flags: "{Country} flag", heroes: "{Country} landscape")
- Headings: Logical H1-H6 hierarchy, single H1 per page, no skipped levels
- Forms: Explicit labels, error messages associated via `aria-describedby`
- Language: `lang` attribute on `<html>`, `lang` on translated sections

### Testing Strategy

- Automated: axe-core in Jest + Playwright
- Manual: Keyboard navigation, NVDA/JAWS/VoiceOver testing
- CI: Accessibility gate in GitHub Actions

---

## Responsiveness Strategy

### Breakpoints

| Breakpoint | Min Width | Max Width | Target Devices                  |
| ---------- | --------- | --------- | ------------------------------- |
| Mobile     | 320px     | 767px     | Smartphones, on-the-go research |
| Tablet     | 768px     | 1023px    | iPads, travel planning          |
| Desktop    | 1024px    | 1439px    | Laptops, detailed research      |
| Wide       | 1440px    | -         | Large monitors, comparison      |

### Adaptation Patterns

**Layout Changes:**

- Mobile: Single column, stacked sections
- Tablet: 2-column grids, side-by-side forms
- Desktop: 3-4 column grids, multi-panel layouts
- Wide: Expanded content width, additional sidebar info

**Navigation:**

- Mobile: Hamburger menu, bottom sheet for language switcher
- Tablet: Condensed header, dropdown menus
- Desktop: Full horizontal navigation, hover menus

**Content Priority:**

- Mobile: Search form → Top 3 destinations → Blog preview
- Tablet: Balanced hero + search + 4 destinations
- Desktop: Full hero, 8 destinations, full blog section

**Interactions:**

- Mobile: Touch-optimized, swipe gestures for cards
- Tablet: Hybrid touch/mouse
- Desktop: Hover states, keyboard shortcuts

---

## Animation & Micro-interactions

### Motion Principles

- Purposeful motion serving functional purposes
- Performance-first (60fps, `will-change` where needed)
- Respects `prefers-reduced-motion`
- Culturally sensitive (subtle for international users)

### Key Animations

| Animation               | Trigger         | Duration  | Easing            |
| ----------------------- | --------------- | --------- | ----------------- |
| DestinationCard hover   | Mouse enter     | 200ms     | ease-out          |
| Visa badge color change | Passport change | 300ms     | ease-in-out       |
| Search results loading  | Filter change   | 1.5s loop | linear (skeleton) |
| Filter panel expand     | Click           | 250ms     | ease-in-out       |
| Page section fade-in    | Scroll/load     | 400ms     | ease-out          |
| CTA button bounce       | Hover           | 150ms     | ease-out          |
| Language switcher slide | Open            | 200ms     | ease-out          |
| PassportSync select     | Change          | 150ms     | ease-out          |

---

## Performance Considerations

### Performance Goals

- **Page Load:** <3 seconds (3G), <1.5s (4G/WiFi)
- **Interaction Response:** <200ms for filters, search
- **Animation FPS:** Consistent 60fps
- **Core Web Vitals:** LCP <2.5s, FID <100ms, CLS <0.1

### Design Strategies

- **Images:** Next.js Image with Cloudflare optimization, WebP/AVIF, lazy loading, blur placeholders
- **Caching:** ISR with 1-24hr revalidation, Workers Cache API at edge
- **Code Splitting:** Automatic via App Router, `next/dynamic` for heavy components
- **Fonts:** `next/font/google` with self-hosting, `font-display: swap`
- **Critical CSS:** Inlined via Next.js, minimal blocking resources
- **Skeleton Screens:** Match final layout, prevent layout shift

---

## RTL Implementation Details

### Technical Approach

- **HTML dir:** Dynamic on `<html>` via layout.tsx based on locale
- **CSS:** Tailwind `rtl:` / `ltr:` prefixes for all directional properties
- **Flexbox/Grid:** Logical properties (`start`/`end` vs `left`/`right`)
- **Icons:** Directional icons flipped (arrows, chevrons) via `rtl:rotate-180`
- **Text Alignment:** `rtl:text-right ltr:text-left` utilities

### Component-Specific RTL

- **Header:** Logo left→right, nav order reversed, language switcher position swapped
- **Cards:** Image left→right, content flow reversed, CTA position
- **Forms:** Labels right-aligned, inputs text-align: right, select arrows flipped
- **Pagination:** Previous/next swapped, page order RTL
- **Breadcrumbs:** Separator direction, item order reversed

### Testing

- Automated: Playwright tests with `dir="rtl"` assertion
- Visual: Chromatic/Storybook RTL snapshots
- Manual: Arabic content review by native speakers

---

## SEO & Metadata Implementation

### Per-Page Metadata (Dynamic)

- **Title:** `{Destination} Visa Requirements | GetTravelVisa.com` (localized)
- **Description:** Dynamic from DB content, 150-160 chars
- **Canonical:** `https://gettravelvisa.com/{locale}/d/{code}`
- **Hreflang:** All 8 languages + x-default
- **Open Graph:** Title, description, hero image, type=website
- **Twitter Card:** Large image, title, description

### Structured Data (JSON-LD)

- **Destination:** `TouristDestination` with name, description, image, containedInPlace
- **Visa Type:** `Visa` with name, description, price, validity, eligibility
- **Blog Post:** `BlogPosting` with headline, author, datePublished, image
- **FAQ:** `FAQPage` with Question/Answer pairs from visa data
- **Breadcrumb:** `BreadcrumbList` for all deep pages

### Sitemaps

- **Index:** `/sitemap-index.xml` → all destination sitemaps + blog + static
- **Destinations:** `/d/{code}/sitemap.xml` → destination, visas, passports, blog
- **Blog:** `/blog/sitemap.xml` → all published posts with hreflang

---

## Next Steps

### Immediate Actions (Current Sprint)

1. ✅ All MVP features implemented and deployed
2. 🔄 Performance optimization: Sub-50ms Worker execution
3. 🔄 Test coverage improvement: Target 85%+ service layer
4. 🔄 Accessibility audit: WCAG 2.1 AA certification

### Short-term (Q1 2025)

1. Affiliate partner integration UI ("Apply Now" buttons)
2. Country subdomain system (`uae.gettravelvisa.com`)
3. Enhanced search with autocomplete
4. A/B testing framework setup

### Medium-term (Q2 2025)

1. Document Center UI (upload, manage, pre-fill)
2. User accounts dashboard (saved searches, history)
3. Multi-destination trip planner UI
4. Real-time visa alerts notification center

---

## Design Handoff Checklist

- ✅ All user flows documented and implemented
- ✅ Component inventory complete with props API
- ✅ Accessibility requirements defined and tested
- ✅ Responsive strategy implemented across breakpoints
- ✅ Brand guidelines incorporated (colors, typography, icons)
- ✅ Performance goals established and monitored
- ✅ RTL implementation verified for Arabic
- ✅ SEO metadata and structured data implemented
- ✅ Sitemap generation automated
- ✅ Internationalization complete for 8 languages

---

_This specification reflects the **production implementation** of GetTravelVisa.com as of December 2024. All features described are live and functional. For implementation details, refer to `docs/current/implemented-features.md` and the source code in `apps/website/src/`."
