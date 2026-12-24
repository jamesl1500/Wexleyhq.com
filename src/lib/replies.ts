import type { StageKind } from "@/lib/dashboard/schemas";

/**
 * Reply promises ("you'll hear back within 7 days") and the response record
 * built from them. Pure and browser-safe. The database decides what counts as
 * a reply (20261228000100_reply_promise.sql): an email that was actually sent.
 */

/** What a job can promise. At most 14 days, the window the response record measures. */
export const REPLY_PROMISES = [
  { value: "3", label: "Within 3 days" },
  { value: "5", label: "Within 5 days" },
  { value: "7", label: "Within 7 days" },
  { value: "10", label: "Within 10 days" },
  { value: "14", label: "Within 14 days" },
] as const;

const DAY = 86_400_000;
const LONG_DATE = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

/** "January 9". Due times are the end of a UTC day, so UTC shows everyone the same date. */
export function replyDate(due: string | Date): string {
  return LONG_DATE.format(new Date(due));
}

export type ReplyClock = { due_at: string | null; first_reply_at: string | null };

export type ReplyDue = { dueAt: string; tone: "overdue" | "soon" | "later"; label: string };

/** Stages where the candidate is still waiting to hear something. */
const WAITING_KINDS: StageKind[] = ["applied", "screen", "interview", "offer"];

/** The countdown staff see, or null when nothing is owed. */
export function replyDue(
  clock: ReplyClock | null | undefined,
  app: { kind: StageKind | undefined; withdrawn: boolean },
  now: Date,
): ReplyDue | null {
  if (!clock?.due_at || clock.first_reply_at || app.withdrawn || !app.kind || !WAITING_KINDS.includes(app.kind)) return null;
  const left = Date.parse(clock.due_at) - now.getTime();
  const dueAt = clock.due_at;
  if (left < 0) {
    const late = Math.ceil(-left / DAY);
    return { dueAt, tone: "overdue", label: `Reply ${late}d overdue` };
  }
  const days = Math.floor(left / DAY);
  if (days === 0) return { dueAt, tone: "soon", label: "Reply due today" };
  if (days === 1) return { dueAt, tone: "soon", label: "Reply due tomorrow" };
  return { dueAt, tone: "later", label: `Reply due in ${days}d` };
}

// ---------------------------------------------------------------------------
// Response record
// ---------------------------------------------------------------------------

/** Below this, one applicant moves the percentage too much to publish. */
export const MIN_APPLICANTS = 10;

export type ResponseRecord = {
  applicants: number;
  replied: number;
  /** Null until enough people have applied. */
  headline: { percent: number; usually: string | null } | null;
};

export function readResponseRecord(row: { applicants: unknown; replied: unknown; median_days: unknown } | null | undefined): ResponseRecord {
  const applicants = Number(row?.applicants) || 0;
  const replied = Math.min(Number(row?.replied) || 0, applicants);
  if (applicants < MIN_APPLICANTS) return { applicants, replied, headline: null };
  const median = row?.median_days == null ? NaN : Number(row.median_days);
  // Both round against the company: 99.6% isn't 100%, and 3.2 days isn't 3.
  const days = Math.max(1, Math.ceil(median));
  return {
    applicants,
    replied,
    headline: {
      percent: Math.floor((replied / applicants) * 100),
      usually: Number.isFinite(median) ? (days === 1 ? "usually within a day" : `usually within ${days} days`) : null,
    },
  };
}

// ---------------------------------------------------------------------------
// Updates from the team
// ---------------------------------------------------------------------------

export const MAX_UPDATE = 1000;

/** Where the "Send an update" box starts. Staff edit it before sending. */
export const DEFAULT_UPDATE =
  "Thanks for your patience. We're still reviewing applications for this role, and yours is one of them. We'll be in touch as soon as we have a decision.";
