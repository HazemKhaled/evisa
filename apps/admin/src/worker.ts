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

async function purgePublicSiteVisaCaches(
  env: CloudflareEnv
): Promise<boolean> {
  const { NEXT_PUBLIC_WEBSITE_URL: baseUrl, CACHE_PURGE_SECRET: secret } =
    env as unknown as PublicSitePurgeEnv;

  if (!baseUrl || !secret) {
    console.warn(
      "cache purge not configured: NEXT_PUBLIC_WEBSITE_URL or CACHE_PURGE_SECRET is missing, so the site keeps its cached visa data"
    );
    return false;
  }

  try {
    const response = await fetch(`${baseUrl}/api/cache/purge`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secret}`,
      },
      body: JSON.stringify({ tags: PUBLIC_SITE_VISA_TAGS }),
    });

    if (!response.ok) {
      console.error(`cache purge failed with ${response.status}`);
      return false;
    }

    return true;
  } catch (error) {
    console.error("cache purge request failed:", error);
    return false;
  }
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
