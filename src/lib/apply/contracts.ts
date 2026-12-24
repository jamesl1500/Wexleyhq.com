import { z } from "zod";
import { STANDARD_FIELDS, type StandardField } from "@/lib/jobs/form-schema";

/** Request/response shapes shared by the apply API routes and the apply form. */

export const MAX_RESUME_BYTES = 10 * 1024 * 1024;

export const RESUME_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

/**
 * A resume's type, or null if we don't take it. Computers without Word often report
 * no type for .docx files, so fall back to the extension; the server checks the bytes.
 */
export function resumeMimeType(file: { name: string; type: string }): (typeof RESUME_MIME_TYPES)[number] | null {
  const known = RESUME_MIME_TYPES.find((t) => t === file.type);
  if (known) return known;
  if (file.type && file.type !== "application/octet-stream") return null;
  if (/\.pdf$/i.test(file.name)) return RESUME_MIME_TYPES[0];
  if (/\.docx$/i.test(file.name)) return RESUME_MIME_TYPES[1];
  return null;
}

export const uploadUrlRequest = z.object({
  jobId: z.uuid(),
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.enum(RESUME_MIME_TYPES),
  size: z.number().int().positive().max(MAX_RESUME_BYTES),
});

export type UploadUrlResponse = { resumeId: string; path: string; token: string };

export const parseRequest = z.object({
  jobId: z.uuid(),
  resumeId: z.uuid(),
});

export type Prefill = {
  fields: Partial<Record<StandardField, string>>;
  answers: Record<string, string>;
  /** Keys that were filled by AI: standard field names, or "q:<question id>". */
  prefilled: string[];
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => {
    if (!v) return null;
    return /^https?:\/\//i.test(v) ? v : `https://${v}`;
  })
  .refine((v) => {
    if (v === null) return true;
    try {
      const url = new URL(v);
      return url.hostname.includes(".") && !/\s/.test(v);
    } catch {
      return false;
    }
  }, "Enter a valid link, like linkedin.com/in/yourname");

export const submitRequest = z.object({
  jobId: z.uuid(),
  resumeId: z.uuid().nullable(),
  fields: z.object({
    full_name: z.string().trim().min(1, "Enter your name").max(200),
    email: z.email("Enter a valid email").max(320),
    phone: optionalText(50),
    location: optionalText(200),
    linkedin_url: optionalUrl,
    github_url: optionalUrl,
    portfolio_url: optionalUrl,
  }),
  answers: z.record(z.string(), z.unknown()).default({}),
  /** Voluntary self-identification, checked against the job's settings. Stored apart from the application. */
  demographics: z.record(z.string(), z.unknown()).default({}),
  aiPrefilled: z.array(z.string().max(60)).max(100).default([]),
  source: z.string().max(100).optional(),
});

export type SubmitRequest = z.input<typeof submitRequest>;

/**
 * Editing an application from the candidate portal: the same field rules as
 * applying, minus the email, which is how the portal finds the candidate.
 */
export const editApplicationRequest = z.object({
  applicationId: z.uuid(),
  fields: submitRequest.shape.fields.omit({ email: true }),
  answers: z.record(z.string(), z.unknown()).default({}),
});

export type EditApplicationRequest = z.input<typeof editApplicationRequest>;

export function isStandardField(key: string): key is StandardField {
  return (STANDARD_FIELDS as readonly string[]).includes(key);
}
