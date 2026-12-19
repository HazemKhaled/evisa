// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a user loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

// Derive environment from hostname since NEXT_PUBLIC_* values are inlined
// at build time, so the same build can't rely on a wrangler runtime var.
// Local dev is classified first: NODE_ENV wins over hostname so a dev server
// on localhost never reports as production.
// Production: admin.gettravelvisa.com
// Preview: <sha>.workers.dev or any other deployed hostname
const isPreviewHostname =
  typeof window !== "undefined" &&
  window.location.hostname.includes("workers.dev") &&
  !window.location.hostname.includes("gettravelvisa");

const clientEnvironment =
  process.env.NODE_ENV === "development"
    ? "development"
    : isPreviewHostname
      ? "preview"
      : "production";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

// Helper to strip query strings from URLs to prevent PII leakage
const sanitizeUrl = (url: string): string => {
  try {
    return new URL(url).pathname;
  } catch {
    return url.split("?")[0];
  }
};

if (dsn) {
  const isProduction = clientEnvironment === "production";
  const replayEnabled =
    process.env.NEXT_PUBLIC_SENTRY_REPLAY_ENABLED === "true";
  const consoleLogsEnabled =
    process.env.NEXT_PUBLIC_SENTRY_CONSOLE_LOGS === "true";

  const integrations = [
    Sentry.browserTracingIntegration(),
    Sentry.browserSessionIntegration(),
  ];

  if (replayEnabled) {
    integrations.push(
      Sentry.replayIntegration({
        maskAllText: true,
      })
    );
  }

  if (consoleLogsEnabled || !isProduction) {
    integrations.push(
      Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] })
    );
  }

  Sentry.init({
    dsn,
    environment: clientEnvironment,
    integrations,
    // Strip query strings from breadcrumbs (click events, navigation) to prevent PII leakage
    beforeBreadcrumb: breadcrumb => {
      if (breadcrumb.category === "ui.click") {
        if (breadcrumb.data?.url) {
          breadcrumb.data.url = sanitizeUrl(breadcrumb.data.url);
        }
      }
      if (breadcrumb.category === "navigation") {
        if (breadcrumb.data?.to) {
          breadcrumb.data.to = sanitizeUrl(breadcrumb.data.to);
        }
        if (breadcrumb.data?.from) {
          breadcrumb.data.from = sanitizeUrl(breadcrumb.data.from);
        }
      }
      return breadcrumb;
    },

    tracesSampleRate: isProduction ? 0.05 : 1,
    enableLogs: !isProduction,
    replaysSessionSampleRate: replayEnabled ? 0.05 : 0,
    replaysOnErrorSampleRate: replayEnabled ? 1 : 0,
    debug: false,
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
