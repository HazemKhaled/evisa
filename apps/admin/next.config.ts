import { withSentryConfig } from "@sentry/nextjs";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@repo/auth",
    "@repo/database",
    "@repo/ui",
    "@repo/utils",
  ],
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
  /**
   * The admin app runs state-changing server actions for a signed-in user, so
   * it must never be framed by another origin: a framed copy lets a third party
   * place the real "delete" or "unpublish" button under the cursor of an
   * authenticated admin. `frame-ancestors` and `X-Frame-Options` say the same
   * thing to old and new browsers; neither touches scripts or styles.
   */
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        {
          key: "Referrer-Policy",
          value: "strict-origin-when-cross-origin",
        },
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      ],
    },
  ],
};

/**
 * Admin Sentry configuration.
 * - Sentry is enabled when SENTRY_ORG and SENTRY_PROJECT are set
 *   (plus SENTRY_AUTH_TOKEN for source map upload at build time).
 * - When no DSN / auth token is present, Sentry stays disabled and the
 *   build passes. This lets the code ship before the Sentry project exists.
 */
const sentryEnabled = Boolean(
  process.env.SENTRY_AUTH_TOKEN ||
  process.env.NEXT_PUBLIC_SENTRY_DSN ||
  process.env.SENTRY_DSN
);

const sentrySourcemaps = process.env.SENTRY_AUTH_TOKEN
  ? { enabled: true }
  : { disable: true };

export default sentryEnabled
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG || "tcf-sala",
      project: process.env.SENTRY_PROJECT || "gtv-admin",
      silent: !process.env.CI,
      widenClientFileUpload: true,
      webpack: {
        automaticVercelMonitors: false,
        treeshake: {
          removeDebugLogging: true,
        },
      },
      sourcemaps: sentrySourcemaps,
      telemetry: false,
    })
  : nextConfig;
