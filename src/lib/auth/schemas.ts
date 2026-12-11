import { z } from "zod";
import { HIRING_PLANS, HIRING_ROLES, INVITE_ROLES, slugProblem } from "./onboarding";

/**
 * Validation shared by react-hook-form (instant feedback in the browser) and the
 * Server Functions (the real check, since client validation can be bypassed).
 */

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address").max(320));
const newPassword = z.string().min(8, "Use at least 8 characters").max(72, "Use 72 characters or fewer");

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password"),
});

export const emailSchema = z.object({ email });

export const signUpSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(120, "Use 120 characters or fewer"),
  email,
  password: newPassword,
});

export const resetPasswordSchema = z
  .object({ password: newPassword, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });

const hiringRoles = HIRING_ROLES.map((r) => r.value) as [string, ...string[]];

export const profileSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(120, "Use 120 characters or fewer"),
  hiringRole: z.enum(hiringRoles, { error: "Choose the closest match" }),
  hiringPlan: z.union([z.enum(HIRING_PLANS), z.literal("")]),
});

export const workspaceSchema = z.object({
  name: z.string().trim().min(1, "Enter your company's name").max(120, "Use 120 characters or fewer"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .superRefine((slug, ctx) => {
      const problem = slugProblem(slug);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    }),
});

const inviteRoles = INVITE_ROLES.map((r) => r.value) as [string, ...string[]];

export const inviteSchema = z
  .object({
    invites: z
      .array(
        z.object({
          // Blank rows are allowed and ignored.
          email: z.union([z.literal(""), email]),
          role: z.enum(inviteRoles),
        }),
      )
      .max(20),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.invites.forEach((row, i) => {
      if (!row.email) return;
      if (seen.has(row.email)) {
        ctx.addIssue({ code: "custom", path: ["invites", i, "email"], message: "Already on the list" });
      }
      seen.add(row.email);
    });
    if (seen.size === 0) {
      ctx.addIssue({ code: "custom", path: ["invites", 0, "email"], message: "Add at least one email, or skip for now" });
    }
  });

export type SignInInput = z.input<typeof signInSchema>;
export type SignUpInput = z.input<typeof signUpSchema>;
export type EmailInput = z.input<typeof emailSchema>;
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;
export type ProfileInput = z.input<typeof profileSchema>;
export type WorkspaceInput = z.input<typeof workspaceSchema>;
export type InviteInput = z.input<typeof inviteSchema>;

/** Field errors keyed by dotted path ("invites.2.email"), for setError() on the client. */
export type FieldErrors = Record<string, string>;

export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}
