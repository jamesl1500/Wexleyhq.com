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

/**
 * What Claude is asked for. The API refuses schemas with more than 16 nullable
 * (union-typed) fields, and ours has 17 once a job has AI-fillable questions.
 * So "unknown" is an empty string here, and `fromWire` turns it back into null
 * before anything is stored.
 */
const unknown = "Empty string if the resume doesn't say";
const wireResumeSchema = z.object({
  full_name: z.string().describe(unknown),
  email: z.string().describe(unknown),
  phone: z.string().describe(unknown),
  location: z.string().describe(`City, region/state, country as written on the resume. ${unknown}`),
  linkedin_url: z.string().describe(unknown),
  github_url: z.string().describe(unknown),
  portfolio_url: z.string().describe(unknown),
  headline: z.string().describe(`Current or most recent title, e.g. 'Senior Backend Engineer'. ${unknown}`),
  summary: z.string().describe(`Two sentences at most, in the third person. ${unknown}`),
  total_years_experience: z.number().describe("-1 if it can't be worked out from the resume"),
  work_history: z.array(
    z.object({
      company: z.string(),
      title: z.string(),
      location: z.string().describe(unknown),
      start_date: z.string().describe(`YYYY-MM or YYYY. ${unknown}`),
      end_date: z.string().describe("YYYY-MM or YYYY. Empty string if current"),
      is_current: z.boolean(),
      highlights: z.array(z.string()),
    }),
  ),
  education: z.array(
    z.object({
      school: z.string(),
      degree: z.string().describe(unknown),
      field_of_study: z.string().describe(unknown),
      graduation_year: z.string().describe(unknown),
    }),
  ),
  skills: z.array(z.string()),
  certifications: z.array(z.string()),
});

/** Build the full extraction schema, adding answers for the job's AI-fillable questions. */
export function buildExtractionSchema(questions: JobQuestion[]) {
  const fillable = questions.filter((q) => q.ai_fillable);

  if (fillable.length === 0) {
    return z.object({ resume: wireResumeSchema });
  }

  const ids = fillable.map((q) => q.id) as [string, ...string[]];
  return z.object({
    resume: wireResumeSchema,
    answers: z.array(
      z.object({
        question_id: z.enum(ids),
        answer: z.string().describe("Empty string unless the resume clearly supports the answer"),
      }),
    ),
  });
}

type Wire = { resume: z.infer<typeof wireResumeSchema>; answers?: { question_id: string; answer: string }[] };

const orNull = (value: string) => (value.trim() === "" ? null : value);

/** Turn what Claude returned back into the stored shape, with null for unknown. */
export function fromWire(wire: Wire): ExtractionResult {
  const r = wire.resume;
  const resume: ParsedResume = {
    ...r,
    full_name: orNull(r.full_name),
    email: orNull(r.email),
    phone: orNull(r.phone),
    location: orNull(r.location),
    linkedin_url: orNull(r.linkedin_url),
    github_url: orNull(r.github_url),
    portfolio_url: orNull(r.portfolio_url),
    headline: orNull(r.headline),
    summary: orNull(r.summary),
    total_years_experience: r.total_years_experience < 0 ? null : r.total_years_experience,
    work_history: r.work_history.map((w) => ({
      ...w,
      location: orNull(w.location),
      start_date: orNull(w.start_date),
      end_date: orNull(w.end_date),
    })),
    education: r.education.map((e) => ({
      ...e,
      degree: orNull(e.degree),
      field_of_study: orNull(e.field_of_study),
      graduation_year: orNull(e.graduation_year),
    })),
  };
  const answers = wire.answers?.map((a) => ({ ...a, answer: orNull(a.answer) }));
  return answers ? { resume, answers } : { resume };
}

export type ExtractionResult = {
  resume: ParsedResume;
  answers?: { question_id: string; answer: string | null }[];
};
