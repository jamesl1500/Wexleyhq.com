import { z } from "zod";
import type { JobQuestion } from "@/lib/jobs/form-schema";

/**
 * What Claude extracts from a resume. Kept to plain types (no formats, no min/max)
 * so it maps cleanly onto structured outputs. Unknown values are null, never guessed.
 */
export const parsedResumeSchema = z.object({
  full_name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  location: z.string().nullable().describe("City, region/state, country as written on the resume"),
  linkedin_url: z.string().nullable(),
  github_url: z.string().nullable(),
  portfolio_url: z.string().nullable(),
  headline: z.string().nullable().describe("Current or most recent title, e.g. 'Senior Backend Engineer'"),
  summary: z.string().nullable().describe("Two sentences at most, in the third person"),
  total_years_experience: z.number().nullable(),
  work_history: z.array(
    z.object({
      company: z.string(),
      title: z.string(),
      location: z.string().nullable(),
      start_date: z.string().nullable().describe("YYYY-MM or YYYY"),
      end_date: z.string().nullable().describe("YYYY-MM or YYYY; null if current"),
      is_current: z.boolean(),
      highlights: z.array(z.string()),
    }),
  ),
  education: z.array(
    z.object({
      school: z.string(),
      degree: z.string().nullable(),
      field_of_study: z.string().nullable(),
      graduation_year: z.string().nullable(),
    }),
  ),
  skills: z.array(z.string()),
  certifications: z.array(z.string()),
});

export type ParsedResume = z.infer<typeof parsedResumeSchema>;

/** Build the full extraction schema, adding answers for the job's AI-fillable questions. */
export function buildExtractionSchema(questions: JobQuestion[]) {
  const fillable = questions.filter((q) => q.ai_fillable);

  if (fillable.length === 0) {
    return z.object({ resume: parsedResumeSchema });
  }

  const ids = fillable.map((q) => q.id) as [string, ...string[]];
  return z.object({
    resume: parsedResumeSchema,
    answers: z.array(
      z.object({
        question_id: z.enum(ids),
        answer: z
          .string()
          .nullable()
          .describe("null unless the resume clearly supports the answer"),
      }),
    ),
  });
}

export type ExtractionResult = {
  resume: ParsedResume;
  answers?: { question_id: string; answer: string | null }[];
};
