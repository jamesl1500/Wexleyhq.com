import { z } from "zod";
import { NO_DEMOGRAPHICS, demographicsConfigSchema } from "./demographics";

/**
 * Custom application questions a recruiter adds to a job. Stored in jobs.form_schema.
 * The standard contact fields (name, email, phone, location, links) are always on the form.
 */
export const questionSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]{1,40}$/),
  label: z.string().min(1).max(300),
  type: z.enum(["short_text", "long_text", "yes_no", "single_select", "number"]),
  required: z.boolean().default(false),
  options: z.array(z.string().min(1).max(120)).max(30).optional(),
  /**
   * Whether Claude may answer this from the resume. Off by default for questions
   * that ask for the candidate's own voice ("Why do you want to work here?").
   */
  ai_fillable: z.boolean().default(true),
});

export const formSchemaSchema = z.object({
  questions: z.array(questionSchema).max(50).default([]),
  /** Voluntary self-identification questions; a bad value just turns them off. */
  demographics: demographicsConfigSchema.default(NO_DEMOGRAPHICS).catch(NO_DEMOGRAPHICS),
});

export type JobQuestion = z.infer<typeof questionSchema>;
export type JobFormSchema = z.infer<typeof formSchemaSchema>;

/** Parse the jsonb column defensively: a bad schema should not break the apply page. */
export function readFormSchema(raw: unknown): JobFormSchema {
  const parsed = formSchemaSchema.safeParse(raw);
  return parsed.success ? parsed.data : { questions: [], demographics: NO_DEMOGRAPHICS };
}

/** Standard fields shared by every application form. */
export const STANDARD_FIELDS = [
  "full_name",
  "email",
  "phone",
  "location",
  "linkedin_url",
  "github_url",
  "portfolio_url",
] as const;

export type StandardField = (typeof STANDARD_FIELDS)[number];
