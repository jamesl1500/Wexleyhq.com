"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { toFieldErrors, type FieldErrors } from "@/lib/auth/schemas";
import { actionContext } from "@/lib/dashboard/context";
import { DEFAULT_TIMING, rejectSchema, rejectionSendAt, type RejectionTiming } from "@/lib/dashboard/rejection";
import { CANDIDATE_STAGE_KINDS, moveSchema, noteSchema } from "@/lib/dashboard/schemas";
import { notifyApplicationsRejected, sendApplicationUpdate } from "@/lib/email/notify";
import { MAX_UPDATE } from "@/lib/replies";
import { createClient } from "@/lib/supabase/server";

export type ApplicationActionResult = { error?: string; fieldErrors?: FieldErrors };

/** The database arguments for a rejection's email timing. */
function rejectionTiming(timing: RejectionTiming | undefined) {
  const sendAt = rejectionSendAt(timing ?? DEFAULT_TIMING);
  return { p_visible_at: sendAt?.toISOString() ?? null, p_email: sendAt !== null };
}

/**
 * Move a candidate to another stage. Into a Rejected stage it also records the
 * reason and schedules the candidate's email (held until then, so it can be
 * undone by moving them back).
 */
export async function moveApplication(input: unknown): Promise<ApplicationActionResult> {
  const ctx = await actionContext("staff");
  if ("error" in ctx) return ctx;

  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return { error: "That isn't a valid move." };
  const { applicationId, stageId, reason, category, timing } = parsed.data;

  const supabase = await createClient();
  // One transaction in the database: stage change and audit event together, under RLS.
  // The rejection fields are ignored unless the stage is a Rejected stage.
  const { data, error } = await supabase.rpc("move_application", {
    p_application: applicationId,
    p_stage: stageId,
    p_reason: reason || null,
    p_category: category ?? null,
    ...rejectionTiming(timing),
  });
  if (error) {
    if (error.code === "P0002") return { error: "That candidate or stage no longer exists. Refresh and try again." };
    if (error.code === "42501") return { error: "You don't have permission to do that." };
    console.error("move_application failed", error);
    return { error: "We couldn't move that candidate. Please try again." };
  }
  const result = (data ?? {}) as { to_kind?: string; changed?: boolean };
  if (result.to_kind === "rejected" && result.changed) await notifyApplicationsRejected([applicationId]);
  refresh();
  return {};
}

export type RejectResult = ApplicationActionResult & { rejected?: number };

/** Reject several candidates at once, each into their own job's Rejected stage. */
export async function rejectApplications(input: unknown): Promise<RejectResult> {
  const ctx = await actionContext("staff");
  if ("error" in ctx) return ctx;

  const parsed = rejectSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };
  const { applicationIds, reason, category, timing } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reject_applications", {
    p_applications: [...new Set(applicationIds)],
    p_reason: reason || null,
    p_category: category,
    ...rejectionTiming(timing),
  });
  if (error) {
    if (error.code === "42501") return { error: "You don't have permission to do that." };
    console.error("reject_applications failed", error);
    return { error: "We couldn't reject those candidates. Please try again." };
  }
  const rejected = (data ?? []) as string[];
  if (rejected.length) await notifyApplicationsRejected(rejected);
  refresh();
  return { rejected: rejected.length };
}

const bulkMoveSchema = z
  .object({
    applicationIds: z.array(z.uuid()).min(1, "Choose at least one candidate").max(200, "Move at most 200 at a time"),
    /** An exact stage (one job's board) or a stage kind (across jobs). */
    stageId: z.uuid().optional(),
    kind: z.enum(CANDIDATE_STAGE_KINDS).exclude(["rejected"]).optional(),
  })
  .refine((v) => Boolean(v.stageId) !== Boolean(v.kind), "Choose a stage");

export type BulkMoveResult = ApplicationActionResult & { moved?: string[] };

/** Move several candidates at once. Rejecting goes through rejectApplications, which asks why. */
export async function moveApplications(input: unknown): Promise<BulkMoveResult> {
  const ctx = await actionContext("staff");
  if ("error" in ctx) return ctx;

  const parsed = bulkMoveSchema.safeParse(input);
  if (!parsed.success) return { error: "Choose candidates and a stage to move them to." };
  const { applicationIds, stageId, kind } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("bulk_move_applications", {
    p_applications: [...new Set(applicationIds)],
    p_stage: stageId ?? null,
    p_kind: kind ?? null,
  });
  if (error) {
    if (error.code === "22023") return { error: "Use Reject to reject candidates, so you can say why." };
    if (error.code === "42501") return { error: "You don't have permission to do that." };
    console.error("bulk_move_applications failed", error);
    return { error: "We couldn't move those candidates. Please try again." };
  }
  refresh();
  return { moved: (data ?? []) as string[] };
}

const updateSchema = z.object({
  applicationId: z.uuid(),
  message: z.string().trim().min(1, "Write a message first").max(MAX_UPDATE, "Use 1,000 characters or fewer"),
});

/** Email the candidate a short update, and keep a copy in the activity log. */
export async function sendCandidateUpdate(input: unknown): Promise<ApplicationActionResult> {
  const ctx = await actionContext("staff");
  if ("error" in ctx) return ctx;

  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };
  const { applicationId, message } = parsed.data;

  const supabase = await createClient();
  // The email is sent with the admin client, so check here, under RLS, that this is their candidate.
  const { data: app, error } = await supabase
    .from("applications")
    .select("id, withdrawn_at, pipeline_stages(kind)")
    .eq("org_id", ctx.org.orgId)
    .eq("id", applicationId)
    .maybeSingle();
  if (error) {
    console.error("candidate update lookup failed", error);
    return { error: "We couldn't send that. Please try again." };
  }
  if (!app) return { error: "That candidate no longer exists. Refresh and try again." };
  if (app.withdrawn_at) return { error: "They've withdrawn, so there's nothing to update them on." };
  if (app.pipeline_stages?.kind === "rejected") return { error: "They've been rejected. Move them to another stage first." };

  if (!(await sendApplicationUpdate(applicationId, message, ctx.user.id))) {
    return { error: "We couldn't send that. If you just sent the same message, it's already on its way." };
  }
  const { error: logError } = await supabase.from("application_events").insert({
    org_id: ctx.org.orgId,
    application_id: applicationId,
    actor_id: ctx.user.id,
    type: "candidate.update_sent",
    payload: { message },
  });
  // The email is already on its way; don't invite a second one.
  if (logError) console.error("log candidate update failed", logError);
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
