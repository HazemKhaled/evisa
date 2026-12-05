import { auth } from "@repo/auth/server";
import { redirect } from "next/navigation";

import { getPendingApprovals } from "@/actions/approvals";

import { ApprovalsClient } from "./approvals-client";

export default async function ApprovalsPage(): Promise<React.JSX.Element> {
  let userId: string | null | undefined;
  try {
    ({ userId } = await auth());
  } catch (error) {
    console.error("Approvals auth failed", error);
    return (
      <div className="space-y-2">
        <h2 className="text-2xl font-bold">Approvals unavailable</h2>
        <p className="text-muted-foreground text-sm">
          Clerk server auth failed in this environment. On Cloudflare Previews,
          set Preview Base secrets (<code>CLERK_SECRET_KEY</code>,{" "}
          <code>DATABASE_URL</code>) then redeploy. Health probe:{" "}
          <code>/api/health</code>.
        </p>
      </div>
    );
  }

  if (!userId) {
    redirect("/");
  }

  try {
    const pending = await getPendingApprovals();
    return (
      <div>
        <ApprovalsClient
          drafts={pending.drafts}
          revisions={pending.revisions}
        />
      </div>
    );
  } catch (error) {
    console.error("Approvals data failed", error);
    return (
      <div className="space-y-2">
        <h2 className="text-2xl font-bold">Approvals unavailable</h2>
        <p className="text-muted-foreground text-sm">
          Could not load the approval queue (often a missing{" "}
          <code>DATABASE_URL</code> on Preview). Check <code>/api/health</code>.
        </p>
      </div>
    );
  }
}
