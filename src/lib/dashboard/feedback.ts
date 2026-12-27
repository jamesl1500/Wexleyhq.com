import { z } from "zod";
import { SCORECARD_CRITERIA, type CriterionKey } from "./schemas";

/**
 * Drafting feedback for someone who was interviewed. Browser-safe: the reject
 * dialog, the draft action and the prompt share these.
 */

const KEYS = SCORECARD_CRITERIA.map((c) => c.key) as [CriterionKey, ...CriterionKey[]];

export const MAX_FOCUS = 2;

export const draftFeedbackSchema = z.object({
  applicationId: z.uuid(),
  /** What the note is about, from the scorecards. */
  criteria: z
    .array(z.enum(KEYS))
    .min(1, "Choose at least one area")
    .max(MAX_FOCUS, `Choose up to ${MAX_FOCUS} areas`)
    .transform((keys) => [...new Set(keys)]),
  /** In the team's own words. The only specifics the draft may use. */
  detail: z.string().trim().max(600, "Use 600 characters or fewer").default(""),
});
export type DraftFeedbackInput = z.input<typeof draftFeedbackSchema>;

export type RatedCriterion = { key: CriterionKey; label: string; average: number };
type Card = { ratings: unknown; submitted_at: string | null };

/** The criteria interviewers rated, with the average of each. Unsubmitted cards and "not rated" don't count. */
export function ratedCriteria(cards: Card[]): RatedCriterion[] {
  const submitted = cards.filter((c) => c.submitted_at);
  return SCORECARD_CRITERIA.flatMap(({ key, label }) => {
    const values = submitted
      .map((c) => (c.ratings && typeof c.ratings === "object" ? (c.ratings as Record<string, unknown>)[key] : null))
      .filter((v): v is number => typeof v === "number" && v >= 1 && v <= 4);
    if (!values.length) return [];
    return [{ key, label, average: Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 }];
  });
}
