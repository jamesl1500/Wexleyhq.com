"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { validateAnswers } from "@/lib/apply/answers";
import { editApplicationRequest } from "@/lib/apply/contracts";
import { appOrigin } from "@/lib/auth/create-invites";
import { authErrorMessage } from "@/lib/auth/errors";
import { emailSchema, toFieldErrors, type FieldErrors } from "@/lib/auth/schemas";
import { notifyApplicationWithdrawn, notifyDeletionRequested, notifyInterviewResponse, notifySlotPicked } from "@/lib/email/notify";
import { canEdit } from "@/lib/portal/model";
import { portalApplicationPath, portalNext } from "@/lib/portal/paths";
import { getPortalApplication } from "@/lib/portal/queries";
import { createClient } from "@/lib/supabase/server";

export type PortalResult = { error?: string; fieldErrors?: FieldErrors; sentTo?: string; slotTaken?: boolean };

/** fieldErrors are keyed by standard field name; answerErrors by question id. */
export type EditResult = { error?: string; fieldErrors?: FieldErrors; answerErrors?: Record<string, string> };

const RATE_LIMITS = new Set(["over_email_send_rate_limit", "over_request_rate_limit"]);

/**
 * Email a sign-in link. Creates the account the first time: a candidate has
 * one only to prove they own the email they applied with.
 */
export async function sendCandidateLink(input: unknown, next?: string | null): Promise<PortalResult> {
  const parsed = emailSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      shouldCreateUser: true,
      // Only used for new accounts: lets the auth email template speak to candidates.
      data: { account_type: "candidate" },
      emailRedirectTo: `${await appOrigin()}/auth/confirm?next=${encodeURIComponent(portalNext(next))}`,
    },
  });
  if (error) {
    if (RATE_LIMITS.has(error.code ?? "")) return { error: authErrorMessage(error) };
    console.error("candidate sign-in link failed", error);
    return { error: "We couldn't send a sign-in link. Please try again." };
  }
  return { sentTo: parsed.data.email };
}

const respondSchema = z
  .object({
    interviewId: z.uuid(),
    response: z.enum(["confirmed", "reschedule_requested"]),
    note: z.string().trim().max(1000, "Use 1,000 characters or fewer").default(""),
  })
  .refine((v) => v.response === "confirmed" || v.note.length > 0, {
    path: ["note"],
    message: "Tell the team which days and times work for you",
  });

export async function respondToInterview(input: unknown): Promise<PortalResult> {
  const parsed = respondSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };
  const { interviewId, response, note } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_respond_interview", {
    p_interview: interviewId,
    p_response: response,
    p_note: note || null,
  });
  if (error) return { error: portalError(error, "We couldn't send your response. Please try again.") };

  after(() => notifyInterviewResponse(interviewId));
  refresh();
  return {};
}

const pickSchema = z.object({ interviewId: z.uuid(), slot: z.iso.datetime({ offset: true }) });

/** Take one of the offered interview times. */
export async function pickInterviewSlot(input: unknown): Promise<PortalResult> {
  const parsed = pickSchema.safeParse(input);
  if (!parsed.success) return { error: "Choose one of the times." };
  const { interviewId, slot } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_pick_slot", { p_interview: interviewId, p_slot: new Date(slot).toISOString() });
  if (error) {
    if (error.code === "55000" && error.hint === "slot_taken") {
      refresh();
      return { error: "Sorry, that time was just taken. Please choose another.", slotTaken: true };
    }
    if (error.code === "55000" && error.hint === "already_scheduled") {
      refresh();
      return { error: "A time is already set for this interview." };
    }
    return { error: portalError(error, "We couldn't book that time. Please try again.") };
  }

  after(() => notifySlotPicked(interviewId));
  refresh();
  return {};
}

const withdrawSchema = z.object({
  applicationId: z.uuid(),
  reason: z.string().trim().max(1000, "Use 1,000 characters or fewer").default(""),
});

export async function withdrawApplication(input: unknown): Promise<PortalResult> {
  const parsed = withdrawSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };
  const { applicationId, reason } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_withdraw", { p_application: applicationId, p_reason: reason || null });
  if (error) return { error: portalError(error, "We couldn't withdraw your application. Please try again.") };

  after(() => notifyApplicationWithdrawn(applicationId));
  refresh();
  return {};
}

/** Ask the company behind an application to delete everything it holds on the candidate. */
export async function requestDataDeletion(applicationId: string): Promise<PortalResult> {
  if (!z.uuid().safeParse(applicationId).success) return { error: "We couldn't find that application." };

  const supabase = await createClient();
  const { data: isNew, error } = await supabase.rpc("portal_request_deletion", { p_application: applicationId });
  if (error) return { error: portalError(error, "We couldn't send your request. Please try again.") };

  if (isNew) after(() => notifyDeletionRequested(applicationId));
  refresh();
  return {};
}

/** Say yes or no to hearing about other roles at the company behind an application. */
export async function setFutureRoles(applicationId: string, open: boolean): Promise<PortalResult> {
  if (!z.uuid().safeParse(applicationId).success || typeof open !== "boolean") return { error: "We couldn't find that application." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_set_future_roles", { p_application: applicationId, p_open: open });
  if (error) {
    if (error.hint === "not_offered") return { error: "This isn't available for this application." };
    return { error: portalError(error, "We couldn't save that. Please try again.") };
  }
  refresh();
  return {};
}

/**
 * Save changes to an application. Answers are checked against the job's questions
 * here, with the same rules as applying; the database function re-checks the basics
 * and refuses closed or withdrawn applications. On success, back to the application.
 */
export async function updateApplication(input: unknown): Promise<EditResult> {
  const parsed = editApplicationRequest.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = editFieldErrors(parsed.error.issues);
    return Object.keys(fieldErrors).length
      ? { fieldErrors }
      : { error: "Something went wrong. Refresh the page and try again." };
  }
  const { applicationId, fields, answers } = parsed.data;

  const app = await getPortalApplication(applicationId);
  if (!app) return { error: "We couldn't find that application. It may have been removed by the hiring team." };
  if (!canEdit(app.status)) {
    return { error: app.status === "withdrawn" ? "You've withdrawn this application." : "This application is already closed." };
  }

  const checked = validateAnswers(app.job.questions, answers);
  if (!checked.ok) return { answerErrors: checked.errors };

  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_update_application", {
    p_application: applicationId,
    p_full_name: fields.full_name,
    p_phone: fields.phone,
    p_location: fields.location,
    p_links: linksFrom(fields),
    p_answers: checked.answers,
  });
  if (error) {
    // The form ran the same checks, so this is a stale page (the job's questions changed, say).
    if (error.code === "22023") return { error: "Some details need attention. Refresh the page and try again." };
    return { error: portalError(error, "We couldn't save your changes. Please try again.") };
  }

  redirect(`${portalApplicationPath(applicationId)}?saved=1`);
}

/** Name the standard fields that failed, so the form can mark each one. */
function editFieldErrors(issues: { path: PropertyKey[]; message: string }[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const [scope, key] = issue.path;
    if (scope === "fields" && typeof key === "string") errors[key] ??= issue.message;
  }
  return errors;
}

/** The candidates.links shape: { linkedin, github, portfolio }, filled ones only. */
function linksFrom(fields: Record<"linkedin_url" | "github_url" | "portfolio_url", string | null>): Record<string, string> {
  const links: Record<string, string> = {};
  for (const key of ["linkedin", "github", "portfolio"] as const) {
    const value = fields[`${key}_url`];
    if (value) links[key] = value;
  }
  return links;
}

export async function signOutCandidate() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/candidate/sign-in");
}

function portalError(error: { code?: string; message: string; hint?: string }, fallback: string): string {
  switch (error.code) {
    case "42501":
      return "Your session has ended. Sign in again to continue.";
    case "P0002":
      return "We couldn't find that. It may have been removed by the hiring team.";
    case "55000":
      if (/withdrawn/i.test(error.message)) return "You've withdrawn this application.";
      if (/offered times/i.test(error.message)) return "Choose one of the offered times, or ask for others.";
      if (/started/i.test(error.message)) return "This interview has already started, so it can't be changed here. Reply to the interview email instead.";
      return "This application is already closed.";
    default:
      console.error("portal action failed", error);
      return fallback;
  }
}
