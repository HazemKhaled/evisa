import { auth } from "@repo/auth/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import {
  getPendingProposals,
  getVisaProposalCounts,
} from "@/actions/visa-proposals";

import { ProposalsClient } from "./proposals-client";

export const dynamic = "force-dynamic";

/**
 * Review queue for rules the two live sources disagree about. Nothing here has
 * reached a visa page: the ingestion job applies only what both sources agree
 * on and queues the rest for this decision.
 */
export default async function VisaProposalsPage(): Promise<React.JSX.Element> {
  const { userId } = await auth();
  if (!userId) {
    redirect("/");
  }

  const [queue, counts] = await Promise.all([
    getPendingProposals({ limit: 100 }),
    getVisaProposalCounts(),
  ]);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">
          Visa Eligibility Proposals
        </h1>
        <p className="text-muted-foreground mt-2">
          Rules the two live sources disagree about. Approving one writes the
          chosen source&rsquo;s values to visa eligibility and records who
          approved it.
        </p>
        <p className="text-muted-foreground mt-1 text-sm">
          {counts.pending} pending · {counts.approved} approved ·{" "}
          {counts.rejected} rejected ·{" "}
          <Link className="underline" href="/eligibility">
            back to eligibility
          </Link>
        </p>
      </div>
      <ProposalsClient rows={queue.rows} total={queue.total} />
    </div>
  );
}
