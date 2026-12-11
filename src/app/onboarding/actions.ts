"use server";

import { redirect } from "next/navigation";
import { createInvites, type CreatedInvite } from "@/lib/auth/create-invites";
import { slugProblem, type InviteRole } from "@/lib/auth/onboarding";
import { inviteSchema, profileSchema, toFieldErrors, workspaceSchema, type FieldErrors } from "@/lib/auth/schemas";
import { getCurrentUser, getMemberships } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type StepResult = { error?: string; fieldErrors?: FieldErrors };

async function userOrLogin(returnTo: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  return user;
}

// ---------------------------------------------------------------------------
// Step 1: about you
// ---------------------------------------------------------------------------

export async function saveProfile(input: unknown): Promise<StepResult> {
  const user = await userOrLogin("/onboarding");
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const [{ error: profileError }, { error: metaError }] = await Promise.all([
    supabase.from("profiles").update({ full_name: parsed.data.fullName }).eq("id", user.id),
    supabase.auth.updateUser({
      data: {
        full_name: parsed.data.fullName,
        hiring_role: parsed.data.hiringRole,
        hiring_plan: parsed.data.hiringPlan || null,
      },
    }),
  ]);
  if (profileError || metaError) {
    console.error("onboarding profile save failed", profileError ?? metaError);
    return { error: "We couldn't save that. Please try again." };
  }

  redirect("/onboarding/workspace");
}

// ---------------------------------------------------------------------------
// Step 2: workspace
// ---------------------------------------------------------------------------

export async function checkSlug(slug: string): Promise<{ available: boolean; message?: string }> {
  // Signed-in users only, so the slug list can't be enumerated anonymously.
  if (!(await getCurrentUser())) return { available: false, message: "Please sign in again." };
  const normalized = String(slug).trim().toLowerCase();
  const problem = slugProblem(normalized);
  if (problem) return { available: false, message: problem };
  const { data } = await createAdminClient().from("organizations").select("id").eq("slug", normalized).maybeSingle();
  return data ? { available: false, message: "That address is taken. Try another." } : { available: true };
}

export async function createWorkspace(input: unknown): Promise<StepResult> {
  await userOrLogin("/onboarding/workspace");
  const parsed = workspaceSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  // One workspace per onboarding: if they already own one, move on.
  if ((await getMemberships()).some((m) => m.role === "owner")) redirect("/onboarding/team");

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_organization", { p_name: parsed.data.name, p_slug: parsed.data.slug });
  if (error) {
    if (error.code === "23505") return { fieldErrors: { slug: "That address was just taken. Try another." } };
    console.error("create_organization failed", error);
    return { error: "We couldn't create your workspace. Please try again." };
  }

  redirect("/onboarding/team");
}

// ---------------------------------------------------------------------------
// Step 3: invite your team
// ---------------------------------------------------------------------------

export type InviteResult = StepResult & { invites?: CreatedInvite[] };

export async function inviteTeam(input: unknown): Promise<InviteResult> {
  const user = await userOrLogin("/onboarding/team");
  // The workspace created in step 2: onboarding allows one owned workspace.
  // (Admins of other workspaces invite people from the dashboard instead.)
  const org = (await getMemberships()).find((m) => m.role === "owner");
  if (!org) redirect("/onboarding/workspace");

  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const selfIndex = parsed.data.invites.findIndex((r) => r.email === user.email.toLowerCase());
  if (selfIndex >= 0) return { fieldErrors: { [`invites.${selfIndex}.email`]: "That's you! You're already in." } };

  const rows = parsed.data.invites
    .filter((r) => r.email)
    .map((r) => ({ email: r.email, role: r.role as InviteRole }));

  const result = await createInvites(org.orgId, user.id, rows);
  return "error" in result ? { error: result.error } : { invites: result.invites };
}
