import { z } from "zod";

/**
 * Rejecting candidates: the reasons staff pick from, when the candidate hears,
 * and the email they get. Pure and browser-safe, so the reject dialog can
 * preview exactly what the server will send.
 */

/** Internal reasons, for reporting. Never shown to the candidate. Keep in step with the database check. */
export const REJECTION_CATEGORIES = [
  { value: "requirements", label: "Doesn't meet the requirements" },
  { value: "experience", label: "Not enough relevant experience" },
  { value: "skills", label: "Skills aren't the right match" },
  { value: "other_candidate", label: "Went with a stronger candidate" },
  { value: "position_filled", label: "Position filled or closed" },
  { value: "compensation", label: "Compensation expectations" },
  { value: "location", label: "Location or work authorization" },
  { value: "unresponsive", label: "Candidate stopped responding" },
  { value: "other", label: "Other" },
] as const;
export type RejectionCategory = (typeof REJECTION_CATEGORIES)[number]["value"];

export function rejectionCategoryLabel(value: unknown): string | null {
  return REJECTION_CATEGORIES.find((c) => c.value === value)?.label ?? null;
}

/**
 * When the candidate is emailed. "soon" leaves ten minutes to undo (the email job runs every 15); a day or
 * two keeps a quick decision from feeling automated.
 */
export const REJECTION_TIMINGS = [
  { value: "tomorrow", label: "Tomorrow", minutes: 24 * 60 },
  { value: "two_days", label: "In 2 days", minutes: 48 * 60 },
  { value: "soon", label: "Within half an hour", minutes: 10 },
  { value: "none", label: "Don't email", minutes: null },
] as const;
export type RejectionTiming = (typeof REJECTION_TIMINGS)[number]["value"];
export const DEFAULT_TIMING: RejectionTiming = "tomorrow";

/** When the email goes out (and the candidate portal shows the decision), or null for no email. */
export function rejectionSendAt(timing: RejectionTiming, now: Date = new Date()): Date | null {
  const minutes = REJECTION_TIMINGS.find((t) => t.value === timing)?.minutes ?? null;
  return minutes === null ? null : new Date(now.getTime() + minutes * 60_000);
}

export const rejectionFields = {
  category: z.enum(REJECTION_CATEGORIES.map((c) => c.value) as [RejectionCategory, ...RejectionCategory[]], {
    error: "Choose a reason",
  }),
  reason: z.string().trim().max(500, "Use 500 characters or fewer").optional(),
  timing: z.enum(REJECTION_TIMINGS.map((t) => t.value) as [RejectionTiming, ...RejectionTiming[]]).default(DEFAULT_TIMING),
};

export const rejectSchema = z.object({
  applicationIds: z.array(z.uuid()).min(1, "Choose at least one candidate").max(200, "Reject at most 200 at a time"),
  ...rejectionFields,
});
export type RejectInput = z.input<typeof rejectSchema>;

// ---------------------------------------------------------------------------
// The email
// ---------------------------------------------------------------------------

export const MAX_MESSAGE = 2000;
/** The optional feedback note. Keep in step with the check on applications.rejection_feedback. */
export const MAX_FEEDBACK = 1200;
export const FEEDBACK_HEADING = "Some feedback from your interviews:";
/** Candidates are told when AI helped (see /responsible-ai). */
export const FEEDBACK_AI_NOTE = "Drafted with help from AI, then read and approved by the hiring team.";

/** The workspace can replace this in Settings. Placeholders: {first_name}, {job_title}, {company}. */
export const DEFAULT_REJECTION_MESSAGE = [
  "Thank you for applying for the {job_title} role at {company}, and for the time you put into it.",
  "We've decided to move forward with other candidates for this role. It wasn't an easy decision, and we appreciate your interest in joining us.",
  "We'd be glad to hear from you again when you see another role that fits.",
].join("\n\n");

export const MESSAGE_PLACEHOLDERS = ["{first_name}", "{job_title}", "{company}"] as const;

export type MessageValues = { firstName: string | null; jobTitle: string; company: string };

/** The message with placeholders filled in. Unknown braces are left alone. */
export function fillMessage(template: string, v: MessageValues): string {
  return template
    .replaceAll("{first_name}", v.firstName ?? "there")
    .replaceAll("{job_title}", v.jobTitle)
    .replaceAll("{company}", v.company)
    .trim();
}

/** The workspace's message, or the default if it's empty or unusable. */
export function readRejectionMessage(raw: unknown): string {
  return typeof raw === "string" && raw.trim() ? raw.trim().slice(0, MAX_MESSAGE) : DEFAULT_REJECTION_MESSAGE;
}

export function firstNameOf(name: string | null | undefined): string | null {
  return name?.trim().split(/\s+/)[0] || null;
}

/** The toast after a rejection: says when (or whether) the candidate hears. */
export function rejectedToast(who: string, timing: RejectionTiming): string {
  switch (timing) {
    case "none":
      return `Rejected ${who}. No email will be sent`;
    case "soon":
      return `Rejected ${who}. The email goes out within half an hour`;
    case "two_days":
      return `Rejected ${who}. The email goes out in 2 days`;
    default:
      return `Rejected ${who}. The email goes out tomorrow`;
  }
}
