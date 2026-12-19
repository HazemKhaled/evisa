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
  },
};

export default worker;
