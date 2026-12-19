"use server";

import { requireAdminAuth } from "@repo/auth/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { type ActionResult, handleActionError } from "@/lib/errors";
import { invalidatePublicVisaTypes } from "@/lib/public-site-cache";
import {
  approveProposal,
  getProposalCounts,
  listPendingProposals,
  ProposalConflictError,
  type ProposalDecisionResult,
  rejectProposal,
} from "@/lib/visa-proposals";

async function requireActor(): Promise<string> {
  const authCheck = await requireAdminAuth();
  if (!authCheck.success || !authCheck.userId) {
    throw new Error(authCheck.error ?? "Unauthorized");
  }
  return authCheck.userId;
}

export async function getPendingProposals(input: {
  destinationCode?: string;
  passportCode?: string;
  limit?: number;
}): Promise<Awaited<ReturnType<typeof listPendingProposals>>> {
  await requireActor();
  return listPendingProposals(input);
}

export async function getVisaProposalCounts(): Promise<
  Awaited<ReturnType<typeof getProposalCounts>>
> {
  await requireActor();
  return getProposalCounts();
}

export async function approveVisaProposal(input: {
  id: number;
  source: "travelnow" | "riedel";
  note?: string;
  expectedVersion: number;
}): Promise<ActionResult<ProposalDecisionResult>> {
  try {
    const actor = await requireActor();
    const result = await approveProposal({ ...input, actor });
    revalidatePath("/eligibility/proposals");
    revalidatePath("/eligibility");
    try {
      await invalidatePublicVisaTypes();
    } catch (error) {
      console.error("Failed to invalidate visa type cache:", error);
    }
    return { success: true, data: result };
  } catch (error) {
    if (error instanceof ProposalConflictError) {
      // The row moved under the reviewer. Say so in their words rather than as
      // a generic failure; the redirect re-renders the queue with new values.
      return { success: false, error: error.message };
    }
    return handleActionError(
      error,
      "Failed to approve the proposal"
    ) as ActionResult<ProposalDecisionResult>;
  }
}

export async function rejectVisaProposal(input: {
  id: number;
  note?: string;
  expectedVersion: number;
}): Promise<ActionResult<ProposalDecisionResult>> {
  try {
    const actor = await requireActor();
    const result = await rejectProposal({ ...input, actor });
    revalidatePath("/eligibility/proposals");
    return { success: true, data: result };
  } catch (error) {
    if (error instanceof ProposalConflictError) {
      return { success: false, error: error.message };
    }
    return handleActionError(
      error,
      "Failed to reject the proposal"
    ) as ActionResult<ProposalDecisionResult>;
  }
}

const QUEUE_PATH = "/eligibility/proposals";

/**
 * Form entry points for the review queue.
 *
 * The page is a server component, so a decision is a form post rather than an
 * onClick: these take the FormData, run the same action the queue screen always
 * ran, and redirect back with the outcome in the query string, where the server
 * renders it as a status line. No client state, no `router.refresh()` - the
 * actions already revalidate the path, and the redirect re-renders the page.
 */
export async function approveProposalForm(formData: FormData): Promise<void> {
  const id = Number(formData.get("id"));
  const source = String(formData.get("source") ?? "");
  const expectedVersion = Number(formData.get("version"));
  if (source !== "travelnow" && source !== "riedel") {
    redirect(`${QUEUE_PATH}?result=error&message=Unknown+source`);
  }

  const result = await approveVisaProposal({ id, source, expectedVersion });
  if (!result.success) {
    redirect(
      `${QUEUE_PATH}?result=error&message=${encodeURIComponent(
        result.error ?? "Failed to approve the proposal"
      )}`
    );
  }
  redirect(`${QUEUE_PATH}?result=approved&source=${source}&id=${id}`);
}

export async function rejectProposalForm(formData: FormData): Promise<void> {
  const id = Number(formData.get("id"));
  const expectedVersion = Number(formData.get("version"));

  const result = await rejectVisaProposal({ id, expectedVersion });
  if (!result.success) {
    redirect(
      `${QUEUE_PATH}?result=error&message=${encodeURIComponent(
        result.error ?? "Failed to reject the proposal"
      )}`
    );
  }
  redirect(`${QUEUE_PATH}?result=rejected&id=${id}`);
}
