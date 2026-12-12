"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { cancelWorkspaceBilling } from "@/lib/billing/cancel";
import { ACTIVE_ORG_COOKIE, actionContext } from "@/lib/dashboard/context";
import { site } from "@/lib/marketing/site";
import { drainFileDeletions } from "@/lib/storage/deletions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type DeletionResult = { error?: string };

/** Everything this workspace holds on one candidate, for every job they applied to. Admins only. */
export async function deleteCandidate(candidateId: string): Promise<DeletionResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;
  if (!z.uuid().safeParse(candidateId).success) return { error: "We couldn't find that candidate." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_candidate", { p_org: ctx.org.orgId, p_candidate: candidateId });
  if (error) {
    if (error.code === "P0002") return { error: "We couldn't find that candidate. They may already be deleted." };
    if (error.code === "42501") return { error: "You don't have permission to do that." };
    console.error("delete candidate failed", error);
    return { error: "We couldn't delete this candidate. Please try again." };
  }
  after(() => drainFileDeletions());
  redirect("/dashboard/candidates");
}

/**
 * Delete a workspace and everything in it. Owner only, and only the workspace
 * the page was showing: another tab may have switched to a different one.
 * Billing ends first; if Stripe can't confirm that, nothing is deleted.
 */
export async function deleteWorkspace(orgId: string, typedName: string): Promise<DeletionResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;
  if (ctx.org.role !== "owner") return { error: "Only the owner can delete a workspace." };
  if (ctx.org.orgId !== orgId) return { error: "You've switched to another workspace. Refresh the page and try again." };
  if (String(typedName).trim().toLowerCase() !== ctx.org.orgName.trim().toLowerCase()) {
    return { error: "That doesn't match the workspace's name." };
  }

  try {
    await cancelWorkspaceBilling(orgId);
  } catch (error) {
    console.error("delete workspace: cancelling billing failed", error);
    return { error: `We couldn't cancel the subscription, so nothing was deleted. Please try again, or email ${site.email}.` };
  }

  const { error } = await createAdminClient().rpc("delete_organization", { p_org: orgId, p_owner: ctx.user.id });
  if (error) {
    if (error.code === "42501") return { error: "Only the owner can delete a workspace." };
    console.error("delete workspace failed", error);
    return { error: `We couldn't delete the workspace. Any paid plan is already cancelled. Please try again, or email ${site.email}.` };
  }

  after(() => drainFileDeletions());
  (await cookies()).delete(ACTIVE_ORG_COOKIE);
  redirect(ctx.memberships.length > 1 ? "/dashboard" : "/onboarding");
}
