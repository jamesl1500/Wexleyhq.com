import { z } from "zod";
import { readFormSchema } from "@/lib/jobs/form-schema";
import { replyDate } from "@/lib/replies";

/**
 * The candidate portal's data, parsed from the portal_* database functions.
 * Parsing (rather than casting) means a schema change shows up as a clear
 * error in one place instead of a broken page.
 */

export const PORTAL_STATUSES = ["applied", "screen", "interview", "offer", "hired", "rejected", "withdrawn"] as const;
export type PortalStatus = (typeof PORTAL_STATUSES)[number];

const status = z.enum(PORTAL_STATUSES);
const nullableText = z.string().nullable().optional().transform((v) => v ?? null);

const org = z.object({ name: z.string(), slug: z.string(), accent: nullableText });

const nextInterview = z
  .object({
    id: z.string(),
    title: z.string(),
    scheduled_at: z.string(),
    duration_minutes: z.number(),
    candidate_response: nullableText,
  })
  .nullable()
  .optional()
  .transform((v) => v ?? null);

export const portalSummary = z.object({
  id: z.string(),
  applied_at: z.string(),
  status,
  withdrawn_at: nullableText,
  job: z.object({
    title: z.string(),
    slug: z.string(),
    location: nullableText,
    remote_type: nullableText,
    open: z.boolean(),
  }),
  org,
  next_interview: nextInterview,
  /** Interviews waiting for the candidate to pick one of the offered times. */
  times_to_pick: z.number().optional().default(0),
});
export type PortalSummary = z.infer<typeof portalSummary>;

export const portalInterview = z.object({
  id: z.string(),
  title: z.string(),
  scheduled_at: z.string(),
  duration_minutes: z.number(),
  meeting_url: nullableText,
  panel: z.array(z.string()).default([]),
  candidate_response: z.enum(["confirmed", "reschedule_requested"]).nullable().optional().transform((v) => v ?? null),
  candidate_note: nullableText,
  candidate_responded_at: nullableText,
});
export type PortalInterview = z.infer<typeof portalInterview>;

/** An interview the team offered several times for. Only times still open are listed. */
export const portalSlotOffer = z.object({
  id: z.string(),
  title: z.string(),
  duration_minutes: z.number(),
  panel: z.array(z.string()).default([]),
  slots: z.array(z.string()).default([]),
  candidate_response: z.enum(["confirmed", "reschedule_requested"]).nullable().optional().transform((v) => v ?? null),
  candidate_note: nullableText,
});
export type PortalSlotOffer = z.infer<typeof portalSlotOffer>;

export const portalDetail = z.object({
  id: z.string(),
  applied_at: z.string(),
  status,
  withdrawn_at: nullableText,
  job: z.object({
    title: z.string(),
    slug: z.string(),
    location: nullableText,
    remote_type: nullableText,
    employment_type: nullableText,
    open: z.boolean(),
    // Parsed with the job form's own schema, so the edit form knows each question's type.
    questions: z.unknown().transform((questions) => readFormSchema({ questions }).questions),
  }),
  org,
  submitted: z.object({
    full_name: z.string(),
    email: z.string(),
    phone: nullableText,
    location: nullableText,
    links: z.record(z.string(), z.string()).catch({}),
    answers: z.record(z.string(), z.unknown()).catch({}),
    resume_file_name: nullableText,
  }),
  interviews: z.array(portalInterview),
  slot_offers: z.array(portalSlotOffer).optional().default([]),
  events: z.array(
    z.object({
      type: z.string(),
      at: z.string(),
      kind: nullableText,
      title: nullableText,
    }),
  ),
});
export type PortalDetail = z.infer<typeof portalDetail>;

export type ReplyPromise = { due_at: string; first_reply_at: string | null };

/** What to tell a candidate who's waiting for a promised reply; null once they've had one or it's over. */
export function promiseCopy(p: ReplyPromise | undefined, s: PortalStatus, orgName: string, now = Date.now()): { text: string; late: boolean } | null {
  if (!p || p.first_reply_at || isClosed(s)) return null;
  return Date.parse(p.due_at) >= now
    ? { text: `You'll hear back by ${replyDate(p.due_at)}`, late: false }
    : { text: `${orgName} said you'd hear back by ${replyDate(p.due_at)}, and hasn't replied yet`, late: true };
}

// ---------------------------------------------------------------------------
// Presentation
// ---------------------------------------------------------------------------

export const STATUS_COPY: Record<PortalStatus, { label: string; tone: "neutral" | "active" | "good" | "closed"; body: string }> = {
  applied: {
    label: "Application received",
    tone: "neutral",
    body: "The hiring team has your application and will review it soon.",
  },
  screen: {
    label: "Under review",
    tone: "active",
    body: "The team is reviewing your application.",
  },
  interview: {
    label: "Interviewing",
    tone: "active",
    body: "You're in the interview process. Upcoming interviews are listed below.",
  },
  offer: {
    label: "Offer stage",
    tone: "good",
    body: "The team is preparing an offer. They'll be in touch with the details.",
  },
  hired: {
    label: "Hired",
    tone: "good",
    body: "Congratulations! The team will be in touch about next steps.",
  },
  rejected: {
    label: "Not moving forward",
    tone: "closed",
    body: "The team has decided not to move forward with this application. Thank you for your interest.",
  },
  withdrawn: {
    label: "Withdrawn",
    tone: "closed",
    body: "You withdrew this application.",
  },
};

/** The steps shown in the progress tracker, in order. */
export const PROGRESS_STEPS = [
  { key: "applied", label: "Applied" },
  { key: "screen", label: "Review" },
  { key: "interview", label: "Interviews" },
  { key: "offer", label: "Offer" },
] as const;

/**
 * How far along the tracker an application is: the index of the current step,
 * or -1 once it's closed (rejected or withdrawn). Hired fills every step.
 */
export function progressIndex(s: PortalStatus): number {
  if (s === "rejected" || s === "withdrawn") return -1;
  if (s === "hired") return PROGRESS_STEPS.length;
  return PROGRESS_STEPS.findIndex((step) => step.key === s);
}

export function isClosed(s: PortalStatus): boolean {
  return s === "hired" || s === "rejected" || s === "withdrawn";
}

/** Candidates can withdraw while an application is still in progress. */
export function canWithdraw(s: PortalStatus): boolean {
  return !isClosed(s);
}

/** ...and edit what they sent, on the same terms. */
export function canEdit(s: PortalStatus): boolean {
  return !isClosed(s);
}

export type TimelineItem = { at: string; text: string };

/**
 * Turn the raw events into a short, candidate-friendly history. Moves within
 * the same kind of stage (two internal review stages, say) collapse into one
 * line, so internal pipeline detail doesn't leak.
 */
export function buildTimeline(events: PortalDetail["events"]): TimelineItem[] {
  const items: TimelineItem[] = [];
  let lastKind: string | null = "applied";
  for (const e of events) {
    switch (e.type) {
      case "application.submitted":
        items.push({ at: e.at, text: "Application submitted" });
        break;
      case "stage_changed": {
        if (!e.kind || e.kind === lastKind) break;
        lastKind = e.kind;
        const copy = (PORTAL_STATUSES as readonly string[]).includes(e.kind) ? STATUS_COPY[e.kind as PortalStatus] : null;
        if (copy) items.push({ at: e.at, text: e.kind === "applied" ? "Back to application review" : copy.label });
        break;
      }
      case "interview.scheduled":
        items.push({ at: e.at, text: e.title ? `${e.title} scheduled` : "Interview scheduled" });
        break;
      case "interview.cancelled":
        items.push({ at: e.at, text: e.title ? `${e.title} cancelled` : "Interview cancelled" });
        break;
      case "application.withdrawn":
        items.push({ at: e.at, text: "You withdrew your application" });
        break;
      case "application.updated":
        items.push({ at: e.at, text: "You updated your application" });
        break;
    }
  }
  return items.reverse();
}

/** Upcoming interviews (not yet over), soonest first, and past ones, latest first. */
export function splitInterviews(interviews: PortalInterview[], now = Date.now()) {
  const end = (i: PortalInterview) => Date.parse(i.scheduled_at) + i.duration_minutes * 60_000;
  return {
    upcoming: interviews.filter((i) => end(i) > now).sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at)),
    past: interviews.filter((i) => end(i) <= now).sort((a, b) => Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at)),
  };
}

/** Responding only makes sense before the interview starts. */
export function canRespond(i: PortalInterview, s: PortalStatus, now = Date.now()): boolean {
  return Date.parse(i.scheduled_at) > now && !isClosed(s);
}
