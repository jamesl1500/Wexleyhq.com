"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { toFieldErrors, type FieldErrors } from "@/lib/auth/schemas";
import { planFeatureMessage } from "@/lib/billing/plans";
import { actionContext } from "@/lib/dashboard/context";
import { interviewSchema, scorecardSchema, slotOfferSchema, timeZoneSchema } from "@/lib/dashboard/schemas";
import { loadInterview, notifyInterviewCancelled, notifyInterviewScheduled, notifySlotsOffered } from "@/lib/email/notify";
import { createClient } from "@/lib/supabase/server";

export type InterviewActionResult = { error?: string; fieldErrors?: FieldErrors; id?: string };

/** Schedule an interview. The interview and its audit event are written together, under RLS. */
export async function scheduleInterview(input: unknown): Promise<InterviewActionResult> {
  const ctx = await actionContext("staff");
  if ("error" in ctx) return ctx;

  const parsed = interviewSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("schedule_interview", {
    p_application: v.applicationId,
    p_title: v.title,
    p_scheduled_at: v.scheduledAt,
    p_duration: v.durationMinutes,
    p_interviewers: v.interviewerIds,
    p_meeting_url: v.meetingUrl,
  });
  if (error) {
    if (error.code === "P0002") return { error: "That candidate no longer exists. Refresh and try again." };
    if (error.code === "23514") return { fieldErrors: { interviewerIds: "Everyone on the panel must be on your team" } };
    if (error.code === "42501") return { error: "You don't have permission to do that." };
    console.error("schedule_interview failed", error);
    return { error: "We couldn't schedule that interview. Please try again." };
  }
  if (data) {
    const interviewId = data;
    after(() =>
      notifyInterviewScheduled(interviewId, { timeZone: v.timeZone, notifyCandidate: v.notifyCandidate, schedulerId: ctx.user.id }),
    );
  }
  refresh();
  return { id: data ?? undefined };
}

/**
 * Offer the candidate a few times instead of setting one. They pick in the
 * portal; the panel's calendar invites go out once they do.
 */
export async function offerInterviewSlots(input: unknown): Promise<InterviewActionResult> {
  const ctx = await actionContext("staff");
  if ("error" in ctx) return ctx;

  const parsed = slotOfferSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("offer_interview_slots", {
    p_application: v.applicationId,
    p_title: v.title,
    p_slots: v.slots.map((s) => new Date(s).toISOString()),
    p_duration: v.durationMinutes,
    p_interviewers: v.interviewerIds,
    p_meeting_url: v.meetingUrl,
    p_time_zone: v.timeZone,
  });
  if (error) {
    if (error.code === "P0002") return { error: "That candidate no longer exists. Refresh and try again." };
    if (error.code === "23514") return { fieldErrors: { interviewerIds: "Everyone on the panel must be on your team" } };
    if (error.code === "22023") return { fieldErrors: { slots: error.message } };
    if (error.code === "42501") return { error: "You don't have permission to do that." };
    console.error("offer_interview_slots failed", error);
    return { error: "We couldn't send those times. Please try again." };
  }
  if (data) {
    const interviewId = data;
    after(() => notifySlotsOffered(interviewId, { timeZone: v.timeZone, schedulerId: ctx.user.id }));
  }
  refresh();
  return { id: data ?? undefined };
}

export async function cancelInterview(interviewId: string, timeZone?: string): Promise<InterviewActionResult> {
  const ctx = await actionContext("staff");
  if ("error" in ctx) return ctx;
  if (!z.uuid().safeParse(interviewId).success) return { error: "That interview doesn't exist." };

  // Cancelling deletes the interview, so read what the emails need first. Nothing
  // is sent unless the cancel below (which checks permissions) succeeds.
  const snapshot = await loadInterview(interviewId);
  if (snapshot && snapshot.orgId !== ctx.org.orgId) return { error: "That interview doesn't exist." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_interview", { p_interview: interviewId });
  if (error) {
    if (error.code === "P0002") return { error: "That interview was already cancelled." };
    console.error("cancel_interview failed", error);
    return { error: "We couldn't cancel that interview. Please try again." };
  }
  if (snapshot && snapshot.start.getTime() > Date.now()) {
    const zone = timeZoneSchema.parse(timeZone);
    after(() => notifyInterviewCancelled(snapshot, { timeZone: zone, cancellerId: ctx.user.id }));
  }
  refresh();
  return {};
}

/**
 * Submit (or update) your scorecard for an interview you're on. RLS only lets
 * assigned interviewers write, and only their own scorecard.
 */
export async function submitScorecard(input: unknown): Promise<InterviewActionResult> {
  const ctx = await actionContext("member");
  if ("error" in ctx) return ctx;

  const parsed = scorecardSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };
  const v = parsed.data;

  const supabase = await createClient();
  const { data: interview, error: readError } = await supabase
    .from("interviews")
    .select("id, application_id, interviewer_ids")
    .eq("org_id", ctx.org.orgId)
    .eq("id", v.interviewId)
    .maybeSingle();
  if (readError) {
    console.error("read interview failed", readError);
    return { error: "We couldn't save your scorecard. Please try again." };
  }
  if (!interview || !interview.interviewer_ids.includes(ctx.user.id)) {
    return { error: "Only interviewers on this interview can submit a scorecard." };
  }

  const { error } = await supabase.from("scorecards").upsert(
    {
      org_id: ctx.org.orgId,
      interview_id: v.interviewId,
      author_id: ctx.user.id,
      ratings: v.ratings,
      recommendation: v.recommendation,
      notes: v.notes || null,
      submitted_at: new Date().toISOString(),
    },
    { onConflict: "interview_id,author_id" },
  );
  if (error) {
    const notInPlan = planFeatureMessage(error);
    if (notInPlan) return { error: notInPlan };
    if (error.code === "42501") return { error: "Only interviewers on this interview can submit a scorecard." };
    console.error("scorecard upsert failed", error);
    return { error: "We couldn't save your scorecard. Please try again." };
  }

  // Audit trail; the scorecard itself is already saved, so a failure here is only logged.
  const { error: eventError } = await supabase.from("application_events").insert({
    org_id: ctx.org.orgId,
    application_id: interview.application_id,
    actor_id: ctx.user.id,
    type: "scorecard.submitted",
    payload: { interview_id: v.interviewId, recommendation: v.recommendation },
  });
  if (eventError) console.error("scorecard event failed", eventError);

  refresh();
  return {};
}
