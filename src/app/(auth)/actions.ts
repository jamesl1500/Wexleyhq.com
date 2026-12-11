"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { authErrorMessage } from "@/lib/auth/errors";
import { safeNext } from "@/lib/auth/redirects";
import {
  emailSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  toFieldErrors,
  type FieldErrors,
} from "@/lib/auth/schemas";
import { site } from "@/lib/marketing/site";
import { createClient } from "@/lib/supabase/server";

export type AuthResult = {
  error?: string;
  fieldErrors?: FieldErrors;
  /** Set when sign-in failed because the email isn't confirmed, so the form can offer a resend. */
  unconfirmedEmail?: string;
  /** A confirmation, magic link or reset email was sent to this address. */
  sentTo?: string;
  notice?: string;
};

/** Where to go after auth, plus optional sign-up context, sent alongside form values. */
export type AuthContext = { next?: string | null; plan?: string | null };

const RATE_LIMITS = new Set(["over_email_send_rate_limit", "over_request_rate_limit"]);

/** Absolute URL for links in auth emails. Uses the request origin so local dev works. */
async function callbackUrl(next: string) {
  const origin = (await headers()).get("origin") ?? site.url;
  return `${origin}/auth/confirm?next=${encodeURIComponent(next)}`;
}

// ---------------------------------------------------------------------------
// Sign in
// ---------------------------------------------------------------------------

export async function signIn(input: unknown, ctx: AuthContext = {}): Promise<AuthResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return {
      error: authErrorMessage(error),
      unconfirmedEmail: error.code === "email_not_confirmed" ? parsed.data.email : undefined,
    };
  }
  redirect(safeNext(ctx.next));
}

export async function sendMagicLink(input: unknown, ctx: AuthContext = {}): Promise<AuthResult> {
  const parsed = emailSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { shouldCreateUser: false, emailRedirectTo: await callbackUrl(safeNext(ctx.next)) },
  });
  // Don't reveal whether an account exists: only surface rate limits.
  if (error && RATE_LIMITS.has(error.code ?? "")) return { error: authErrorMessage(error) };
  return { sentTo: parsed.data.email };
}

// ---------------------------------------------------------------------------
// Sign up
// ---------------------------------------------------------------------------

export async function signUp(input: unknown, ctx: AuthContext = {}): Promise<AuthResult> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const next = safeNext(ctx.next, "/onboarding");
  const plan = ctx.plan && ["starter", "essentials", "growth", "enterprise"].includes(ctx.plan) ? ctx.plan : null;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: await callbackUrl(next),
      data: { full_name: parsed.data.fullName, ...(plan ? { signup_plan: plan } : {}) },
    },
  });
  if (error) {
    return error.code === "weak_password"
      ? { fieldErrors: { password: authErrorMessage(error) } }
      : { error: authErrorMessage(error) };
  }

  // Email confirmation disabled: we already have a session.
  if (data.session) redirect(next);

  // Confirmation required (or the email already has an account, which Supabase
  // deliberately doesn't reveal). Either way, ask them to check their inbox.
  return { sentTo: parsed.data.email };
}

export async function resendConfirmation(input: unknown, ctx: AuthContext = {}): Promise<AuthResult> {
  const parsed = emailSchema.safeParse(input);
  if (!parsed.success) return { error: "Enter a valid email address" };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: await callbackUrl(safeNext(ctx.next, "/onboarding")) },
  });
  if (error) return { sentTo: parsed.data.email, error: authErrorMessage(error) };
  return { sentTo: parsed.data.email, notice: "We sent a new confirmation link." };
}

// ---------------------------------------------------------------------------
// Password reset
// ---------------------------------------------------------------------------

export async function requestPasswordReset(input: unknown): Promise<AuthResult> {
  const parsed = emailSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: await callbackUrl("/reset-password"),
  });
  if (error && RATE_LIMITS.has(error.code ?? "")) return { error: authErrorMessage(error) };
  // Same response whether or not the account exists.
  return { sentTo: parsed.data.email };
}

export async function updatePassword(input: unknown): Promise<AuthResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: "Your reset link has expired. Request a new one to continue." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return error.code === "weak_password" || error.code === "same_password"
      ? { fieldErrors: { password: authErrorMessage(error) } }
      : { error: authErrorMessage(error) };
  }
  redirect("/dashboard");
}

// ---------------------------------------------------------------------------
// Sign out
// ---------------------------------------------------------------------------

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
