// This file configures the initialization of Sentry for edge features (middleware, edge routes, and so on).
// The config you add here will be used whenever one of the edge features is loaded.
// Note that this config is unrelated to the Vercel Edge Runtime and is also required when running locally.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

import { env } from "@/lib/consts/env";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  integrations: [
    // send console.log, console.warn, and console.error calls as logs to Sentry
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: 0.1,

  // Enable logs to be sent to Sentry
  enableLogs: true,

  // Setting this option to true will print useful information to the console while you're setting up Sentry.
  debug: false,

  // Set environment explicitly so preview Workers don't report as "production".
  // "production" for live Workers, "preview" for preview Workers, "development" locally.
  environment:
    env.sentryEnvironment ??
    (env.NODE_ENV === "development" ? "development" : "production"),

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
    const testPatterns = [
      "nonexistent-slug",
      "/v/nonexistent",
      "/v/ZZ",
      "/d/ZZ",
    ];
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
