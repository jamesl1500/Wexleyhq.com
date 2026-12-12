"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { toFieldErrors, type FieldErrors } from "@/lib/auth/schemas";
import { actionContext } from "@/lib/dashboard/context";
import { saveViewSchema } from "@/lib/dashboard/views";
import { createClient } from "@/lib/supabase/server";

export type ViewActionResult = { error?: string; fieldErrors?: FieldErrors; id?: string };

/** Save the candidates list's current filters under a name. Staff only. */
export async function saveView(input: unknown): Promise<ViewActionResult> {
  const ctx = await actionContext("staff");
  if ("error" in ctx) return ctx;

  const parsed = saveViewSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };
  const { name, shared, filters } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("saved_views")
    .insert({ org_id: ctx.org.orgId, user_id: ctx.user.id, name, shared, filters })
    .select("id")
    .single();
  if (error || !data) {
    if (error?.code === "54000") return { error: "You can save up to 30 views. Delete one to make room." };
    if (error?.code === "42501") return { error: "You don't have permission to do that." };
    console.error("save view failed", error);
    return { error: "We couldn't save that view. Please try again." };
  }
  refresh();
  return { id: data.id };
}

/** Delete one of your views (admins can also delete shared ones; RLS decides). */
export async function deleteView(viewId: string): Promise<ViewActionResult> {
  const ctx = await actionContext("staff");
  if ("error" in ctx) return ctx;
  if (!z.uuid().safeParse(viewId).success) return { error: "That view doesn't exist." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("saved_views").delete().eq("org_id", ctx.org.orgId).eq("id", viewId).select("id");
  if (error) {
    console.error("delete view failed", error);
    return { error: "We couldn't delete that view. Please try again." };
  }
  if (!data?.length) return { error: "You can only delete your own views." };
  refresh();
  return {};
}
