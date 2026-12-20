import WithBundleAnalyzer from "@next/bundle-analyzer";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import { withSentryConfig } from "@sentry/nextjs";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  pageExtensions: ["ts", "tsx"],
  images: {
    // Unsplash CDN resize via apps/website/image-loader.ts (no /_next/image).
    loader: "custom",
    loaderFile: "./image-loader.ts",
    // Cap srcset/fallback at 2048px: the default 3840 candidate made the
    // <img src> fallback that crawlers fetch weigh ~2 MB per featured image.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        port: "",
        pathname: "/**",
      },
      // Country flags render as images, not emoji: Windows has no glyph for
      // regional-indicator pairs, so emoji flags print as letter codes there.
      {
        protocol: "https",
        hostname: "flagcdn.com",
        port: "",
        pathname: "/**",
      },
    ],
  },
  redirects: async () => [
    {
      source: "/:path*",
      has: [{ type: "host", value: "www.gettravelvisa.com" }],
      destination: "https://gettravelvisa.com/:path*",
      permanent: true,
    },
  ],
  headers: async () => [
    {
      // Exclude _next/, static/, and files with static extensions from Link headers
      source:
        "/((?!_next|static|.*\\.(?:png|jpg|jpeg|gif|webp|ico|svg|css|js)).*)",
      headers: [
        {
          key: "Link",
          value:
            '</.well-known/api-catalog>; rel="api-catalog", </.well-known/mcp/server-card.json>; rel="mcp-server", </openapi.json>; rel="service-desc"',
        },
      ],
    },
    {
      // Baseline response hardening. No CSP script policy here on purpose:
      // GTM, AdSense and Sentry are loaded by the page and a script policy
      // needs its own change with the owner's sign-off.
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        {
          key: "Referrer-Policy",
          value: "strict-origin-when-cross-origin",
        },
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
      ],
    },
  ],
};

const withBundleAnalyzer = WithBundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
});

/**
 * Sentry source-map upload is enabled only when SENTRY_AUTH_TOKEN is present.
 * When the token is absent, the build still passes and maps are not uploaded.
 * The SENTRY_ORG and SENTRY_PROJECT default to the website project values.
 */
const sentrySourcemaps = process.env.SENTRY_AUTH_TOKEN
  ? { enabled: true }
  : { disable: true };

export default withBundleAnalyzer(
  withSentryConfig(nextConfig, {
    // For all available options, see:
    // https://www.npmjs.com/package/@sentry/webpack-plugin#options

    org: process.env.SENTRY_ORG || "tcf-sala",

    project: process.env.SENTRY_PROJECT || "gtv",

    // Only print logs for uploading source maps in CI
    silent: !process.env.CI,

    // For all available options, see:
    // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

    // Upload a larger set of source maps for prettier stack traces (increases build time)
    widenClientFileUpload: true,

    // Uncomment to route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
    // This can increase your server load as well as your hosting bill.
    // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
    // side errors will fail.
    // tunnelRoute: "/monitoring",

    webpack: {
      // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
      // See the following for more information:
      // https://docs.sentry.io/product/crons/
      // https://vercel.com/docs/cron-jobs
      automaticVercelMonitors: true,

      // Tree-shaking options for reducing bundle size
      treeshake: {
        // Automatically tree-shake Sentry logger statements to reduce bundle size
        removeDebugLogging: true,
      },
    },

    sourcemaps: sentrySourcemaps,

    telemetry: false,
  })
);

// added by create cloudflare to enable calling `getCloudflareContext()` in `next dev`
if (process.env.NODE_ENV === "development") {
  initOpenNextCloudflareForDev();
}
