import { z } from "zod";
import { REPLY_PROMISES } from "@/lib/replies";
import { DEMOGRAPHIC_FIELDS, demographicsConfigSchema } from "@/lib/jobs/demographics";
import { isTimeZone } from "@/lib/time-zone";
import { ASSIGNABLE_ROLES } from "./permissions";
import { MAX_FEEDBACK, rejectionFields } from "./rejection";

/**
 * Validation for dashboard forms, shared by react-hook-form in the browser and
 * the Server Functions (which re-validate, since client checks can be bypassed).
 */

export const REMOTE_TYPES = [
  { value: "onsite", label: "On-site" },
  { value: "hybrid", label: "Hybrid" },
  { value: "remote", label: "Remote" },
] as const;

export const EMPLOYMENT_TYPES = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "contract", label: "Contract" },
  { value: "internship", label: "Internship" },
  { value: "temporary", label: "Temporary" },
] as const;

export const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "NZD", "CHF", "SEK", "NOK", "DKK", "SGD", "INR", "JPY"] as const;

export const QUESTION_TYPES = [
  { value: "short_text", label: "Short answer" },
  { value: "long_text", label: "Paragraph" },
  { value: "yes_no", label: "Yes / no" },
  { value: "single_select", label: "Multiple choice" },
  { value: "number", label: "Number" },
] as const;

export const CANDIDATE_STAGE_KINDS = ["applied", "screen", "interview", "offer", "hired", "rejected"] as const;
export type StageKind = (typeof CANDIDATE_STAGE_KINDS)[number];

export const JOB_STATUSES = ["draft", "open", "closed", "archived"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .transform((v) => v || null);

const money = z
  .string()
  .trim()
  .transform((v) => v.replace(/[,\s]/g, ""))
  .refine((v) => v === "" || /^\d{1,9}$/.test(v), "Enter a whole number, like 120000")
  .transform((v) => (v === "" ? null : Number(v)));

const enumOrNull = <T extends readonly { value: string }[]>(options: T) =>
  z
    .union([z.literal(""), z.enum(options.map((o) => o.value) as [T[number]["value"], ...T[number]["value"][]])])
    .transform((v) => (v === "" ? null : v));

export const questionInput = z
  .object({
    /** Existing questions keep their id so stored answers still line up. Blank for new ones. */
    id: z.union([z.literal(""), z.string().regex(/^[a-z0-9_]{1,40}$/)]),
    label: z.string().trim().min(1, "Write the question").max(300, "Use 300 characters or fewer"),
    type: z.enum(QUESTION_TYPES.map((t) => t.value) as [string, ...string[]]),
    required: z.boolean(),
    aiFillable: z.boolean(),
    /** One option per line, for multiple choice. */
    options: z.string().max(4000),
  })
  .transform((q) => ({
    ...q,
    optionList: [
      ...new Set(
        q.options
          .split("\n")
          .map((o) => o.trim())
          .filter(Boolean),
      ),
    ],
  }))
  .superRefine((q, ctx) => {
    if (q.type !== "single_select") return;
    if (q.optionList.length < 2) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "Add at least two options, one per line" });
    } else if (q.optionList.length > 30 || q.optionList.some((o) => o.length > 120)) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "Up to 30 options of 120 characters each" });
    }
  });

export const jobSchema = z
  .object({
    title: z.string().trim().min(1, "Give the role a title").max(200, "Use 200 characters or fewer"),
    department: optionalText(120),
    location: optionalText(120),
    remoteType: enumOrNull(REMOTE_TYPES),
    employmentType: enumOrNull(EMPLOYMENT_TYPES),
    salaryMin: money,
    salaryMax: money,
    salaryCurrency: z.enum(CURRENCIES),
    /** "" means no promise. */
    replyWithinDays: z
      .enum(["", ...REPLY_PROMISES.map((p) => p.value)])
      .default("")
      .transform((v) => (v === "" ? null : Number(v))),
    description: z.string().trim().max(20000, "Use 20,000 characters or fewer"),
    questions: z.array(questionInput).max(50, "Up to 50 questions"),
    demographics: z
      .object({
        // A checkbox group sends false (none ticked) or a lone string in some browsers' form data.
        fields: z.preprocess(
          (v) => (Array.isArray(v) ? v : typeof v === "string" ? [v] : []),
          z.array(z.enum(DEMOGRAPHIC_FIELDS)).max(DEMOGRAPHIC_FIELDS.length),
        ),
        // Disabled checkboxes come through as undefined.
        requireResponse: z.boolean().optional().transform((v) => v ?? false),
      })
      .default({ fields: [], requireResponse: false }),
  })
  .superRefine((job, ctx) => {
    if (job.salaryMin !== null && job.salaryMax !== null && job.salaryMax < job.salaryMin) {
      ctx.addIssue({ code: "custom", path: ["salaryMax"], message: "Must be at least the minimum" });
    }
  });

export type JobInput = z.input<typeof jobSchema>;
export type JobOutput = z.output<typeof jobSchema>;

export const jobStatusSchema = z.object({ jobId: z.uuid(), status: z.enum(JOB_STATUSES) });

export const moveSchema = z.object({
  applicationId: z.uuid(),
  stageId: z.uuid(),
  reason: rejectionFields.reason,
  /** Only used when the stage is a Rejected stage. */
  category: rejectionFields.category.optional(),
  timing: rejectionFields.timing.optional(),
  /** A note about their interviews, sent inside the rejection email. */
  feedback: z.string().trim().max(MAX_FEEDBACK, `Use ${MAX_FEEDBACK.toLocaleString("en-US")} characters or fewer`).optional(),
  /** AI drafted it (and the person rejecting approved it). */
  feedbackAi: z.boolean().optional(),
});

export const noteSchema = z.object({
  applicationId: z.uuid(),
  body: z.string().trim().min(1, "Write a note first").max(5000, "Use 5,000 characters or fewer"),
});

// ---------------------------------------------------------------------------
// Interviews and scorecards
// ---------------------------------------------------------------------------

export const INTERVIEW_DURATIONS = [15, 30, 45, 60, 90, 120] as const;

/** An IANA time zone from the browser; anything unknown falls back to UTC. */
export const timeZoneSchema = z
  .string()
  .max(64)
  .optional()
  .transform((v) => (v && isTimeZone(v) ? v : "UTC"));

export const interviewSchema = z.object({
  applicationId: z.uuid(),
  title: z.string().trim().min(1, "Name the interview").max(120, "Use 120 characters or fewer"),
  /** An ISO timestamp, converted from the browser's local time before sending. */
  scheduledAt: z.iso.datetime({ offset: true, message: "Pick a date and time" }),
  durationMinutes: z.coerce.number().int().min(5).max(600),
  interviewerIds: z.array(z.uuid()).min(1, "Choose at least one interviewer").max(10, "Up to 10 interviewers"),
  meetingUrl: z
    .string()
    .trim()
    .max(500, "Use 500 characters or fewer")
    .transform((v) => v || null)
    .refine((v) => v === null || safeExternalUrl(v) !== null, "Enter a full link, like https://meet.google.com/…")
    .transform((v) => (v === null ? null : safeExternalUrl(v))),
  /** Send the candidate a calendar invite (interviewers always get one). */
  notifyCandidate: z.boolean().default(true),
  /** The scheduler's IANA time zone, for the time written in the emails. */
  timeZone: timeZoneSchema,
});
export type InterviewInput = z.input<typeof interviewSchema>;

/** The most times staff can offer a candidate to pick from. */
export const MAX_SLOTS = 10;

/** Offer the candidate a few times; they pick one in the portal. */
export const slotOfferSchema = interviewSchema.omit({ scheduledAt: true, notifyCandidate: true }).extend({
  slots: z
    .array(z.iso.datetime({ offset: true, message: "Pick a date and time" }))
    .min(1, "Offer at least one time")
    .max(MAX_SLOTS, `Offer up to ${MAX_SLOTS} times`)
    .refine((slots) => new Set(slots.map((s) => Date.parse(s))).size === slots.length, "Each time can only be offered once")
    .refine((slots) => slots.every((s) => Date.parse(s) > Date.now() + 60 * 60_000), "Offer times at least an hour from now"),
});
export type SlotOfferInput = z.input<typeof slotOfferSchema>;

export const RECOMMENDATIONS = [
  { value: "strong_no", label: "Strong no", short: "Strong no" },
  { value: "no", label: "No", short: "No" },
  { value: "yes", label: "Yes", short: "Yes" },
  { value: "strong_yes", label: "Strong yes", short: "Strong yes" },
] as const;
export type Recommendation = (typeof RECOMMENDATIONS)[number]["value"];

/** What every scorecard rates, 1 (poor) to 4 (excellent). */
export const SCORECARD_CRITERIA = [
  { key: "skills", label: "Role skills", hint: "Depth in the skills this job needs" },
  { key: "problem_solving", label: "Problem solving", hint: "Breaks problems down, reasons out loud" },
  { key: "communication", label: "Communication", hint: "Clear, concise, listens well" },
  { key: "collaboration", label: "Collaboration", hint: "Would make the team better" },
] as const;
export type CriterionKey = (typeof SCORECARD_CRITERIA)[number]["key"];

const rating = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);

export const scorecardSchema = z.object({
  interviewId: z.uuid(),
  ratings: z.object(
    Object.fromEntries(SCORECARD_CRITERIA.map((c) => [c.key, rating])) as Record<CriterionKey, typeof rating>,
  ),
  recommendation: z.enum(RECOMMENDATIONS.map((r) => r.value) as [Recommendation, ...Recommendation[]], {
    message: "Choose a recommendation",
  }),
  notes: z.string().trim().max(5000, "Use 5,000 characters or fewer"),
});
export type ScorecardInput = z.input<typeof scorecardSchema>;

/** Average of the criteria that were rated (0 means "not rated"), or null. */
export function averageRating(ratings: unknown): number | null {
  if (!ratings || typeof ratings !== "object") return null;
  const values = Object.values(ratings as Record<string, unknown>).filter(
    (v): v is number => typeof v === "number" && v >= 1 && v <= 4,
  );
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

export const memberRoleSchema =z.object({ userId: z.uuid(), role: z.enum(ASSIGNABLE_ROLES) });

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Give every question a stable id: keep existing ones, derive new ones from the
 * label ("Years of React?" -> "years_of_react"), and de-duplicate.
 */
export function assignQuestionIds(questions: { id: string; label: string }[]): string[] {
  const used = new Set(questions.map((q) => q.id).filter(Boolean));
  return questions.map((q) => {
    if (q.id) return q.id;
    const base =
      q.label
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 32)
        .replace(/_+$/g, "") || "question";
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}_${n}`;
    used.add(id);
    return id;
  });
}

/** Build the jobs.form_schema value from validated questions and self-identification settings. */
export function toFormSchema(
  questions: JobOutput["questions"],
  demographics: JobOutput["demographics"] = { fields: [], requireResponse: false },
) {
  const ids = assignQuestionIds(questions);
  const eeo = demographicsConfigSchema.parse({ fields: demographics.fields, require_response: demographics.requireResponse });
  return {
    ...(eeo.fields.length ? { demographics: eeo } : {}),
    questions: questions.map((q, i) => ({
      id: ids[i],
      label: q.label,
      type: q.type,
      required: q.required,
      ai_fillable: q.aiFillable,
      ...(q.type === "single_select" ? { options: q.optionList } : {}),
    })),
  };
}

/** URL-safe job slug from a title. */
export function jobSlug(title: string): string {
  return (
    title
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80)
      .replace(/-+$/g, "") || "role"
  );
}

/**
 * Candidate-supplied links are untrusted: only render http(s) URLs, so a
 * `javascript:` link can never end up in an href.
 */
export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2000) return null;
  const trimmed = value.trim();
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Make free text safe to drop into a PostgREST `or=(...)` filter: keep letters,
 * numbers and the punctuation that appears in names and emails, and drop the
 * characters that have meaning in the filter syntax (commas, parentheses, quotes,
 * wildcards, backslashes, colons).
 */
export function searchTerm(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s@.\-_'+]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}
