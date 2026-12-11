import { z } from "zod";

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

export const leadRequest = z.object({
  kind: z.enum(["demo", "early_access"]),
  email: z.string().trim().pipe(z.email("Enter a valid work email").max(320)),
  fullName: optional(200),
  company: optional(200),
  jobTitle: optional(200),
  companySize: optional(40),
  hiringVolume: optional(40),
  currentAts: optional(120),
  plan: optional(40),
  message: optional(4000),
  utm: z
    .object({
      source: optional(200),
      medium: optional(200),
      campaign: optional(200),
      term: optional(200),
      content: optional(200),
    })
    .partial()
    .optional(),
  referrer: optional(2000),
  landingPath: optional(2000),
  sourcePath: optional(2000),
  /** Honeypot: real visitors never see or fill this field. */
  website: z.string().optional(),
});

export type LeadRequest = z.input<typeof leadRequest>;
