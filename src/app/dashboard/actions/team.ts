"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createInvites, type CreatedInvite } from "@/lib/auth/create-invites";
import { INVITE_ROLES, type InviteRole } from "@/lib/auth/onboarding";
import { emailSchema, toFieldErrors, type FieldErrors } from "@/lib/auth/schemas";
import { planFeatureMessage } from "@/lib/billing/plans";
import { actionContext } from "@/lib/dashboard/context";
import { canEditMember, type Role } from "@/lib/dashboard/permissions";
import { memberRoleSchema } from "@/lib/dashboard/schemas";
import { createClient } from "@/lib/supabase/server";

export type TeamActionResult = { error?: string; fieldErrors?: FieldErrors; invite?: CreatedInvite };

const inviteMemberSchema = emailSchema.extend({
  role: z.enum(INVITE_ROLES.map((r) => r.value) as [InviteRole, ...InviteRole[]]),
});

/** Look up the member being edited, scoped to the active workspace. */
async function targetMember(orgId: string, userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("org_members")
    .select("user_id, role")
    .eq("org_id", orgId)
    .eq("user_id", userId)
    .maybeSingle();
  return data ? { id: data.user_id, role: data.role as Role } : null;
}

export async function changeMemberRole(input: unknown): Promise<TeamActionResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;

  const parsed = memberRoleSchema.safeParse(input);
  if (!parsed.success) return { error: "That isn't a valid role." };

  const target = await targetMember(ctx.org.orgId, parsed.data.userId);
  if (!target) return { error: "That person isn't in this workspace." };
  if (!canEditMember({ id: ctx.user.id, role: ctx.org.role }, target)) {
    return { error: "You can't change this person's role." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("org_members")
    .update({ role: parsed.data.role })
    .eq("org_id", ctx.org.orgId)
    .eq("user_id", target.id)
    .select("user_id");
  if (error || !data?.length) {
    const notInPlan = planFeatureMessage(error);
    if (notInPlan) return { error: notInPlan };
    if (error) console.error("change role failed", error);
    return { error: "We couldn't change that role. Please try again." };
  }
  refresh();
  return {};
}

export async function removeMember(userId: string): Promise<TeamActionResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;
  if (!z.uuid().safeParse(userId).success) return { error: "That person isn't in this workspace." };

  const target = await targetMember(ctx.org.orgId, userId);
  if (!target) return { error: "That person isn't in this workspace." };
  if (!canEditMember({ id: ctx.user.id, role: ctx.org.role }, target)) {
    return { error: "You can't remove this person." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("org_members")
    .delete()
    .eq("org_id", ctx.org.orgId)
    .eq("user_id", target.id)
    .select("user_id");
  if (error || !data?.length) {
    if (error) console.error("remove member failed", error);
    return { error: "We couldn't remove that person. Please try again." };
  }
  refresh();
  return {};
}

export async function inviteMember(input: unknown): Promise<TeamActionResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;

  const parsed = inviteMemberSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };
  const { email, role } = parsed.data;

  if (email === ctx.user.email.toLowerCase()) return { fieldErrors: { email: "That's you! You're already in." } };

  const supabase = await createClient();
  const { data: members } = await supabase.rpc("org_directory", { p_org: ctx.org.orgId });
  if (members?.some((m) => m.email.toLowerCase() === email)) {
    return { fieldErrors: { email: "They're already in this workspace." } };
  }

  const result = await createInvites(ctx.org.orgId, ctx.user.id, [{ email, role }]);
  if ("error" in result) return { error: result.error };
  refresh();
  return { invite: result.invites[0] };
}

export async function revokeInvite(inviteId: string): Promise<TeamActionResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;
  if (!z.uuid().safeParse(inviteId).success) return { error: "That invitation doesn't exist." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("org_invitations")
    .delete()
    .eq("org_id", ctx.org.orgId)
    .eq("id", inviteId)
    .is("accepted_at", null)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("revoke invite failed", error);
    return { error: "That invitation doesn't exist or was already used." };
  }
  refresh();
  return {};
}
