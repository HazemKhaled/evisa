import { runVisaEligibilityIngest } from "@repo/database";

import handler from "../.open-next/worker.js";

/**
 * Custom Worker entrypoint for the admin app.
 *
 * The generated OpenNext worker exports `fetch` and nothing else, so a cron
 * trigger declared in `wrangler.jsonc` would fire into a handler that does not
 * exist. This wraps the generated worker: `fetch` is passed through untouched,
 * and `scheduled` runs the visa eligibility ingest.
 *
 * It calls the same `runVisaEligibilityIngest` the CLI calls, so the ingest has
 * one implementation however it is started. The cron fires at 03:10 UTC, which
 * is 06:10 in Asia/Riyadh.
 *
 * The scheduled handler has no request: no headers, no cookies, no session. The
 * ingest reads two public files over `fetch` and writes D1 through the `DB`
 * binding it is handed here, and it touches nothing else.
 */
interface ScheduledControllerLike {
  readonly cron: string;
  readonly scheduledTime: number;
}

interface ScheduledContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

/**
 * The site caches the passport aggregates for a week. That is only safe because
 * this purge runs whenever the ingest writes something: without it a week-old
 * visa status could outlive the rows it describes.
 *
 * The tags have to be sent to the website worker rather than expired here: a
 * `revalidateTag` in this worker writes tag rows under this build's id, and the
 * public site reads its own.
 */
const PUBLIC_SITE_VISA_TAGS = ["visas"];

interface PublicSitePurgeEnv {
  NEXT_PUBLIC_WEBSITE_URL?: string;
  CACHE_PURGE_SECRET?: string;
}

/**
 * The purge is the mechanism that keeps the week-long cache honest, so a purge
 * that does not happen is not a warning: it is a week of visa data the site
 * cannot correct. Retry once, then fail the invocation so Cloudflare records a
 * failed cron rather than a log line nobody reads.
 */
class CachePurgeError extends Error {
  constructor(
    message: string,
    readonly tags: readonly string[],
    readonly cause?: unknown
  ) {
    super(message);
    this.name = "CachePurgeError";
  }
}

const PURGE_ATTEMPTS = 2;

async function purgePublicSiteVisaCaches(env: CloudflareEnv): Promise<void> {
  const { NEXT_PUBLIC_WEBSITE_URL: baseUrl, CACHE_PURGE_SECRET: secret } =
    env as unknown as PublicSitePurgeEnv;

  if (!baseUrl || !secret) {
    throw new CachePurgeError(
      "cache purge is not configured: NEXT_PUBLIC_WEBSITE_URL or CACHE_PURGE_SECRET is missing, so the site would serve these tags for a week",
      PUBLIC_SITE_VISA_TAGS
    );
  }

  let lastError: unknown;

  for (let attempt = 1; attempt <= PURGE_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(`${baseUrl}/api/cache/purge`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${secret}`,
        },
        body: JSON.stringify({ tags: PUBLIC_SITE_VISA_TAGS }),
      });

      if (response.ok) {
        return;
      }

      lastError = new Error(`cache purge returned ${response.status}`);
    } catch (error) {
      lastError = error;
    }

    console.warn(
      `cache purge attempt ${attempt} of ${PURGE_ATTEMPTS} failed`,
      lastError
    );
  }

  throw new CachePurgeError(
    `cache purge failed after ${PURGE_ATTEMPTS} attempts for tags ${PUBLIC_SITE_VISA_TAGS.join(", ")}; the public site keeps its previous entries for up to a week`,
    PUBLIC_SITE_VISA_TAGS,
    lastError
  );
}

const worker = {
  fetch: handler.fetch,

  async scheduled(
    controller: ScheduledControllerLike,
    env: CloudflareEnv,
    _ctx: ScheduledContextLike
  ): Promise<void> {
    // Awaited rather than handed to waitUntil: if the ingest throws, the
    // invocation fails and Workers Logs records an error against the cron. A
    // fire that quietly wrote nothing would be the worst outcome here.
    const summary = await runVisaEligibilityIngest({ d1: env.DB });
    console.info(
      `visa eligibility ingest (${controller.cron})`,
      JSON.stringify(summary)
    );

    // A run that changed nothing leaves the cache alone: purging it would make
    // the next visitor pay for a rebuild that cannot differ.
    if (summary.applied > 0 || summary.proposalsQueued > 0) {
      await purgePublicSiteVisaCaches(env);
    }
  },
};

export default worker;
