# Testing Strategy

**Last Updated**: December 2024  
**Version**: 1.0  
**Status**: Active

Comprehensive testing approach for GetTravelVisa.com covering unit, integration, E2E, accessibility, and performance testing.

---

## 🎯 Testing Philosophy

### Test Pyramid

```
                    E2E Tests (Playwright) - 10%
                   /                    \
          Integration Tests (Jest) - 20%
         /                              \
Frontend Unit Tests (Jest+RTL) - 70%    Backend Unit Tests (Jest) - Incl.
```

### Principles

1. **Test Behavior, Not Implementation** - Focus on user-visible outcomes
2. **Fast Feedback** - Unit tests < 100ms, Integration < 1s, E2E < 30s
3. **Reliability** - Flaky tests are deleted, not ignored
4. **Coverage Targets** - 80%+ for business logic, 100% for critical paths
5. **CI Integration** - All tests run on every PR

---

## 🧪 Test Organization

### Directory Structure

```
apps/website/src/
├── lib/
│   ├── services/
│   │   └── __tests__/           # Service layer tests
│   │       ├── country-service.test.ts
│   │       ├── visa-service.test.ts
│   │       └── blog-service.test.ts
│   ├── utils/
│   │   └── __tests__/           # Utility function tests
│   │       ├── json-ld.test.ts
│   │       ├── seo-metadata.test.ts
│   │       ├── flags.test.ts
│   │       └── urls.test.ts
│   └── db/
│       └── __tests__/           # Database connection/migration tests
├── components/
│   ├── __tests__/               # Shared component tests
│   │   ├── destination-card.test.tsx
│   │   ├── visa-type-card.test.tsx
│   │   ├── blog-post-card.test.tsx
│   │   ├── search-form.test.tsx
│   │   └── language-switcher.test.tsx
│   ├── destinations/__tests__/  # Destination components
│   ├── blog/__tests__/          # Blog components
│   └── ui/__tests__/            # Base UI components
├── app/
│   └── [locale]/
│       ├── __tests__/           # Page-level tests
│       │   ├── page.test.tsx    # Homepage
│       │   ├── d/
│       │   │   ├── __tests__/
│       │   │   │   └── page.test.tsx
│       │   │   ├── [destination]/
│       │   │   │   ├── __tests__/
│       │   │   │   │   └── page.test.tsx
│       │   │   │   ├── blog/__tests__/
│       │   │   │   ├── v/[visa]/__tests__/
│       │   │   │   └── p/[passport]/__tests__/
│       │   └── blog/
│       │       ├── __tests__/
│       │       └── [slug]/__tests__/
```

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

```
tests/
├── e2e/                         # Playwright E2E tests
│   ├── homepage.spec.ts
│   ├── destination-search.spec.ts
│   ├── visa-eligibility.spec.ts
│   ├── blog-navigation.spec.ts
│   ├── multilingual.spec.ts
│   ├── admin-countries.spec.ts
│   ├── admin-visa-types.spec.ts
│   ├── admin-eligibility.spec.ts
│   ├── admin-blog-posts.spec.ts
│   ├── accessibility.spec.ts
│   └── performance.spec.ts
├── fixtures/                    # Test data
│   ├── countries.json
│   ├── visa-types.json
│   ├── blog-posts.json
│   └── eligibility.json
└── utils/
    ├── test-helpers.ts
    └── database-setup.ts
```

---

## 🔬 Unit Testing (Jest + React Testing Library)

### Configuration

```javascript
// jest.config.ts (website)
export default {
  testEnvironment: "jsdom",
  setupFilesAfterEnv: ["<rootDir>/tests/setup/jest.setup.ts"],
  moduleNameMapping: {
    "^@/(.*)$": "<rootDir>/src/$1",
    "^@repo/(.*)$": "<rootDir>/../packages/$1/src",
  },
  transform: {
    "^.+\\.(ts|tsx)$": ["ts-jest", { tsconfig: "tsconfig.json" }],
  },
  collectCoverageFrom: [
    "src/**/*.{ts,tsx}",
    "!src/**/*.d.ts",
    "!src/**/__tests__/**",
  ],
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 80,
      lines: 80,
      statements: 80,
    },
  },
};
```

### Test Setup

```typescript
// tests/setup/jest.setup.ts
import '@testing-library/jest-dom';
import { TextEncoder, TextDecoder } from 'util';

// Polyfills for Next.js
global.TextEncoder = TextEncoder;
global.TextDecoder = TextDecoder;

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/en/d/ae',
  useSearchParams: () => new URLSearchParams(),
}));

// Mock next/image
jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ src, alt, ...props }: any) => <img src={src} alt={alt} {...props} />,
}));

// Mock i18n
jest.mock('@/app/i18n', () => ({
  getTranslation: jest.fn().mockResolvedValue({
    t: (key: string) => key,
  }),
  languages: ['en', 'ar', 'es', 'pt', 'ru', 'de', 'fr', 'it'],
}));
```

### Service Layer Testing Patterns

#### Database Mocking

```typescript
// tests/setup/db-mock.ts
import { vi } from "vitest"; // or jest

export const createMockDb = () => {
  const mockSelect = vi.fn().mockReturnThis();
  const mockFrom = vi.fn().mockReturnThis();
  const mockWhere = vi.fn().mockReturnThis();
  const mockLeftJoin = vi.fn().mockReturnThis();
  const mockGroupBy = vi.fn().mockReturnThis();
  const mockOrderBy = vi.fn().mockReturnThis();
  const mockLimit = vi.fn().mockReturnThis();
  const mockExecute = vi.fn();

  const mockDb = {
    select: mockSelect,
    from: mockFrom,
    where: mockWhere,
    leftJoin: mockLeftJoin,
    groupBy: mockGroupBy,
    orderBy: mockOrderBy,
    limit: mockLimit,
    execute: mockExecute,
  };

  // Chainable query builder
  mockSelect.mockReturnValue({
    from: mockFrom.mockReturnValue({
      where: mockWhere.mockReturnValue({
        leftJoin: mockLeftJoin.mockReturnValue({
          groupBy: mockGroupBy.mockReturnValue({
            orderBy: mockOrderBy.mockReturnValue({
              limit: mockLimit.mockReturnValue({
                execute: mockExecute,
              }),
            }),
          }),
        }),
      }),
    }),
  });

  return { mockDb, mockExecute };
};
```

#### Service Test Example

```typescript
// lib/services/__tests__/country-service.test.ts
import { describe, it, expect, beforeEach, vi } from "vitest";
import { CountryService } from "../country-service";
import { createMockDb } from "@/tests/setup/db-mock";

describe("CountryService", () => {
  let service: CountryService;
  let mockDb: ReturnType<typeof createMockDb>;

  beforeEach(() => {
    mockDb = createMockDb();
    service = new CountryService(mockDb.mockDb as any);
  });

  describe("getDestinationsListWithMetadata", () => {
    it("returns popular destinations with visa stats", async () => {
      const mockData = [
        {
          code: "AE",
          name: "United Arab Emirates",
          continent: "Asia",
          heroImage: "/ae.jpg",
          flagImage: "/flags/ae.svg",
          isPopular: true,
          visaCount: 5,
          avgProcessingTime: 3,
          minFee: 100,
          visaFreeOptions: 45,
        },
      ];

      mockDb.mockExecute.mockResolvedValue(mockData);

      const result = await service.getDestinationsListWithMetadata(
        "en",
        10,
        "popular"
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        code: "AE",
        name: "United Arab Emirates",
        visaCount: 5,
      });
    });

    it("validates locale parameter", async () => {
      await expect(
        service.getDestinationsListWithMetadata("invalid", 10)
      ).rejects.toThrow("Invalid locale");
    });

    it("handles database errors gracefully", async () => {
      mockDb.mockExecute.mockRejectedValue(new Error("DB connection failed"));

      const result = await service.getDestinationsListWithMetadata("en", 10);
      expect(result).toEqual([]);
    });
  });
});
```

### Component Testing Patterns

#### Basic Component Test

```typescript
// components/__tests__/destination-card.test.tsx
import { render, screen, fireEvent } from '@testing-library/react';
import { DestinationCard } from '../destinations/destination-card';

const mockDestination = {
  code: 'AE',
  name: 'United Arab Emirates',
  heroImage: '/ae.jpg',
  flagImage: '/flags/ae.svg',
  continent: 'Asia',
  visaCount: 5,
  avgProcessingTime: 3,
  minFee: 100,
  isPopular: true,
};

describe('DestinationCard', () => {
  it('renders destination information', () => {
    render(<DestinationCard destination={mockDestination} locale="en" />);

    expect(screen.getByText('United Arab Emirates')).toBeInTheDocument();
    expect(screen.getByText('5 visas')).toBeInTheDocument();
    expect(screen.getByText('3 days')).toBeInTheDocument();
    expect(screen.getByText('From $100')).toBeInTheDocument();
  });

  it('links to destination page', () => {
    render(<DestinationCard destination={mockDestination} locale="en" />);
    const link = screen.getByRole('link', { name: /view requirements/i });
    expect(link).toHaveAttribute('href', '/en/d/AE');
  });

  it('shows popular badge', () => {
    render(<DestinationCard destination={mockDestination} locale="en" />);
    expect(screen.getByText('Popular')).toBeInTheDocument();
  });

  it('handles RTL layout', () => {
    const { container } = render(
      <DestinationCard destination={mockDestination} locale="ar" />
    );
    expect(container.firstChild).toHaveClass('rtl:text-right');
  });
});
```

#### i18n Testing

```typescript
// components/__tests__/language-switcher.test.tsx
import { render, screen, fireEvent } from '@testing-library/react';
import { LanguageSwitcher } from '../ui/language-switcher';

const mockLanguages = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية' },
  { code: 'es', name: 'Spanish', nativeName: 'Español' },
];

describe('LanguageSwitcher', () => {
  it('displays all languages', () => {
    render(<LanguageSwitcher currentLocale="en" languages={mockLanguages} />);

    expect(screen.getByText('English')).toBeInTheDocument();
    expect(screen.getByText('العربية')).toBeInTheDocument();
    expect(screen.getByText('Español')).toBeInTheDocument();
  });

  it('changes locale on selection', () => {
    const onChange = vi.fn();
    render(<LanguageSwitcher currentLocale="en" languages={mockLanguages} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: /language/i }));
    fireEvent.click(screen.getByText('Español'));

    expect(onChange).toHaveBeenCalledWith('es');
  });
});
```

---

## 🔗 Integration Testing

### Database Integration Tests

```typescript
// lib/services/__tests__/country-service.integration.test.ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { CountryService } from "../country-service";
import { db } from "@/lib/db/connection";
import { seedTestData } from "@/tests/utils/database-setup";

describe("CountryService Integration", () => {
  let service: CountryService;

  beforeAll(async () => {
    await seedTestData(db);
    service = new CountryService(db);
  });

  afterAll(async () => {
    await db.delete(countries);
    await db.delete(countriesI18n);
  });

  it("fetches real destination data from D1", async () => {
    const destinations = await service.getDestinationsListWithMetadata("en", 5);

    expect(destinations.length).toBeGreaterThan(0);
    expect(destinations[0]).toHaveProperty("code");
    expect(destinations[0]).toHaveProperty("visaCount");
  });

  it("returns localized content for Arabic", async () => {
    const destinations = await service.getDestinationsListWithMetadata("ar", 5);

    const uae = destinations.find(d => d.code === "AE");
    expect(uae?.name).toBe("الإمارات العربية المتحدة");
  });
});
```

### API Route Testing

```typescript
// app/api/eligibility/__tests__/route.test.ts
import { describe, it, expect } from "vitest";
import { GET } from "../route";
import { createMockRequest } from "@/tests/utils/test-helpers";

describe("/api/eligibility", () => {
  it("returns eligibility for valid passport/destination", async () => {
    const request = createMockRequest(
      "GET",
      "/api/eligibility?passport=US&destination=AE"
    );
    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toHaveProperty("eligibility");
    expect(data.eligibility).toHaveLength.greaterThan(0);
  });

  it("returns 400 for missing parameters", async () => {
    const request = createMockRequest("GET", "/api/eligibility");
    const response = await GET(request);

    expect(response.status).toBe(400);
  });
});
```

---

## 🌐 E2E Testing (Playwright)

### Configuration

```typescript
// playwright.config.ts
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "mobile-chrome", use: { ...devices["Pixel 5"] } },
    { name: "mobile-safari", use: { ...devices["iPhone 12"] } },
  ],
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
  },
});
```

### E2E Test Examples

#### Homepage Flow

```typescript
// tests/e2e/homepage.spec.ts
import { test, expect } from "@playwright/test";

test.describe("Homepage", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("displays hero section with search form", async ({ page }) => {
    await expect(page.locator("h1")).toContainText("Travel Visa");
    await expect(page.locator("[data-testid=passport-select]")).toBeVisible();
    await expect(
      page.locator("[data-testid=destination-select]")
    ).toBeVisible();
    await expect(page.locator("[data-testid=check-eligibility]")).toBeVisible();
  });

  test("shows popular destinations", async ({ page }) => {
    await expect(
      page.locator("[data-testid=destination-card]")
    ).toHaveCountGreaterThan(0);
  });

  test("navigates to destination page on card click", async ({ page }) => {
    await page.click("[data-testid=destination-card]:first-child");
    await expect(page).toHaveURL(/\/d\/[A-Z]{2}/);
  });
});
```

#### Visa Eligibility Flow

```typescript
// tests/e2e/visa-eligibility.spec.ts
import { test, expect } from "@playwright/test";

test.describe("Visa Eligibility", () => {
  test("shows visa options for US passport to UAE", async ({ page }) => {
    await page.goto("/en/d/ae");

    // Select passport
    await page.selectOption("[data-testid=passport-select]", "US");

    // Should show visa-on-arrival
    await expect(page.locator("[data-testid=visa-status]")).toContainText(
      "On Arrival"
    );
    await expect(
      page.locator("[data-testid=visa-card]")
    ).toHaveCountGreaterThan(0);
  });

  test("shows visa required for Indian passport to UAE", async ({ page }) => {
    await page.goto("/en/d/ae");
    await page.selectOption("[data-testid=passport-select]", "IN");

    await expect(page.locator("[data-testid=visa-status]")).toContainText(
      "Required"
    );
    await expect(page.locator("[data-testid=apply-button]")).toBeVisible();
  });

  test("shows visa-free for GCC passport to UAE", async ({ page }) => {
    await page.goto("/en/d/ae");
    await page.selectOption("[data-testid=passport-select]", "SA");

    await expect(page.locator("[data-testid=visa-status]")).toContainText(
      "Free"
    );
  });
});
```

#### Multilingual Testing

```typescript
// tests/e2e/multilingual.spec.ts
import { test, expect } from "@playwright/test";

const languages = [
  { code: "en", name: "English", dir: "ltr" },
  { code: "ar", name: "Arabic", dir: "rtl" },
  { code: "es", name: "Spanish", dir: "ltr" },
];

test.describe("Multilingual Support", () => {
  for (const lang of languages) {
    test(`displays content in ${lang.name} (${lang.code})`, async ({
      page,
    }) => {
      await page.goto(`/${lang.code}/d/ae`);

      // Check HTML dir attribute
      await expect(page.locator("html")).toHaveAttribute("dir", lang.dir);

      // Check localized content
      if (lang.code === "ar") {
        await expect(page.locator("h1")).toContainText(
          "الإمارات العربية المتحدة"
        );
      } else if (lang.code === "es") {
        await expect(page.locator("h1")).toContainText(
          "Emiratos Árabes Unidos"
        );
      } else {
        await expect(page.locator("h1")).toContainText("United Arab Emirates");
      }
    });
  }

  test("language switcher works", async ({ page }) => {
    await page.goto("/en/d/ae");

    // Open language switcher
    await page.click("[data-testid=language-switcher]");

    // Select Arabic
    await page.click("[data-testid=language-ar]");

    // Should navigate to Arabic version
    await expect(page).toHaveURL("/ar/d/ae");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });
});
```

#### Admin Panel E2E

```typescript
// tests/e2e/admin-countries.spec.ts
import { test, expect } from "@playwright/test";

test.describe("Admin - Countries", () => {
  test.beforeEach(async ({ page }) => {
    // Login via Clerk
    await page.goto("/admin");
    await page.fill("[name=email]", "admin@example.com");
    await page.fill("[name=password]", "password");
    await page.click("[type=submit]");
    await expect(page).toHaveURL("/admin/countries");
  });

  test("creates new country", async ({ page }) => {
    await page.click("[data-testid=add-country]");
    await page.fill("[name=code]", "ZZ");
    await page.fill("[name=continent]", "Test Continent");
    await page.fill("[name=heroImage]", "/test.jpg");
    await page.fill("[name=flagImage]", "/flags/zz.svg");
    await page.click("[data-testid=save]");

    await expect(page.locator("[data-testid=country-row-ZZ]")).toBeVisible();
  });

  test("manages translations", async ({ page }) => {
    await page.click("[data-testid=country-row-AE]");
    await page.click("[data-testid=translations-tab]");

    // Add Arabic translation
    await page.fill("[name=locales.ar.name]", "الإمارات العربية المتحدة");
    await page.fill("[name=locales.ar.about]", "وجهة حديثة في الشرق الأوسط");
    await page.click("[data-testid=save-translations]");

    // Verify on frontend
    const response = await page.request.get("/ar/d/ae");
    expect(response.status()).toBe(200);
  });
});
```

---

## ♿ Accessibility Testing

### Automated (axe-core)

```typescript
// jest.config.ts - Accessibility setup
import 'jest-axe/extend-expect';

describe('Accessibility', () => {
  it('DestinationCard has no violations', async () => {
    const { container } = render(<DestinationCard destination={mockDestination} locale="en" />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
```

### E2E Accessibility (Playwright + axe)

```typescript
// tests/e2e/accessibility.spec.ts
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Accessibility Compliance", () => {
  test("homepage is WCAG 2.1 AA compliant", async ({ page }) => {
    await page.goto("/");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test("destination page supports keyboard navigation", async ({ page }) => {
    await page.goto("/en/d/ae");

    // Tab through all interactive elements
    const elements = await page.locator("button, a, input, select").all();
    for (let i = 0; i < elements.length; i++) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(
        () => document.activeElement?.tagName
      );
      expect(["BUTTON", "A", "INPUT", "SELECT"]).toContain(focused);
    }
  });

  test("forms have proper ARIA labels", async ({ page }) => {
    await page.goto("/en/contact");
    await page.click("[data-testid=submit]");

    const errorRegion = page.locator('[aria-live="polite"]');
    await expect(errorRegion).toContainText("required");
  });
});
```

### Manual Testing Checklist

- [ ] All interactive elements reachable via Tab
- [ ] Focus indicators visible (2px blue ring)
- [ ] Screen reader announcements for dynamic content
- [ ] Color contrast 4.5:1 (normal), 3:1 (large text)
- [ ] RTL layout works with screen readers
- [ ] Touch targets ≥ 44×44px
- [ ] Heading hierarchy logical (H1→H2→H3)

---

## ⚡ Performance Testing

### Lighthouse CI

```yaml
# .github/workflows/lighthouse.yml
name: Lighthouse CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  lighthouse:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v2
      - uses: actions/setup-node@v4
        with: { node-version: "20", cache: "pnpm" }
      - run: pnpm install --frozen-lockfile
      - run: pnpm build
      - run: pnpm start &
      - run: npx wait-on http://localhost:3000
      - uses: treosh/lighthouse-ci-action@v10
        with:
          urls: |
            http://localhost:3000
            http://localhost:3000/en/d/ae
            http://localhost:3000/en/blog
          configPath: "./lighthouserc.json"
          uploadArtifacts: true
```

### Lighthouse Config

```json
// lighthouserc.json
{
  "ci": {
    "collect": {
      "numberOfRuns": 3,
      "settings": {
        "staticDistDir": "./.next/server",
        "headless": true
      }
    },
    "assert": {
      "assertions": {
        "categories:performance": ["error", { "minScore": 0.9 }],
        "categories:accessibility": ["error", { "minScore": 0.95 }],
        "categories:best-practices": ["error", { "minScore": 0.9 }],
        "categories:seo": ["error", { "minScore": 0.9 }],
        "first-contentful-paint": ["warn", { "maxNumericValue": 2000 }],
        "largest-contentful-paint": ["error", { "maxNumericValue": 2500 }],
        "cumulative-layout-shift": ["error", { "maxNumericValue": 0.1 }],
        "total-blocking-time": ["warn", { "maxNumericValue": 300 }]
      }
    }
  }
}
```

### Core Web Vitals Monitoring

```typescript
// tests/e2e/performance.spec.ts
import { test, expect } from "@playwright/test";

test.describe("Performance", () => {
  test("homepage meets Core Web Vitals", async ({ page }) => {
    await page.goto("/");

    const metrics = await page.evaluate(() => {
      return new Promise(resolve => {
        new PerformanceObserver(list => {
          const entries = list.getEntries();
          const lcp = entries.find(
            e => e.entryType === "largest-contentful-paint"
          );
          const fid = entries.find(e => e.entryType === "first-input");
          const cls = entries.find(e => e.entryType === "layout-shift");
          resolve({
            lcp: lcp?.startTime,
            fid: fid?.processingStart,
            cls: cls?.value,
          });
        }).observe({
          entryTypes: [
            "largest-contentful-paint",
            "first-input",
            "layout-shift",
          ],
        });
      });
    });

    expect(metrics.lcp).toBeLessThan(2500);
    expect(metrics.cls).toBeLessThan(0.1);
  });

  test("destination page loads under 3 seconds", async ({ page }) => {
    const start = Date.now();
    await page.goto("/en/d/ae");
    await page.waitForLoadState("networkidle");
    const loadTime = Date.now() - start;

    expect(loadTime).toBeLessThan(3000);
  });
});
```

---

## 📊 Test Coverage Requirements

### Minimum Thresholds

| Category   | Threshold | Enforcement       |
| ---------- | --------- | ----------------- |
| Statements | 80%       | CI fails if below |
| Branches   | 70%       | CI fails if below |
| Functions  | 80%       | CI fails if below |
| Lines      | 80%       | CI fails if below |

### Critical Paths (100% Required)

- Visa eligibility checking logic
- Database query builders
- SEO metadata generation
- JSON-LD structured data
- URL generation/parsing
- Authentication middleware

### Coverage Reports

```bash
# Generate report
pnpm test:coverage

# View HTML report
open coverage/lcov-report/index.html

# CI integration (GitHub Actions)
- uses: codecov/codecov-action@v3
  with:
    file: ./coverage/lcov.info
    fail_ci_if_error: true
```

---

## 🔄 CI/CD Integration

### GitHub Actions Test Pipeline

```yaml
# .github/workflows/test.yml
name: Test Suite

on:
  push:
    branches: [main, develop]
  pull_request:

jobs:
  unit-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v2
      - uses: actions/setup-node@v4
        with: { node-version: "20", cache: "pnpm" }
      - run: pnpm install --frozen-lockfile
      - run: pnpm type-check
      - run: pnpm lint
      - run: pnpm test --if-present
      - run: pnpm test:coverage
      - uses: codecov/codecov-action@v3
        with:
          file: ./coverage/lcov.info

  e2e-tests:
    needs: unit-tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v2
      - uses: actions/setup-node@v4
        with: { node-version: "20", cache: "pnpm" }
      - run: pnpm install --frozen-lockfile
      - run: pnpm build
      - run: pnpm exec playwright install --with-deps
      - run: pnpm test:e2e
        env:
          BASE_URL: http://localhost:3000
      - uses: actions/upload-artifact@v3
        if: failure()
        with:
          name: playwright-report
          path: playwright-report/

  accessibility-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v2
      - uses: actions/setup-node@v4
        with: { node-version: "20", cache: "pnpm" }
      - run: pnpm install --frozen-lockfile
      - run: pnpm build
      - run: pnpm start &
      - run: npx wait-on http://localhost:3000
      - run: pnpm exec playwright install --with-deps
      - run: pnpm test:a11y-e2e
```

---

## 🛠️ Test Utilities

### Test Helpers

```typescript
// tests/utils/test-helpers.ts
import { Request } from "next/server";

export function createMockRequest(
  method: string,
  url: string,
  body?: unknown
): Request {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

export function createMockParams(params: Record<string, string>) {
  return Promise.resolve(params);
}

export function mockSearchParams(params: Record<string, string>) {
  return new URLSearchParams(params);
}
```

### Database Setup

```typescript
// tests/utils/database-setup.ts
import { db } from "@/lib/db/connection";
import {
  countries,
  countriesI18n,
  visaTypes,
  visaEligibility,
} from "@repo/database/schema";

export async function seedTestData(db: typeof import("@/lib/db/connection")) {
  // Clean existing
  await db.delete(visaEligibility);
  await db.delete(visaTypes);
  await db.delete(countriesI18n);
  await db.delete(countries);

  // Seed countries
  await db.insert(countries).values([
    {
      code: "AE",
      continent: "Asia",
      region: "Western Asia",
      heroImage: "/ae.jpg",
      flagImage: "/flags/ae.svg",
      isActive: true,
      isPopular: true,
      popularityScore: 95,
    },
    {
      code: "US",
      continent: "North America",
      region: "Northern America",
      heroImage: "/us.jpg",
      flagImage: "/flags/us.svg",
      isActive: true,
      isPopular: true,
      popularityScore: 90,
    },
    {
      code: "IN",
      continent: "Asia",
      region: "Southern Asia",
      heroImage: "/in.jpg",
      flagImage: "/flags/in.svg",
      isActive: true,
      isPopular: false,
      popularityScore: 50,
    },
  ]);

  // Seed i18n
  await db.insert(countriesI18n).values([
    {
      countryCode: "AE",
      locale: "en",
      name: "United Arab Emirates",
      about: "Modern metropolis",
    },
    {
      countryCode: "AE",
      locale: "ar",
      name: "الإمارات العربية المتحدة",
      about: "عصرنة تلتقي بالتقاليد",
    },
    {
      countryCode: "US",
      locale: "en",
      name: "United States",
      about: "Land of opportunity",
    },
    {
      countryCode: "IN",
      locale: "en",
      name: "India",
      about: "Incredible India",
    },
  ]);

  // Seed visa types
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
      requirements: ["Passport", "Photo"],
      isActive: true,
      isPopular: true,
    },
    {
      id: "ae-business",
      destinationCode: "AE",
      name: "Business Visa",
      slug: "business",
      processingTime: 5,
      fee: 15000,
      currency: "USD",
      validity: 90,
      stayDuration: 30,
      entryType: "multiple",
      category: "business",
      requirements: ["Passport", "Invitation"],
      isActive: true,
      isPopular: false,
    },
  ]);

  // Seed eligibility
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
  ]);
}
```

---

## 📝 Running Tests Locally

### Commands

```bash
# All tests
pnpm test

# Unit tests only
pnpm test:unit

# Integration tests
pnpm test:integration

# E2E tests
pnpm test:e2e

# Accessibility tests
pnpm test:a11y

# Coverage report
pnpm test:coverage

# Watch mode
pnpm test:watch

# Specific file
pnpm test -- country-service.test.ts

# Debug mode
pnpm test:debug -- country-service.test.ts
```

### Test Debugging

```bash
# VS Code launch.json for debugging
{
  "type": "node",
  "request": "launch",
  "name": "Debug Jest Tests",
  "program": "${workspaceFolder}/node_modules/.bin/jest",
  "args": ["--runInBand", "--no-coverage"],
  "console": "integratedTerminal",
  "internalConsoleOptions": "neverOpen"
}
```

---

## 🔗 Related Documentation

- [Architecture Overview](./architecture-overview.md) - System context
- [Service Layer API](./service-layer-api.md) - Services under test
- [Database Schema](./database-schema.md) - Test data structures
- [Implemented Features](./implemented-features.md) - Features to test
- [Deployment Guide](./deployment-guide.md) - CI/CD pipeline
