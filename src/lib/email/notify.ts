import "server-only";
import type { InviteRole } from "@/lib/auth/onboarding";
import { readRejectionMessage } from "@/lib/dashboard/rejection";
import { accentHex, readBranding } from "@/lib/dashboard/settings";
import { site } from "@/lib/marketing/site";
import { PORTAL_HOME, portalApplicationPath } from "@/lib/portal/paths";
import { replyDate } from "@/lib/replies";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildIcs } from "./ics";
import { queueEmails, type EmailToQueue } from "./outbox";
import { fromAddress } from "./resend";
import {
  applicationReceived,
  applicationRejected,
  applicationUpdate,
  applicationWithdrawn,
  deletionRequested,
  interviewCancelled,
  interviewResponse,
  interviewScheduled,
  interviewSlotsOffered,
  newApplication,
  newLead,
  secondLookInvite,
  teamInvite,
  type InterviewEmailData,
} from "./templates";

/**
 * What triggers each email. These run after the action that caused them has
 * succeeded, read what they need with the admin client, and never throw: an
 * email problem is logged, never shown to the person who clicked the button.
 */

type Person = { id: string; email: string; name: string | null };

async function safely(label: string, run: () => Promise<unknown>): Promise<void> {
  try {
    await run();
  } catch (err) {
    console.error(`${label} email failed`, err);
  }
}

async function people(ids: string[]): Promise<Person[]> {
  if (!ids.length) return [];
  const admin = createAdminClient();
  const [{ data: profiles }, users] = await Promise.all([
    admin.from("profiles").select("id, full_name").in("id", ids),
    Promise.all(ids.map((id) => admin.auth.admin.getUserById(id))),
  ]);
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  return users.flatMap(({ data }) =>
    data.user?.email ? [{ id: data.user.id, email: data.user.email, name: names.get(data.user.id) ?? null }] : [],
  );
}

async function loadOrg(orgId: string) {
  const { data } = await createAdminClient()
    .from("organizations")
    .select("id, name, slug, branding, settings")
    .eq("id", orgId)
    .maybeSingle();
  if (!data) return null;
  const branding = readBranding(data.branding, data.id);
  return { ...data, accent: accentHex(branding.accent), logoUrl: branding.logoUrl };
}

/**
 * Emails that count as the candidate hearing back. The record_reply trigger
 * (20261228000100_reply_promise) lists the same names, and needs applicationId set.
 */
export const REPLY_TEMPLATES = [
  "interview_scheduled_candidate",
  "interview_slots_offered",
  "application_rejected",
  "application_update",
] as const;

/** "Acme via Wexley": candidates see who's hiring, from Wexley's verified address. */
const via = (orgName: string) => `${orgName} via Wexley`;

// ---------------------------------------------------------------------------
// Applications
// ---------------------------------------------------------------------------

/** Confirm to the candidate, and tell whoever posted the job (or the admins). */
export function notifyApplicationSubmitted(applicationId: string): Promise<void> {
  return safely("application", async () => {
    const admin = createAdminClient();
    const { data: app } = await admin
      .from("applications")
      .select("id, org_id, job_id, candidate_id, resume_id, ai_prefilled_fields, application_replies(due_at)")
      .eq("id", applicationId)
      .maybeSingle();
    if (!app) return;

    const [{ data: candidate }, { data: job }, org] = await Promise.all([
      admin.from("candidates").select("full_name, email, location").eq("id", app.candidate_id).maybeSingle(),
      admin.from("jobs").select("title, created_by").eq("id", app.job_id).maybeSingle(),
      loadOrg(app.org_id),
    ]);
    if (!candidate || !job || !org) return;

    const emails: EmailToQueue[] = [
      {
        orgId: org.id,
        template: "application_received",
        to: candidate.email,
        fromName: via(org.name),
        email: applicationReceived({
          candidateName: candidate.full_name,
          orgName: org.name,
          jobTitle: job.title,
          accent: org.accent,
          logoUrl: org.logoUrl,
          careersUrl: `${site.url}/jobs/${org.slug}`,
          portalUrl: `${site.url}${PORTAL_HOME}`,
          replyBy: app.application_replies?.due_at ? replyDate(app.application_replies.due_at) : null,
        }),
        idempotencyKey: `application.received:${app.id}`,
      },
    ];

    for (const member of await hiringTeam(org.id, job.created_by)) {
      emails.push({
        orgId: org.id,
        template: "new_application",
        to: member.email,
        email: newApplication({
          recipientName: member.name,
          candidateName: candidate.full_name,
          candidateLocation: candidate.location,
          jobTitle: job.title,
          orgName: org.name,
          accent: org.accent,
          logoUrl: org.logoUrl,
          applicationUrl: `${site.url}/dashboard/applications/${app.id}`,
          aiFilledCount: app.ai_prefilled_fields.length,
          hasResume: Boolean(app.resume_id),
        }),
        idempotencyKey: `application.new:${app.id}:${member.id}`,
      });
    }
    await queueEmails(emails);
  });
}

/**
 * Queue the rejection email for each application that asked for one, held
 * until its rejection_visible_at. Moving the candidate out of Rejected before
 * then cancels it (a database trigger).
 */
export function notifyApplicationsRejected(applicationIds: string[]): Promise<void> {
  return safely("rejection", async () => {
    if (!applicationIds.length) return;
    const admin = createAdminClient();
    const { data: apps } = await admin
      .from("applications")
      .select("id, org_id, job_id, candidate_id, withdrawn_at, rejection_email, rejection_visible_at, rejection_feedback, rejection_feedback_ai, interviews(scheduled_at)")
      .in("id", applicationIds);
    const wanted = (apps ?? []).filter((a) => a.rejection_email && a.rejection_visible_at && !a.withdrawn_at);
    if (!wanted.length) return;

    const orgIds = [...new Set(wanted.map((a) => a.org_id))];
    const [{ data: candidates }, { data: jobs }, orgs] = await Promise.all([
      admin.from("candidates").select("id, full_name, email").in("id", [...new Set(wanted.map((a) => a.candidate_id))]),
      admin.from("jobs").select("id, title").in("id", [...new Set(wanted.map((a) => a.job_id))]),
      Promise.all(orgIds.map(loadOrg)),
    ]);
    const candidateById = new Map((candidates ?? []).map((c) => [c.id, c]));
    const jobById = new Map((jobs ?? []).map((j) => [j.id, j]));
    const orgById = new Map(orgs.flatMap((o) => (o ? [[o.id, o] as const] : [])));

    const emails: EmailToQueue[] = wanted.flatMap((app) => {
      const candidate = candidateById.get(app.candidate_id);
      const job = jobById.get(app.job_id);
      const org = orgById.get(app.org_id);
      if (!candidate || !job || !org) return [];
      const settings = (org.settings ?? {}) as Record<string, unknown>;
      const sendAt = new Date(app.rejection_visible_at!);
      return [
        {
          orgId: org.id,
          template: "application_rejected",
          to: candidate.email,
          fromName: via(org.name),
          email: applicationRejected({
            candidateName: candidate.full_name,
            orgName: org.name,
            jobTitle: job.title,
            accent: org.accent,
          logoUrl: org.logoUrl,
            message: readRejectionMessage(settings.rejection_message),
            careersUrl: `${site.url}/jobs/${org.slug}`,
            feedback: app.rejection_feedback ? { text: app.rejection_feedback, aiDrafted: app.rejection_feedback_ai } : null,
            // The portal offers this to everyone who was interviewed (portal_future_roles).
            futureRolesUrl: app.interviews.some((i) => i.scheduled_at && new Date(i.scheduled_at) < new Date())
              ? `${site.url}${portalApplicationPath(app.id)}`
              : null,
          }),
          // A rejection that was undone and made again is a new email.
          idempotencyKey: `application.rejected:${app.id}:${sendAt.getTime()}`,
          sendAfter: sendAt,
          applicationId: app.id,
        },
      ];
    });
    await queueEmails(emails);
  });
}

/**
 * Email the candidate a note from the team. Unlike the others this one is the
 * action itself, so it reports whether the email was queued. Sending the same
 * words twice within ten minutes is taken as a double click.
 */
export async function sendApplicationUpdate(applicationId: string, message: string, senderId: string): Promise<boolean> {
  let queued: string[] = [];
  await safely("application update", async () => {
    const admin = createAdminClient();
    const { data: app } = await admin.from("applications").select("id, org_id, job_id, candidate_id").eq("id", applicationId).maybeSingle();
    if (!app) return;
    const [{ data: candidate }, { data: job }, org, [sender]] = await Promise.all([
      admin.from("candidates").select("full_name, email").eq("id", app.candidate_id).maybeSingle(),
      admin.from("jobs").select("title").eq("id", app.job_id).maybeSingle(),
      loadOrg(app.org_id),
      people([senderId]),
    ]);
    if (!candidate || !job || !org) return;
    queued = await queueEmails([
      {
        orgId: org.id,
        template: "application_update",
        to: candidate.email,
        fromName: via(org.name),
        replyTo: sender?.email ?? null,
        email: applicationUpdate({
          candidateName: candidate.full_name,
          orgName: org.name,
          jobTitle: job.title,
          message,
          accent: org.accent,
          logoUrl: org.logoUrl,
          portalUrl: `${site.url}${portalApplicationPath(app.id)}`,
        }),
        idempotencyKey: `application.update:${app.id}:${hash(message)}:${Math.floor(Date.now() / 600_000)}`,
        applicationId: app.id,
      },
    ]);
  });
  return queued.length > 0;
}

/**
 * Invite a past finalist to apply. The caller has already checked that they opted
 * in. Returns the job's title if the email was queued, or null.
 */
export async function sendSecondLookInvite(d: {
  jobId: string;
  candidateId: string;
  /** The earlier application, for its job title and the link to opt out. */
  applicationId: string;
  senderId: string;
}): Promise<string | null> {
  let sent: string | null = null;
  await safely("second look", async () => {
    const admin = createAdminClient();
    const [{ data: job }, { data: candidate }, { data: past }, [sender]] = await Promise.all([
      admin.from("jobs").select("title, slug, org_id").eq("id", d.jobId).maybeSingle(),
      admin.from("candidates").select("full_name, email, org_id").eq("id", d.candidateId).maybeSingle(),
      admin.from("applications").select("jobs(title)").eq("id", d.applicationId).eq("candidate_id", d.candidateId).maybeSingle(),
      people([d.senderId]),
    ]);
    if (!job || !candidate || !past?.jobs || job.org_id !== candidate.org_id) return;
    const org = await loadOrg(job.org_id);
    if (!org) return;
    const queued = await queueEmails([
      {
        orgId: org.id,
        template: "second_look_invite",
        to: candidate.email,
        fromName: via(org.name),
        replyTo: sender?.email ?? null,
        email: secondLookInvite({
          candidateName: candidate.full_name,
          orgName: org.name,
          pastJobTitle: past.jobs.title,
          jobTitle: job.title,
          accent: org.accent,
          logoUrl: org.logoUrl,
          jobUrl: `${site.url}/jobs/${org.slug}/${job.slug}?source=second_look`,
          portalUrl: `${site.url}${portalApplicationPath(d.applicationId)}`,
        }),
        idempotencyKey: `second_look:${d.jobId}:${d.candidateId}`,
      },
    ]);
    if (queued.length) sent = job.title;
  });
  return sent;
}

/** The job's creator if they're still on the team, otherwise the owners and admins. */
async function hiringTeam(orgId: string, createdBy: string | null): Promise<Person[]> {
  const { data: members } = await createAdminClient().from("org_members").select("user_id, role").eq("org_id", orgId);
  const list = members ?? [];
  const creator = createdBy ? list.find((m) => m.user_id === createdBy && m.role !== "interviewer") : undefined;
  const ids = creator ? [creator.user_id] : list.filter((m) => m.role === "owner" || m.role === "admin").map((m) => m.user_id);
  return people(ids.slice(0, 10));
}

// ---------------------------------------------------------------------------
// Interviews
// ---------------------------------------------------------------------------

export type InterviewSnapshot = {
  id: string;
  createdBy: string | null;
  timeZone: string | null;
  candidateResponse: "confirmed" | "reschedule_requested" | null;
  candidateNote: string | null;
  orgId: string;
  orgName: string;
  accent: string;
  logoUrl: string | null;
  applicationId: string;
  title: string;
  start: Date;
  durationMinutes: number;
  meetingUrl: string | null;
  jobTitle: string;
  candidate: { name: string; email: string };
  interviewers: Person[];
};

/**
 * Everything the interview emails need. Cancelling deletes the interview, so
 * the cancel action takes this snapshot first.
 */
export async function loadInterview(interviewId: string): Promise<InterviewSnapshot | null> {
  const admin = createAdminClient();
  const { data: iv } = await admin
    .from("interviews")
    .select(
      "id, org_id, application_id, title, scheduled_at, duration_minutes, interviewer_ids, meeting_url, created_by, time_zone, candidate_response, candidate_note",
    )
    .eq("id", interviewId)
    .maybeSingle();
  if (!iv?.scheduled_at) return null;

  const { data: app } = await admin.from("applications").select("candidate_id, job_id").eq("id", iv.application_id).maybeSingle();
  if (!app) return null;
  const [{ data: candidate }, { data: job }, org, interviewers] = await Promise.all([
    admin.from("candidates").select("full_name, email").eq("id", app.candidate_id).maybeSingle(),
    admin.from("jobs").select("title").eq("id", app.job_id).maybeSingle(),
    loadOrg(iv.org_id),
    people(iv.interviewer_ids),
  ]);
  if (!candidate || !job || !org) return null;

  return {
    id: iv.id,
    createdBy: iv.created_by,
    timeZone: iv.time_zone,
    candidateResponse:
      iv.candidate_response === "confirmed" || iv.candidate_response === "reschedule_requested" ? iv.candidate_response : null,
    candidateNote: iv.candidate_note,
    orgId: org.id,
    orgName: org.name,
    accent: org.accent,
          logoUrl: org.logoUrl,
    applicationId: iv.application_id,
    title: iv.title,
    start: new Date(iv.scheduled_at),
    durationMinutes: iv.duration_minutes,
    meetingUrl: iv.meeting_url,
    jobTitle: job.title,
    candidate: { name: candidate.full_name, email: candidate.email },
    interviewers,
  };
}

function calendarFile(iv: InterviewSnapshot, method: "REQUEST" | "CANCEL") {
  const organizerEmail = /<([^>]+)>/.exec(fromAddress())?.[1] ?? fromAddress();
  const ics = buildIcs({
    uid: `interview-${iv.id}@wexleyhq.com`,
    start: iv.start,
    durationMinutes: iv.durationMinutes,
    title: `${iv.title}: ${iv.candidate.name} / ${iv.orgName}`,
    description: [`${iv.title} for ${iv.jobTitle} at ${iv.orgName}.`, iv.meetingUrl ? `Join: ${iv.meetingUrl}` : null]
      .filter(Boolean)
      .join("\n"),
    location: iv.meetingUrl,
    url: iv.meetingUrl,
    organizer: { name: iv.orgName, email: organizerEmail },
    attendees: [
      { name: iv.candidate.name, email: iv.candidate.email },
      ...iv.interviewers.map((p) => ({ name: p.name, email: p.email })),
    ],
    method,
    sequence: method === "CANCEL" ? 1 : 0,
  });
  return {
    filename: method === "CANCEL" ? "cancelled.ics" : "invite.ics",
    content: Buffer.from(ics, "utf8").toString("base64"),
    contentType: `text/calendar; charset=utf-8; method=${method}`,
  };
}

function interviewEmails(
  iv: InterviewSnapshot,
  kind: "scheduled" | "cancelled",
  opts: { timeZone: string; includeCandidate: boolean; replyTo: string | null },
): EmailToQueue[] {
  const render = kind === "scheduled" ? interviewScheduled : interviewCancelled;
  const attachment = calendarFile(iv, kind === "scheduled" ? "REQUEST" : "CANCEL");
  const base: Omit<InterviewEmailData, "audience" | "recipientName"> = {
    candidateName: iv.candidate.name,
    orgName: iv.orgName,
    jobTitle: iv.jobTitle,
    interviewTitle: iv.title,
    start: iv.start,
    durationMinutes: iv.durationMinutes,
    timeZone: opts.timeZone,
    meetingUrl: iv.meetingUrl,
    interviewerNames: iv.interviewers.map((p) => p.name ?? p.email.split("@")[0]),
    accent: iv.accent,
    logoUrl: iv.logoUrl,
  };

  const emails: EmailToQueue[] = iv.interviewers.map((p) => ({
    orgId: iv.orgId,
    template: `interview_${kind}_panel`,
    to: p.email,
    email: render({ ...base, audience: "interviewer", recipientName: p.name, applicationUrl: `${site.url}/dashboard/applications/${iv.applicationId}` }),
    attachments: [attachment],
    idempotencyKey: `interview.${kind}:${iv.id}:${p.id}`,
  }));

  if (opts.includeCandidate) {
    emails.push({
      orgId: iv.orgId,
      template: `interview_${kind}_candidate`,
      to: iv.candidate.email,
      fromName: via(iv.orgName),
      replyTo: opts.replyTo,
      email: render({
        ...base,
        audience: "candidate",
        recipientName: iv.candidate.name,
        portalUrl: `${site.url}${portalApplicationPath(iv.applicationId)}`,
      }),
      attachments: [attachment],
      idempotencyKey: candidateKey(kind, iv.id),
      applicationId: iv.applicationId,
    });
  }
  return emails;
}

const candidateKey = (kind: "scheduled" | "cancelled", interviewId: string) => `interview.${kind}:${interviewId}:candidate`;

export function notifyInterviewScheduled(
  interviewId: string,
  opts: { timeZone: string; notifyCandidate: boolean; schedulerId: string },
): Promise<void> {
  return safely("interview scheduled", async () => {
    const [iv, [scheduler]] = await Promise.all([loadInterview(interviewId), people([opts.schedulerId])]);
    if (!iv) return;
    // Remember the scheduler's clock for later emails (the candidate's response).
    await createAdminClient().from("interviews").update({ time_zone: opts.timeZone }).eq("id", interviewId);
    await queueEmails(
      interviewEmails(iv, "scheduled", {
        timeZone: opts.timeZone,
        includeCandidate: opts.notifyCandidate,
        replyTo: scheduler?.email ?? null,
      }),
    );
  });
}

/** Tell the panel, and the candidate only if they were told about the interview. */
export function notifyInterviewCancelled(iv: InterviewSnapshot, opts: { timeZone: string; cancellerId: string }): Promise<void> {
  return safely("interview cancelled", async () => {
    const admin = createAdminClient();
    const [{ data: told }, [canceller]] = await Promise.all([
      admin.from("email_outbox").select("id").eq("idempotency_key", candidateKey("scheduled", iv.id)).maybeSingle(),
      people([opts.cancellerId]),
    ]);
    await queueEmails(
      interviewEmails(iv, "cancelled", {
        timeZone: opts.timeZone,
        includeCandidate: Boolean(told),
        replyTo: canceller?.email ?? null,
      }),
    );
  });
}

/** Email the candidate the offered times, with a link to pick one in the portal. */
export function notifySlotsOffered(interviewId: string, opts: { timeZone: string; schedulerId: string }): Promise<void> {
  return safely("slots offered", async () => {
    const admin = createAdminClient();
    const { data: iv } = await admin
      .from("interviews")
      .select("id, org_id, application_id, title, duration_minutes, interviewer_ids, slot_options, scheduled_at")
      .eq("id", interviewId)
      .maybeSingle();
    if (!iv || iv.scheduled_at || !iv.slot_options.length) return;
    const { data: app } = await admin.from("applications").select("candidate_id, job_id").eq("id", iv.application_id).maybeSingle();
    if (!app) return;
    const [{ data: candidate }, { data: job }, org, panel, [scheduler]] = await Promise.all([
      admin.from("candidates").select("full_name, email").eq("id", app.candidate_id).maybeSingle(),
      admin.from("jobs").select("title").eq("id", app.job_id).maybeSingle(),
      loadOrg(iv.org_id),
      people(iv.interviewer_ids),
      people([opts.schedulerId]),
    ]);
    if (!candidate || !job || !org) return;
    await queueEmails([
      {
        orgId: org.id,
        template: "interview_slots_offered",
        to: candidate.email,
        fromName: via(org.name),
        replyTo: scheduler?.email ?? null,
        email: interviewSlotsOffered({
          candidateName: candidate.full_name,
          orgName: org.name,
          jobTitle: job.title,
          interviewTitle: iv.title,
          slots: iv.slot_options.map((s) => new Date(s)),
          durationMinutes: iv.duration_minutes,
          timeZone: opts.timeZone,
          interviewerNames: panel.map((p) => p.name ?? p.email.split("@")[0]),
          accent: org.accent,
          logoUrl: org.logoUrl,
          portalUrl: `${site.url}${portalApplicationPath(iv.application_id)}`,
        }),
        idempotencyKey: `interview.slots:${iv.id}`,
        applicationId: iv.application_id,
      },
    ]);
  });
}

/**
 * The candidate picked a time: calendar invites to the panel and the
 * candidate, and a note to whoever offered the times.
 */
export function notifySlotPicked(interviewId: string): Promise<void> {
  return safely("slot picked", async () => {
    const iv = await loadInterview(interviewId);
    if (!iv) return;
    const [scheduler] = iv.createdBy ? await people([iv.createdBy]) : [];
    await queueEmails(
      interviewEmails(iv, "scheduled", { timeZone: iv.timeZone ?? "UTC", includeCandidate: true, replyTo: scheduler?.email ?? null }),
    );
    await notifyInterviewResponse(interviewId);
  });
}

/** Tell whoever scheduled the interview (or the admins) how the candidate answered. */
export function notifyInterviewResponse(interviewId: string): Promise<void> {
  return safely("interview response", async () => {
    const iv = await loadInterview(interviewId);
    if (!iv?.candidateResponse) return;
    const recipients = await schedulerOrAdmins(iv.orgId, iv.createdBy);
    await queueEmails(
      recipients.map((p) => ({
        orgId: iv.orgId,
        template: "interview_response",
        to: p.email,
        replyTo: iv.candidate.email,
        email: interviewResponse({
          recipientName: p.name,
          candidateName: iv.candidate.name,
          orgName: iv.orgName,
          jobTitle: iv.jobTitle,
          interviewTitle: iv.title,
          start: iv.start,
          timeZone: iv.timeZone ?? "UTC",
          response: iv.candidateResponse!,
          note: iv.candidateNote,
          accent: iv.accent,
    logoUrl: iv.logoUrl,
          applicationUrl: `${site.url}/dashboard/applications/${iv.applicationId}`,
        }),
        // A candidate can change their answer; each answer is its own email.
        idempotencyKey: `interview.response:${iv.id}:${iv.candidateResponse}:${hash(iv.candidateNote ?? "")}:${p.id}`,
      })),
    );
  });
}

/** Tell whoever posted the job (or the admins) that the candidate withdrew. */
export function notifyApplicationWithdrawn(applicationId: string): Promise<void> {
  return safely("withdrawal", async () => {
    const admin = createAdminClient();
    const { data: app } = await admin
      .from("applications")
      .select("id, org_id, job_id, candidate_id, withdrawn_at, withdrawn_reason")
      .eq("id", applicationId)
      .maybeSingle();
    if (!app?.withdrawn_at) return;

    const [{ data: candidate }, { data: job }, org] = await Promise.all([
      admin.from("candidates").select("full_name").eq("id", app.candidate_id).maybeSingle(),
      admin.from("jobs").select("title, created_by").eq("id", app.job_id).maybeSingle(),
      loadOrg(app.org_id),
    ]);
    if (!candidate || !job || !org) return;

    const team = await hiringTeam(org.id, job.created_by);
    await queueEmails(
      team.map((member) => ({
        orgId: org.id,
        template: "application_withdrawn",
        to: member.email,
        email: applicationWithdrawn({
          recipientName: member.name,
          candidateName: candidate.full_name,
          orgName: org.name,
          jobTitle: job.title,
          reason: app.withdrawn_reason,
          accent: org.accent,
          logoUrl: org.logoUrl,
          applicationUrl: `${site.url}/dashboard/applications/${app.id}`,
        }),
        idempotencyKey: `application.withdrawn:${app.id}:${member.id}`,
      })),
    );
  });
}

/** Tell the owners and admins, who are the ones able to delete, that a candidate wants their data gone. */
export function notifyDeletionRequested(applicationId: string): Promise<void> {
  return safely("deletion request", async () => {
    const admin = createAdminClient();
    const { data: app } = await admin.from("applications").select("id, org_id, candidate_id").eq("id", applicationId).maybeSingle();
    if (!app) return;

    const [{ data: candidate }, org] = await Promise.all([
      admin.from("candidates").select("full_name, deletion_requested_at").eq("id", app.candidate_id).maybeSingle(),
      loadOrg(app.org_id),
    ]);
    if (!candidate?.deletion_requested_at || !org) return;

    const admins = await schedulerOrAdmins(org.id, null);
    await queueEmails(
      admins.map((member) => ({
        orgId: org.id,
        template: "deletion_requested",
        to: member.email,
        email: deletionRequested({
          recipientName: member.name,
          candidateName: candidate.full_name,
          orgName: org.name,
          accent: org.accent,
          logoUrl: org.logoUrl,
          applicationUrl: `${site.url}/dashboard/applications/${app.id}`,
        }),
        idempotencyKey: `candidate.deletion_requested:${app.id}:${member.id}`,
      })),
    );
  });
}

// ---------------------------------------------------------------------------
// Sales
// ---------------------------------------------------------------------------

/** Where new demo requests go unless LEAD_NOTIFY_EMAIL says otherwise. */
const DEFAULT_LEAD_RECIPIENT = "jlatten@foundryframe.com";

export type LeadNotice = {
  id: string;
  fullName: string | null;
  email: string;
  company: string | null;
  jobTitle: string | null;
  companySize: string | null;
  hiringVolume: string | null;
  currentAts: string | null;
  plan: string | null;
  message: string | null;
  utm: { source?: string | null; medium?: string | null; campaign?: string | null } | null;
  referrer: string | null;
};

/** Tell sales a visitor asked for a demo. Replies go straight to the lead. */
export function notifyNewLead(lead: LeadNotice): Promise<void> {
  return safely("new lead", async () => {
    const to = process.env.LEAD_NOTIFY_EMAIL?.trim() || DEFAULT_LEAD_RECIPIENT;
    const source = [lead.utm?.source, lead.utm?.medium, lead.utm?.campaign].filter(Boolean).join(" / ") || lead.referrer;
    await queueEmails([
      {
        orgId: null,
        template: "new_lead",
        to,
        replyTo: lead.email,
        email: newLead({ ...lead, source: source || null }),
        idempotencyKey: `lead.new:${lead.id}`,
      },
    ]);
  });
}

/** The person who scheduled something, if still on the team; otherwise owners and admins. */
async function schedulerOrAdmins(orgId: string, userId: string | null): Promise<Person[]> {
  const { data: members } = await createAdminClient().from("org_members").select("user_id, role").eq("org_id", orgId);
  const list = members ?? [];
  const ids = userId && list.some((m) => m.user_id === userId)
    ? [userId]
    : list.filter((m) => m.role === "owner" || m.role === "admin").map((m) => m.user_id);
  return people(ids.slice(0, 10));
}

/** Short, stable fingerprint for idempotency keys (not for security). */
function hash(value: string): string {
  let h = 5381;
  for (let i = 0; i < value.length; i++) h = ((h << 5) + h + value.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// ---------------------------------------------------------------------------
// Team invitations
// ---------------------------------------------------------------------------

export const INVITE_EXPIRES_DAYS = 14;

export function sendInviteEmails(
  orgId: string,
  inviterId: string,
  invites: { email: string; role: InviteRole; url: string }[],
): Promise<void> {
  return safely("invite", async () => {
    const [org, [inviter]] = await Promise.all([loadOrg(orgId), people([inviterId])]);
    if (!org) return;
    await queueEmails(
      invites.map((invite) => ({
        orgId,
        template: "team_invite",
        to: invite.email,
        replyTo: inviter?.email ?? null,
        email: teamInvite({
          inviterName: inviter?.name ?? null,
          orgName: org.name,
          role: invite.role,
          acceptUrl: invite.url,
          expiresInDays: INVITE_EXPIRES_DAYS,
        }),
        // The token is in the URL and is new for every invitation (re-inviting replaces it).
        idempotencyKey: `invite:${invite.url.split("/").pop()}`,
      })),
    );
  });
}
