/**
 * Centralized environment variables for the GetTravelVisa.com platform
 *
 * This file provides a single source of truth for all environment variables
 * used throughout the application, with proper TypeScript typing and validation.
 */

interface Environment {
  // Node.js environment
  NODE_ENV: "development" | "production" | "test";

  // Public application URLs
  baseUrl: string;

  // Third-party services
  sentryDsn: string | undefined;

  /** Sentry environment tag: "production" | "preview" | "development". */
  sentryEnvironment: string | undefined;

  /** Google AdSense client id (ca-pub-…); unset disables Auto ads script. */
  adsenseClient: string | undefined;
}

/**
 * Raw environment variables from process.env
 * Use the typed `env` export instead of accessing these directly
 */
const rawEnv = {
  NODE_ENV: process.env.NODE_ENV || "development",
  NEXT_PUBLIC_BASE_URL: process.env.NEXT_PUBLIC_BASE_URL,
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  NEXT_PUBLIC_SENTRY_ENVIRONMENT: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
  // Literal key required so Next inlines NEXT_PUBLIC_* for the client bundle.
  NEXT_PUBLIC_ADSENSE_CLIENT: process.env.NEXT_PUBLIC_ADSENSE_CLIENT,
} as const;

/**
 * Typed and validated environment variables
 * Use this instead of directly accessing process.env
 */
export const env: Environment = {
  NODE_ENV: rawEnv.NODE_ENV,

  baseUrl: rawEnv.NEXT_PUBLIC_BASE_URL || "https://gettravelvisa.com",

  sentryDsn: rawEnv.NEXT_PUBLIC_SENTRY_DSN,

  sentryEnvironment: rawEnv.NEXT_PUBLIC_SENTRY_ENVIRONMENT,

  adsenseClient: rawEnv.NEXT_PUBLIC_ADSENSE_CLIENT,
} as const;

/**
 * Check if we're in development environment
 */
export const isDevelopment = env.NODE_ENV === "development";

/**
 * Check if we're in production environment
 */
export const isProduction = env.NODE_ENV === "production";

/**
 * Check if we're in test environment
 */
export const isTest = env.NODE_ENV === "test";

/**
 * Check if we're in preview environment
 */
export const isPreview = env.sentryEnvironment === "preview";

/**
 * Check if we're in production environment
 * Returns true for production and false for preview
 */
export const isSentryProduction = env.sentryEnvironment === "production";

/**
 * Legacy exports for backward compatibility
 * @deprecated Use the `env` export instead
 */
export const {
  NODE_ENV,
  NEXT_PUBLIC_BASE_URL,
  NEXT_PUBLIC_SENTRY_DSN,
  NEXT_PUBLIC_SENTRY_ENVIRONMENT,
  NEXT_PUBLIC_ADSENSE_CLIENT,
} = rawEnv;
