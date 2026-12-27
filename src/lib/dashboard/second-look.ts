import { z } from "zod";
import { SCORECARD_CRITERIA } from "./schemas";

/** What public.second_look() returns, parsed. Browser-safe. */

const card = z.object({
  id: z.string(),
  interview: z.string(),
  author: z.string().nullable().optional().transform((v) => v || "Former teammate"),
  recommendation: z.enum(["strong_no", "no", "yes", "strong_yes"]).nullable().catch(null),
  ratings: z.record(z.string(), z.unknown()).catch({}),
  notes: z.string().nullable().optional().transform((v) => v?.trim() || null),
});

const person = z.object({
  candidate_id: z.string(),
  full_name: z.string(),
  application_id: z.string(),
  job_title: z.string(),
  same_department: z.boolean(),
  ended_at: z.string(),
  withdrew: z.boolean(),
  rejection_category: z.string().nullable(),
  invited_at: z.string().nullable(),
  scorecards: z.array(card).nullable().transform((v) => v ?? []),
});
export type SecondLookPerson = z.infer<typeof person>;

export function readSecondLook(raw: unknown): SecondLookPerson[] {
  const parsed = person.array().safeParse(raw ?? []);
  if (parsed.success) return parsed.data;
  console.error("second_look returned an unexpected shape", parsed.error.message);
  return [];
}

/** "Role skills 3, Communication 4": only what this interviewer rated. */
export function ratingsText(ratings: Record<string, unknown>): string {
  return SCORECARD_CRITERIA.flatMap(({ key, label }) => {
    const v = ratings[key];
    return typeof v === "number" && v >= 1 && v <= 4 ? [`${label} ${v}`] : [];
  }).join(", ");
}

/** "2 of 3 interviewers said yes" */
export function votesText(cards: SecondLookPerson["scorecards"]): string {
  const voted = cards.filter((c) => c.recommendation);
  const yes = voted.filter((c) => c.recommendation === "yes" || c.recommendation === "strong_yes").length;
  return voted.length === 1 ? "The interviewer said yes" : `${yes} of ${voted.length} scorecards said yes`;
}
