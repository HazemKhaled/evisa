import { auth } from "@repo/auth/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import {
  approveProposalForm,
  getPendingProposals,
  getVisaProposalCounts,
  rejectProposalForm,
} from "@/actions/visa-proposals";

import { DecisionSubmitButton } from "./decision-submit-button";

export const dynamic = "force-dynamic";

/**
 * Review queue for rules the two live sources disagree about. Nothing here has
 * reached a visa page: the ingestion job applies only what both sources agree
 * on and queues the rest for this decision.
 *
 * Every decision is a form post to a server action that redirects back here
 * with the outcome, which this page renders as a status line. The only client
 * component is the submit button, which disables itself while the action runs.
 */
export default async function VisaProposalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<React.JSX.Element> {
  const { userId } = await auth();
  if (!userId) {
    redirect("/");
  }

  const [queue, counts, params] = await Promise.all([
    getPendingProposals({ limit: 100 }),
    getVisaProposalCounts(),
    searchParams,
  ]);

  const result = typeof params.result === "string" ? params.result : undefined;
  const message = typeof params.message === "string" ? params.message : "";
  const decidedSource =
    typeof params.source === "string" ? params.source : undefined;
  const decidedId = typeof params.id === "string" ? params.id : undefined;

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

      {result === "approved" && (
        <p
          role="status"
          className="mb-6 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-900"
        >
          Proposal {decidedId} approved using the {decidedSource} values.
        </p>
      )}
      {result === "rejected" && (
        <p
          role="status"
          className="mb-6 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
        >
          Proposal {decidedId} rejected. No visa data changed.
        </p>
      )}
      {result === "error" && (
        <p
          role="alert"
          className="mb-6 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900"
        >
          {message || "The decision could not be recorded."}
        </p>
      )}

      {queue.rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No proposals are waiting. The daily job applies what both sources
          agree on and queues only the disagreements.
        </p>
      ) : (
        <div className="space-y-4">
          <p className="text-muted-foreground text-sm">
            Showing {queue.rows.length} of {queue.total} pending.
          </p>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="p-3 font-medium">Rule</th>
                  <th className="p-3 font-medium">Stored</th>
                  <th className="p-3 font-medium">travelnow</th>
                  <th className="p-3 font-medium">Riedel</th>
                  <th className="p-3 font-medium">Decide</th>
                </tr>
              </thead>
              <tbody>
                {queue.rows.map(row => (
                  <tr key={row.id} className="border-t align-top">
                    <td className="p-3">
                      <div className="font-medium">
                        {row.passportCode} → {row.destinationCode}
                      </div>
                      <div className="text-muted-foreground text-xs">
                        visa type #{row.visaTypeId} · {row.changeKind} ·{" "}
                        {row.detectedAt.slice(0, 10)}
                      </div>
                    </td>
                    <td className="p-3">
                      {row.currentStatus ?? "no rule"} ·{" "}
                      {stay(row.currentMaxStayDays)}
                    </td>
                    <td className="p-3">
                      {row.travelnowStatus} · {stay(row.travelnowMaxStayDays)}
                    </td>
                    <td className="p-3">
                      {row.riedelStatus} · {stay(row.riedelMaxStayDays)}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        <form action={approveProposalForm}>
                          <input type="hidden" name="id" value={row.id} />
                          <input
                            type="hidden"
                            name="version"
                            value={row.version}
                          />
                          <input
                            type="hidden"
                            name="source"
                            value="travelnow"
                          />
                          <DecisionSubmitButton>
                            Use travelnow
                          </DecisionSubmitButton>
                        </form>
                        <form action={approveProposalForm}>
                          <input type="hidden" name="id" value={row.id} />
                          <input
                            type="hidden"
                            name="version"
                            value={row.version}
                          />
                          <input type="hidden" name="source" value="riedel" />
                          <DecisionSubmitButton variant="secondary">
                            Use Riedel
                          </DecisionSubmitButton>
                        </form>
                        <form action={rejectProposalForm}>
                          <input type="hidden" name="id" value={row.id} />
                          <input
                            type="hidden"
                            name="version"
                            value={row.version}
                          />
                          <DecisionSubmitButton variant="outline">
                            Reject
                          </DecisionSubmitButton>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function stay(value: number | null): string {
  return value === null ? "no day count" : `${value} days`;
}
