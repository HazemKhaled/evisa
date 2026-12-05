import { auth } from "@repo/auth/server";
import { redirect } from "next/navigation";

import { getPendingApprovals } from "@/actions/approvals";

import { ApprovalsClient } from "./approvals-client";

export default async function ApprovalsPage(): Promise<React.JSX.Element> {
  const { userId } = await auth();

  if (!userId) {
    redirect("/");
  }

  const pending = await getPendingApprovals();

  return (
    <div>
      <ApprovalsClient drafts={pending.drafts} revisions={pending.revisions} />
    </div>
  );
}
