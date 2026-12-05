"use client";

import { Button, toast } from "@repo/ui";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  approveDraft,
  approveRevision,
  type PendingDraftItem,
  type PendingRevisionItem,
  rejectDraft,
  rejectRevision,
} from "@/actions/approvals";

interface ApprovalsClientProps {
  drafts: PendingDraftItem[];
  revisions: PendingRevisionItem[];
}

export function ApprovalsClient({
  drafts,
  revisions,
}: ApprovalsClientProps): React.JSX.Element {
  const router = useRouter();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const run = async (
    key: string,
    action: () => Promise<{ success: boolean; error?: string }>
  ): Promise<void> => {
    setBusyKey(key);
    const result = await action();
    if (!result.success) {
      toast.error(result.error ?? "Action failed");
    } else {
      toast.success("Done");
      router.refresh();
    }
    setBusyKey(null);
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Approvals</h2>
        <p className="text-muted-foreground">
          Review MCP drafts and proposed changes to published posts. Only
          signed-in humans can approve or publish.
        </p>
      </div>

      <section className="space-y-4">
        <h3 className="text-xl font-semibold">Pending drafts</h3>
        {drafts.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No unpublished drafts.
          </p>
        ) : (
          <ul className="space-y-3">
            {drafts.map(draft => (
              <li
                key={`draft-${draft.id}`}
                className="border-border flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="font-medium">
                    {draft.title ?? draft.slug}{" "}
                    <span className="text-muted-foreground font-mono text-xs">
                      #{draft.id}
                    </span>
                  </div>
                  <div className="text-muted-foreground text-sm">
                    slug: {draft.slug} · author: {draft.author} ·{" "}
                    {format(new Date(draft.publishedAt), "MMM dd, yyyy")}
                  </div>
                  <a
                    className="text-primary text-sm underline"
                    href={`/blog-posts?search=${encodeURIComponent(draft.slug)}`}
                  >
                    Open in Blog Posts
                  </a>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={busyKey === `draft-approve-${draft.id}`}
                    onClick={() =>
                      run(`draft-approve-${draft.id}`, () =>
                        approveDraft(draft.id)
                      )
                    }
                  >
                    Approve & publish
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busyKey === `draft-reject-${draft.id}`}
                    onClick={() =>
                      run(`draft-reject-${draft.id}`, () =>
                        rejectDraft(draft.id)
                      )
                    }
                  >
                    Reject
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4">
        <h3 className="text-xl font-semibold">Pending revisions</h3>
        {revisions.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No pending revisions on published posts.
          </p>
        ) : (
          <ul className="space-y-4">
            {revisions.map(rev => (
              <li
                key={`rev-${rev.id}`}
                className="border-border space-y-3 rounded-lg border p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="font-medium">
                      {rev.slug}{" "}
                      <span className="text-muted-foreground font-mono text-xs">
                        post #{rev.postId} · rev #{rev.id}
                      </span>
                    </div>
                    <div className="text-muted-foreground text-sm">
                      locale: {rev.locale ?? "post-level"} · machine:{" "}
                      {rev.authorMachineId} ·{" "}
                      {format(new Date(rev.createdAt), "MMM dd, yyyy HH:mm")}
                    </div>
                    {rev.reason ? (
                      <p className="mt-1 text-sm">Reason: {rev.reason}</p>
                    ) : null}
                    <a
                      className="text-primary text-sm underline"
                      href={`https://www.gettravelvisa.com/en/blog/${rev.slug}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Preview live article
                    </a>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={busyKey === `rev-approve-${rev.id}`}
                      onClick={() =>
                        run(`rev-approve-${rev.id}`, () =>
                          approveRevision(rev.id)
                        )
                      }
                    >
                      Approve & apply
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyKey === `rev-reject-${rev.id}`}
                      onClick={() =>
                        run(`rev-reject-${rev.id}`, () =>
                          rejectRevision(rev.id)
                        )
                      }
                    >
                      Reject
                    </Button>
                  </div>
                </div>
                <div className="bg-muted/40 space-y-2 rounded-md p-3 text-sm">
                  <div className="font-medium">Diff</div>
                  {Object.entries(rev.fieldDiffs).map(([field, diff]) => (
                    <div key={field} className="grid gap-1 sm:grid-cols-2">
                      <div>
                        <span className="text-muted-foreground">
                          {field} before:
                        </span>
                        <pre className="bg-background mt-1 max-h-40 overflow-auto rounded border p-2 text-xs whitespace-pre-wrap">
                          {stringifyDiff(diff.before)}
                        </pre>
                      </div>
                      <div>
                        <span className="text-muted-foreground">
                          {field} after:
                        </span>
                        <pre className="bg-background mt-1 max-h-40 overflow-auto rounded border p-2 text-xs whitespace-pre-wrap">
                          {stringifyDiff(diff.after)}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function stringifyDiff(value: unknown): string {
  if (value == null) return "—";
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
}
