"use client";

import { Button, toast } from "@repo/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  approveVisaProposal,
  rejectVisaProposal,
} from "@/actions/visa-proposals";

interface ProposalRow {
  id: number;
  destinationCode: string;
  passportCode: string;
  visaTypeId: number;
  currentStatus: string | null;
  currentMaxStayDays: number | null;
  travelnowStatus: string;
  travelnowMaxStayDays: number | null;
  riedelStatus: string;
  riedelMaxStayDays: number | null;
  changeKind: string;
  detectedAt: string;
}

interface ProposalsClientProps {
  rows: ProposalRow[];
  total: number;
}

function stay(value: number | null): string {
  return value === null ? "no day count" : `${value} days`;
}

export function ProposalsClient({
  rows,
  total,
}: ProposalsClientProps): React.JSX.Element {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<number | null>(null);

  function decide(
    id: number,
    run: () => Promise<{ success: boolean; error?: string }>
  ): void {
    setBusyId(id);
    startTransition(async () => {
      const result = await run();
      setBusyId(null);
      if (!result.success) {
        toast.error(result.error ?? "Failed to record the decision");
        return;
      }
      toast.success("Decision recorded");
      router.refresh();
    });
  }

  if (rows.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No proposals are waiting. The daily job applies what both sources agree
        on and queues only the disagreements.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">
        Showing {rows.length} of {total} pending.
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
            {rows.map(row => {
              const busy = busyId === row.id && isPending;
              return (
                <tr key={row.id} className="border-t align-top">
                  <td className="p-3">
                    <div className="font-medium">
                      {row.passportCode} → {row.destinationCode}
                    </div>
                    <div className="text-muted-foreground text-xs">
                      visa type #{row.visaTypeId} · {row.changeKind} ·{" "}
                      {new Date(row.detectedAt).toISOString().slice(0, 10)}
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
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          decide(row.id, () =>
                            approveVisaProposal({
                              id: row.id,
                              source: "travelnow",
                            })
                          )
                        }
                      >
                        Use travelnow
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          decide(row.id, () =>
                            approveVisaProposal({
                              id: row.id,
                              source: "riedel",
                            })
                          )
                        }
                      >
                        Use Riedel
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          decide(row.id, () =>
                            rejectVisaProposal({ id: row.id })
                          )
                        }
                      >
                        Reject
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
