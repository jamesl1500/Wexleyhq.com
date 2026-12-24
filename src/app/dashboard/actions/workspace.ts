"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { toFieldErrors, type FieldErrors } from "@/lib/auth/schemas";
import { safeNext } from "@/lib/auth/redirects";
import { getMemberships } from "@/lib/auth/session";
import { ACTIVE_ORG_COOKIE, actionContext } from "@/lib/dashboard/context";
import { DEFAULT_REJECTION_MESSAGE } from "@/lib/dashboard/rejection";
import { profileSettingsSchema, readBranding, workspaceSettingsSchema } from "@/lib/dashboard/settings";
import { createClient } from "@/lib/supabase/server";

export type WorkspaceActionResult = { error?: string; fieldErrors?: FieldErrors; saved?: boolean };

/**
 * Switch the dashboard to another workspace the user belongs to, then open
 * `next` (a dashboard path, such as a job's board) or the dashboard home.
 */
export async function switchWorkspace(orgId: string, next?: string): Promise<void> {
  const target = safeNext(next, "/dashboard");
  const destination = target === "/dashboard" || target.startsWith("/dashboard/") || target.startsWith("/dashboard?") ? target : "/dashboard";
  if (!z.uuid().safeParse(orgId).success) redirect("/dashboard");
  const memberships = await getMemberships();
  if (memberships.some((m) => m.orgId === orgId)) {
    (await cookies()).set(ACTIVE_ORG_COOKIE, orgId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  redirect(destination);
}

/** Workspace details, careers page branding and hiring defaults. Admins only. */
export async function updateWorkspaceSettings(input: unknown): Promise<WorkspaceActionResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;

  const parsed = workspaceSettingsSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };
  const v = parsed.data;

  const supabase = await createClient();
  // The logo and cover photo are set on their own (actions/branding.ts); keep them.
  const { data: current } = await supabase.from("organizations").select("branding").eq("id", ctx.org.orgId).maybeSingle();
  const images = readBranding(current?.branding, ctx.org.orgId);
  // Only name, branding and settings are writable by admins (column grants); plan and slug aren't.
  const { data, error } = await supabase
    .from("organizations")
    .update({
      name: v.name,
      branding: { accent: v.accent, intro: v.intro, website: v.website, logo_path: images.logoPath, cover_path: images.coverPath },
      settings: {
        show_salary: v.showSalary,
        show_response_record: v.showResponseRecord,
        default_interview_minutes: v.defaultInterviewMinutes,
        // Kept empty while it's the default, so improvements to the default reach everyone.
        rejection_message: v.rejectionMessage && v.rejectionMessage !== DEFAULT_REJECTION_MESSAGE ? v.rejectionMessage : null,
      },
    })
    .eq("id", ctx.org.orgId)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("update workspace failed", error);
    return { error: "We couldn't save your changes. Please try again." };
  }
  refresh();
  return { saved: true };
}

/** Your own name and role, shown to teammates. Any member. */
export async function updateProfile(input: unknown): Promise<WorkspaceActionResult> {
  const ctx = await actionContext("member");
  if ("error" in ctx) return ctx;

  const parsed = profileSettingsSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const [{ error: profileError }, { error: metaError }] = await Promise.all([
    supabase.from("profiles").update({ full_name: parsed.data.fullName }).eq("id", ctx.user.id),
    supabase.auth.updateUser({ data: { full_name: parsed.data.fullName, hiring_role: parsed.data.hiringRole } }),
  ]);
  if (profileError || metaError) {
    console.error("update profile failed", profileError ?? metaError);
    return { error: "We couldn't save your profile. Please try again." };
  }
  refresh();
  return { saved: true };
}

/** Leave the active workspace. Owners can't (they'd orphan it). */
export async function leaveWorkspace(): Promise<WorkspaceActionResult> {
  const ctx = await actionContext("member");
  if ("error" in ctx) return ctx;
  if (ctx.org.role === "owner") return { error: "Owners can't leave their workspace." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_organization", { p_org: ctx.org.orgId });
  if (error) {
    if (error.code === "42501") return { error: "Owners can't leave their workspace." };
    if (error.code === "P0002") return { error: "You're no longer a member of this workspace." };
    console.error("leave workspace failed", error);
    return { error: "We couldn't remove you. Please try again." };
  }
  (await cookies()).delete(ACTIVE_ORG_COOKIE);
  redirect(ctx.memberships.length > 1 ? "/dashboard" : "/onboarding");
}
