"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { toFieldErrors, type FieldErrors } from "@/lib/auth/schemas";
import { getMemberships } from "@/lib/auth/session";
import { ACTIVE_ORG_COOKIE, actionContext } from "@/lib/dashboard/context";
import { orgSettingsSchema } from "@/lib/dashboard/schemas";
import { createClient } from "@/lib/supabase/server";

export type WorkspaceActionResult = { error?: string; fieldErrors?: FieldErrors; saved?: boolean };

/** Switch the dashboard to another workspace the user belongs to. */
export async function switchWorkspace(orgId: string): Promise<void> {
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
  redirect("/dashboard");
}

export async function updateWorkspace(input: unknown): Promise<WorkspaceActionResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;

  const parsed = orgSettingsSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .update({ name: parsed.data.name })
    .eq("id", ctx.org.orgId)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("update workspace failed", error);
    return { error: "We couldn't save your changes. Please try again." };
  }
  refresh();
  return { saved: true };
}
