// Server-side Sentry initialization for the admin app.
// Sentry is disabled when SENTRY_DSN is not set.
// Add SENTRY_DSN to the Cloudflare Worker's environment when the Sentry project is ready.

import * as Sentry from "@sentry/nextjs";

import { env } from "@/lib/consts/env";

const dsn = process.env.SENTRY_DSN;

// Console logging opt-in: only enable if explicitly requested via env var
// or in non-production environments (development/preview)
const consoleLogsEnabled =
  process.env.SENTRY_CONSOLE_LOGS === "true" || env.NODE_ENV !== "production";

if (dsn) {
  const integrations = [];
  if (consoleLogsEnabled) {
    integrations.push(
      // send console.log, console.warn, and console.error calls as logs to Sentry
      Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] })
    );
  }

  Sentry.init({
    dsn,
    environment:
      env.sentryEnvironment ??
      (env.NODE_ENV === "development" ? "development" : "production"),
    integrations,

    // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
    tracesSampleRate: 0.1,

    // Enable logs to be sent to Sentry
    enableLogs: true,

    // Setting this option to true will print useful information to the console while you're setting up Sentry.
    debug: false,

    /**
     * beforeSend:
     * 1. Normalise event.request.url to path-only and clear request.query_string
     *    (query params may contain PII such as country codes or search terms).
     * 2. Tag known test / scanner traffic so it is easy to filter in Sentry UI
     *    without silently dropping genuine errors.
     */
    beforeSend(event) {
      // 1. Strip query string from the request URL and drop the separate
      //    query_string field the SDK also stores (PII safe).
      if (event.request?.url) {
        try {
          event.request.url = new URL(event.request.url).pathname;
        } catch {
          // Relative path — strip query string manually.
          event.request.url = event.request.url.split("?")[0];
        }
      }
      if (event.request?.query_string) {
        event.request.query_string = "";
      }

      // 2. Tag (do NOT drop) obvious test / scanner traffic.
      // Genuine errors are still reported; they just carry an extra tag so that
      // inbound Sentry filters or alert rules can exclude them.
      const url = event.request?.url ?? event.transaction ?? "";
      const testPatterns = ["test-traffic", "/health", "/ready"];
      if (testPatterns.some(p => url.includes(p))) {
        event.tags = { ...event.tags, "test-traffic": "true" };
      }

      return event;
    },
    /**
     * beforeSendTransaction:
     * Strip query strings from transaction names/spans to prevent PII leakage
     * (query params may contain country codes, search terms, etc.).
     */
    beforeSendTransaction(transaction) {
      if (transaction.transaction) {
        try {
          transaction.transaction = new URL(transaction.transaction).pathname;
        } catch {
          transaction.transaction = transaction.transaction.split("?")[0];
        }
      }
      return transaction;
    },
  });
}
