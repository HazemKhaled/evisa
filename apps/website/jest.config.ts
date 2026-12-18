import type { Config } from "jest";
import nextJest from "next/jest.js";

const currentDir =
  typeof __dirname !== "undefined" ? __dirname : import.meta.dirname;

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files
  dir: currentDir,
});

// Add any custom config to be passed to Jest
const config: Config = {
  testEnvironment: "jsdom",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  testMatch: ["**/__tests__/**/*.(ts|tsx|js)", "**/*.(test|spec).(ts|tsx|js)"],
  // Transform ES modules from OpenNext Cloudflare
  transformIgnorePatterns: ["node_modules/(?!(@opennextjs/cloudflare)/)"],
  // Mock ES modules that Jest can't handle
  moduleNameMapper: {
    "^@opennextjs/cloudflare$":
      "<rootDir>/src/lib/__mocks__/opennextjs-cloudflare.js",
    "^@repo/database$": "<rootDir>/__mocks__/@repo/database.ts",
    "^@repo/d1-bound-parameters$":
      "<rootDir>/../../packages/database/src/d1-bound-parameters.ts",
    "^next/cache$": "<rootDir>/__mocks__/next/cache.ts",
    "^@/(.*)$": "<rootDir>/src/$1",
    "^react$": "<rootDir>/../../node_modules/react",
    "^react-dom$": "<rootDir>/../../node_modules/react-dom",
  },
  collectCoverageFrom: [
    "src/lib/**/*.{ts,tsx}",
    "src/app/i18n/settings.ts",
    "src/middleware.ts",
    "src/app/[locale]/d/page.tsx",
    "src/app/[locale]/d/[destination]/page.tsx",
    "src/app/[locale]/d/[destination]/v/[visaType]/page.tsx",
    "src/app/[locale]/blog/[slug]/page.tsx",
    "!src/**/*.d.ts",
    "!src/lib/db/**/*", // Exclude database schemas and configs
    "!src/components/**/*", // Exclude UI components
    "!src/app/i18n/client.ts", // Exclude client-side i18n
    "!src/app/i18n/index.ts", // Exclude server-side i18n initialization
  ],
  coverageReporters: ["text", "lcov", "html"],
  testPathIgnorePatterns: ["<rootDir>/.next/", "<rootDir>/node_modules/"],
  testTimeout: 10000, // 10 seconds
};

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
export default createJestConfig(config);
