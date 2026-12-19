# Service Layer API Documentation

**Last Updated**: December 2024  
**Version**: 1.0  
**Status**: Production Ready

This document provides comprehensive API documentation for all service layer functions in the GetTravelVisa.com platform.

---

## 📦 Package Structure

```
@repo/database (packages/database)
├── src/
│   ├── schema/          # Drizzle schema definitions
│   ├── connection.ts    # D1 database connection
│   └── index.ts         # Exports: db, schema, helpers

apps/website/src/lib/services/
├── country-service.ts   # Country/destination operations
├── visa-service.ts      # Visa eligibility & details
├── blog-service.ts      # Blog content management
└── index.ts             # Unified exports
```

---

## 🌍 Country Service (`country-service.ts`)

### `getDestinationsListWithMetadata()`

**Purpose**: Retrieve paginated list of destinations with visa statistics for catalog pages.

```typescript
async function getDestinationsListWithMetadata(
  locale: string,
  limit: number = 50,
  sortBy: "popular" | "alphabetical" | "visa-count" = "popular"
): Promise<DestinationMetadata[]>;
```

**Parameters**:

- `locale` - ISO language code (en, ar, es, pt, ru, de, fr, it)
- `limit` - Maximum results (1-100, default 50)
- `sortBy` - Sort criteria (default: 'popular')

**Returns**: `DestinationMetadata[]`

```typescript
interface DestinationMetadata {
  code: string; // ISO country code
  name: string; // Localized name
  nameLong?: string; // Official name
  about?: string; // 2-line description
  continent: string; // Continent
  region?: string; // Region
  heroImage?: string; // Hero image URL
  flagImage?: string; // Flag image URL
  visaCount: number; // Number of visa types
  avgProcessingTime: number; // Average processing days
  minFee: number; // Minimum visa fee
  visaFreeOptions: number; // Count of visa-free passport countries
  isPopular: boolean; // Featured destination
}
```

**Example**:

```typescript
const destinations = await getDestinationsListWithMetadata("en", 20, "popular");
// Returns top 20 popular destinations with visa stats
```

**Performance**: <100ms, cached for 1 hour via `unstable_cache`

---

### `getDestinationDetails()`

**Purpose**: Comprehensive destination data including all visa types with multilingual content.

```typescript
async function getDestinationDetails(
  destinationCode: string,
  locale: string
): Promise<DestinationDetails | null>;
```

**Parameters**:

- `destinationCode` - ISO country code (e.g., 'AE', 'US', 'JP')
- `locale` - Language code for localized content

**Returns**: `DestinationDetails | null`

```typescript
interface DestinationDetails {
  code: string;
  name: string;
  nameLong?: string;
  about?: string;
  continent: string;
  region?: string;
  heroImage?: string;
  flagImage?: string;
  isActive: boolean;
  isPopular: boolean;
  visaTypes: VisaTypeWithI18n[];
}

interface VisaTypeWithI18n {
  id: string;
  name: string;
  description: string;
  processingTime: number;
  fee: number;
  currency: string;
  validity: number;
  stayDuration: number;
  entryType: "single" | "multiple" | "transit";
  category: string;
  requirements: string[];
  isActive: boolean;
  isPopular: boolean;
}
```

**Example**:

```typescript
const uae = await getDestinationDetails("AE", "en");
// Returns UAE with all 5 visa types (Tourist, Business, Transit, etc.)
```

**Fallback**: Returns English content if locale translation missing

---

### `getDestinationWithVisaTypes()`

**Purpose**: Optimized version for destination catalog pages - lighter than `getDestinationDetails()`.

```typescript
async function getDestinationWithVisaTypes(
  destinationCode: string,
  locale: string
): Promise<DestinationWithVisaTypes | null>;
```

**Returns**: Same structure as `getDestinationDetails` but without passport-specific eligibility data.

**Use Case**: Destination pages (`/d/{country}`) where passport filtering happens client-side.

---

### `getCountryByCode()`

**Purpose**: Simple country lookup by ISO code.

```typescript
async function getCountryByCode(
  code: string,
  locale: string = "en"
): Promise<CountryWithI18n | null>;
```

**Returns**: Basic country info with localized name/description.

---

### `getCountriesByCodes()`

**Purpose**: Batch lookup for multiple countries (efficient for search results).

```typescript
async function getCountriesByCodes(
  codes: string[],
  locale: string = "en"
): Promise<Map<string, CountryWithI18n>>;
```

**Returns**: Map keyed by country code for O(1) lookups.

---

### `validateCountryCode()`

**Purpose**: Input validation for country codes.

```typescript
function validateCountryCode(code: string): boolean;
```

**Validation**: ISO 3166-1 alpha-2 format (`/^[A-Z]{2}$/`)

**Returns**: `true` if valid 2-letter uppercase code.

---

## 🛂 Visa Service (`visa-service.ts`)

### `checkVisaEligibility()`

**Purpose**: Core eligibility checking - determines visa status for passport-destination combination.

```typescript
async function checkVisaEligibility(
  passportCountryCode: string,
  destinationCode: string,
  locale: string = "en"
): Promise<VisaEligibilityResult>;
```

**Parameters**:

- `passportCountryCode` - User's passport country (ISO code)
- `destinationCode` - Target destination (ISO code)
- `locale` - Language for localized content

**Returns**: `VisaEligibilityResult`

```typescript
interface VisaEligibilityResult {
  passportCountry: string;
  destination: string;
  eligibility: VisaEligibilityEntry[];
  summary: EligibilitySummary;
}

interface VisaEligibilityEntry {
  visaTypeId: string;
  visaName: string;
  visaDescription: string;
  eligibilityStatus:
    "visa_free" | "visa_on_arrival" | "visa_required" | "not_allowed";
  maxStayDays: number | null;
  processingTime: number;
  fee: number;
  currency: string;
  validity: number;
  stayDuration: number;
  entryType: "single" | "multiple" | "transit";
  requirements: string[];
  notes?: string;
}

interface EligibilitySummary {
  hasVisaFree: boolean;
  hasVisaOnArrival: boolean;
  hasVisaRequired: boolean;
  hasNotAllowed: boolean;
  recommendedVisa?: VisaEligibilityEntry; // Best option
}
```

**Example**:

```typescript
const result = await checkVisaEligibility("US", "AE", "en");
// Returns: US passport holders get visa-on-arrival for UAE (30 days)
// Plus tourist visa option (90 days, $100 fee)
```

**Status Values**:

| Status            | Description        | UI Treatment               |
| ----------------- | ------------------ | -------------------------- |
| `visa_free`       | No visa needed     | Green badge, "Visa-free"   |
| `visa_on_arrival` | Visa at airport    | Yellow badge, "On Arrival" |
| `visa_required`   | Pre-apply required | Blue badge, "Apply Now"    |
| `not_allowed`     | Entry restricted   | Red badge, "Not Permitted" |

---

### `getEligibleVisaTypes()`

**Purpose**: Filter visa types to only those available for a specific passport.

```typescript
async function getEligibleVisaTypes(
  passportCountryCode: string,
  destinationCode: string,
  locale: string = "en"
): Promise<VisaTypeWithEligibility[]>;
```

**Returns**: Array of visa types with eligibility status attached.

```typescript
interface VisaTypeWithEligibility extends VisaTypeWithI18n {
  eligibilityStatus:
    "visa_free" | "visa_on_arrival" | "visa_required" | "not_allowed";
  maxStayDays: number | null;
  notes?: string;
}
```

**Use Case**: Client-side `PassportSync` component for dynamic filtering.

---

### `getVisaRequirements()`

**Purpose**: Complete visa requirements for a specific visa type.

```typescript
async function getVisaRequirements(
  visaTypeId: string,
  locale: string = "en"
): Promise<VisaRequirements | null>;
```

**Returns**: `VisaRequirements`

```typescript
interface VisaRequirements {
  visaType: VisaTypeWithI18n;
  destination: DestinationDetails;
  applicationSteps: ApplicationStep[];
  documents: RequiredDocument[];
  fees: FeeBreakdown;
  processingTime: ProcessingTimeInfo;
  importantNotes: string[];
  partnerInfo?: AffiliatePartnerInfo;
}
```

**Use Case**: Visa detail pages (`/d/{country}/v/{visa}`).

---

### `getVisaTypeDetails()`

**Purpose**: Single visa type lookup by ID.

```typescript
async function getVisaTypeDetails(
  visaTypeId: string,
  locale: string = "en"
): Promise<VisaTypeWithI18n | null>;
```

---

## 📝 Blog Service (`blog-service.ts`)

### `getBlogPosts()`

**Purpose**: Paginated blog post listing with filters.

```typescript
async function getBlogPosts(
  params: GetBlogPostsParams
): Promise<BlogPostsResult>;
```

**Parameters**:

```typescript
interface GetBlogPostsParams {
  locale: string;
  page?: number; // Default: 1
  limit?: number; // Default: 10, max: 50
  destination?: string; // Filter by destination code
  passport?: string; // Filter by passport code
  tag?: string; // Filter by tag
  search?: string; // Full-text search
  featured?: boolean; // Only featured posts
}
```

**Returns**: `BlogPostsResult`

```typescript
interface BlogPostsResult {
  posts: BlogPost[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface BlogPost {
  slug: string;
  title: string;
  description: string;
  content: string; // MDX content
  destination?: string;
  passport?: string;
  relatedVisas: string[];
  tags: string[];
  image: string;
  publishedAt: Date;
  locale: string;
  isPublished: boolean;
  readingTime: number; // Minutes
}
```

---

### `getBlogPost()`

**Purpose**: Single blog post by slug and locale.

```typescript
async function getBlogPost(
  slug: string,
  locale: string
): Promise<BlogPost | null>;
```

---

### `getBlogPostsByDestination()`

**Purpose**: Blog posts for a specific destination (used on destination pages).

```typescript
async function getBlogPostsByDestination(
  destinationCode: string,
  locale: string,
  limit: number = 5
): Promise<BlogPost[]>;
```

**Returns**: Latest published posts for destination, sorted by date.

---

### `getLocalesWithDestinationBlogPosts()`

**Purpose**: Determine which locales have blog content for a destination (for hreflang).

```typescript
async function getLocalesWithDestinationBlogPosts(
  destinationCode: string
): Promise<string[]>;
```

**Returns**: Array of locale codes (e.g., `['en', 'ar', 'es']`).

---

## 🔧 Error Handling Patterns

### Service Error Class

```typescript
class ServiceError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 500,
    public details?: unknown
  ) {
    super(message);
    this.name = "ServiceError";
  }
}
```

### Common Error Codes

| Code                   | HTTP Status | Description               |
| ---------------------- | ----------- | ------------------------- |
| `VALIDATION_ERROR`     | 400         | Invalid input parameters  |
| `NOT_FOUND`            | 404         | Resource not found        |
| `DATABASE_UNAVAILABLE` | 503         | D1 connection failed      |
| `QUERY_TIMEOUT`        | 504         | Query exceeded time limit |
| `UNAUTHORIZED`         | 401         | Admin auth required       |

### Graceful Degradation

```typescript
// All services implement this pattern:
try {
  return await db.query(...);
} catch (error) {
  if (!isDatabaseConfigured()) {
    // Build time / no D1 binding - return empty/fallback
    return fallbackData;
  }
  // Log to Sentry, rethrow
  captureException(error);
  throw new ServiceError('Service unavailable', 'DATABASE_UNAVAILABLE', 503);
}
```

---

## ⚡ Performance & Caching

### Caching Strategy

| Function                          | Cache TTL | Cache Key Pattern                          |
| --------------------------------- | --------- | ------------------------------------------ |
| `getDestinationsListWithMetadata` | 1 hour    | `destinations:{locale}:{limit}:{sortBy}`   |
| `getDestinationDetails`           | 24 hours  | `destination:{code}:{locale}`              |
| `getBlogPosts`                    | 30 min    | `blog:{locale}:{params}`                   |
| `getBlogPostsByDestination`       | 1 hour    | `blog:destination:{code}:{locale}:{limit}` |
| `checkVisaEligibility`            | 1 hour    | `eligibility:{passport}:{dest}:{locale}`   |

### Cache Invalidation

- **On-demand**: Webhook endpoint `/api/revalidate` called from admin panel
- **Time-based**: Automatic expiry per TTL above
- **Tags**: Next.js cache tags for granular invalidation

---

## 📝 Usage Examples

### Homepage - Popular Destinations

```typescript
import { getDestinationsListWithMetadata } from "@/lib/services/country-service";

const popularDestinations = await getDestinationsListWithMetadata(
  "en",
  8,
  "popular"
);
```

### Destination Page - Full Details

```typescript
import { getDestinationDetails } from "@/lib/services/country-service";
import { getBlogPostsByDestination } from "@/lib/services/blog-service";

const [destination, relatedPosts] = await Promise.all([
  getDestinationDetails("AE", "en"),
  getBlogPostsByDestination("AE", "en", 3),
]);
```

### Visa Eligibility Check (Client-Side)

```typescript
// In PassportSync component
const checkEligibility = async (passport: string, destination: string) => {
  const result = await fetch(
    `/api/eligibility?passport=${passport}&destination=${destination}`
  );
  const data = await result.json();
  setEligibility(data);
};
```

### Blog Listing with Filters

```typescript
import { getBlogPosts } from "@/lib/services/blog-service";

const result = await getBlogPosts({
  locale: "en",
  page: 1,
  limit: 12,
  destination: "AE",
  tag: "visa-guide",
});
```

---

## 🔗 Related Documentation

- [Architecture Overview](./architecture-overview.md) - System architecture
- [Database Schema](./database-schema.md) - Drizzle schema details
- [Implemented Features](./implemented-features.md) - Feature inventory
- [Testing Strategy](./testing-strategy.md) - Service testing patterns
