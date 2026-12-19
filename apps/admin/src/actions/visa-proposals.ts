"use server";

import { requireAdminAuth } from "@repo/auth/server";
import { revalidatePath } from "next/cache";

import { type ActionResult, handleActionError } from "@/lib/errors";
import { invalidatePublicVisaTypes } from "@/lib/public-site-cache";
import {
  approveProposal,
  getProposalCounts,
  listPendingProposals,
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
    return handleActionError(
      error,
      "Failed to approve the proposal"
    ) as ActionResult<ProposalDecisionResult>;
  }
}

export async function rejectVisaProposal(input: {
  id: number;
  note?: string;
}): Promise<ActionResult<ProposalDecisionResult>> {
  try {
    const actor = await requireActor();
    const result = await rejectProposal({ ...input, actor });
    revalidatePath("/eligibility/proposals");
    return { success: true, data: result };
  } catch (error) {
    return handleActionError(
      error,
      "Failed to reject the proposal"
    ) as ActionResult<ProposalDecisionResult>;
  }
}
