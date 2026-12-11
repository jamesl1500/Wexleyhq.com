"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { toFieldErrors, type FieldErrors } from "@/lib/auth/schemas";
import { actionContext } from "@/lib/dashboard/context";
import { moveSchema, noteSchema } from "@/lib/dashboard/schemas";
import { createClient } from "@/lib/supabase/server";

export type ApplicationActionResult = { error?: string; fieldErrors?: FieldErrors };

/** Move a candidate to another stage (or reject them, with an optional reason). */
export async function moveApplication(input: unknown): Promise<ApplicationActionResult> {
  const ctx = await actionContext("staff");
  if ("error" in ctx) return ctx;

  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return { error: "That isn't a valid move." };

  const supabase = await createClient();
  // One transaction in the database: stage change and audit event together, under RLS.
  const { error } = await supabase.rpc("move_application", {
    p_application: parsed.data.applicationId,
    p_stage: parsed.data.stageId,
    p_reason: parsed.data.reason || null,
  });
  if (error) {
    if (error.code === "P0002") return { error: "That candidate or stage no longer exists. Refresh and try again." };
    if (error.code === "42501") return { error: "You don't have permission to do that." };
    console.error("move_application failed", error);
    return { error: "We couldn't move that candidate. Please try again." };
  }
  refresh();
  return {};
}

export async function addNote(input: unknown): Promise<ApplicationActionResult> {
  // Interviewers may note applications they're assigned to; RLS decides.
  const ctx = await actionContext("member");
  if ("error" in ctx) return ctx;

  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.from("notes").insert({
    org_id: ctx.org.orgId,
    application_id: parsed.data.applicationId,
    author_id: ctx.user.id,
    body: parsed.data.body,
  });
  if (error) {
    if (error.code === "42501" || error.code === "23503") return { error: "You can't add notes to this application." };
    console.error("add note failed", error);
    return { error: "We couldn't save your note. Please try again." };
  }
  refresh();
  return {};
}

export async function deleteNote(noteId: string): Promise<ApplicationActionResult> {
  const ctx = await actionContext("member");
  if ("error" in ctx) return ctx;
  if (!z.uuid().safeParse(noteId).success) return { error: "That note doesn't exist." };

  const supabase = await createClient();
  // RLS: authors delete their own notes, admins delete any.
  const { data, error } = await supabase.from("notes").delete().eq("org_id", ctx.org.orgId).eq("id", noteId).select("id");
  if (error) {
    console.error("delete note failed", error);
    return { error: "We couldn't delete that note. Please try again." };
  }
  if (!data?.length) return { error: "You can only delete your own notes." };
  refresh();
  return {};
}
