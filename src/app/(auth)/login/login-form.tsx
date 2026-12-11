"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert, Divider, Field, PasswordField, SubmitButton } from "@/components/auth/form";
import { emailSchema, signInSchema, type EmailInput, type SignInInput } from "@/lib/auth/schemas";
import { readSearchParam, useSearchParam } from "@/lib/hooks/use-search-param";
import { applyServerErrors } from "@/lib/hooks/use-server-errors";
import { resendConfirmation, sendMagicLink, signIn } from "../actions";
import { CheckInbox } from "../check-inbox";

const URL_ERRORS: Record<string, string> = {
  link_invalid: "That link is invalid or has expired. Sign in below, or request a new link.",
  session_expired: "Your session has expired. Please sign in again.",
};

export function LoginForm() {
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [magicSentTo, setMagicSentTo] = useState<string | null>(null);
  const urlError = useSearchParam("error");

  if (magicSentTo) {
    return (
      <CheckInbox
        email={magicSentTo}
        title="Check your email"
        body="If there's a Wexley account for this address, we've sent a link that signs you in. It expires in one hour."
        onBack={() => {
          setMagicSentTo(null);
          setMode("password");
        }}
        backLabel="Sign in with a password instead"
      />
    );
  }

  return (
    <div className="space-y-5">
      {urlError && URL_ERRORS[urlError] && <Alert>{URL_ERRORS[urlError]}</Alert>}
      {mode === "password" ? <PasswordForm /> : <MagicLinkForm onSent={setMagicSentTo} />}

      <Divider>or</Divider>
      <button
        type="button"
        onClick={() => setMode((m) => (m === "password" ? "magic" : "password"))}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-white text-[0.9375rem] font-medium text-stone-900 ring-1 ring-stone-300 transition ring-inset hover:bg-stone-50"
      >
        {mode === "password" ? (
          <>
            <svg viewBox="0 0 20 20" className="size-4 text-stone-500" fill="none" aria-hidden="true">
              <path d="M3 5.5h14v9H3z M3.5 6l6.5 5 6.5-5" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
            Sign in with an email link
          </>
        ) : (
          "Sign in with a password"
        )}
      </button>
    </div>
  );
}

function PasswordForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const [resend, setResend] = useState<"idle" | "sending" | "sent">("idle");
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignInInput>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "" } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setUnconfirmed(null);
    const res = await signIn(values, { next: readSearchParam("next") });
    if (!res || applyServerErrors(res.fieldErrors, setError)) return;
    if (res.error) {
      setFormError(res.error);
      setUnconfirmed(res.unconfirmedEmail ?? null);
    }
  });

  const resendConfirmationEmail = async () => {
    if (!unconfirmed) return;
    setResend("sending");
    const res = await resendConfirmation({ email: unconfirmed }, { next: readSearchParam("next") });
    setResend(res?.error ? "idle" : "sent");
    if (res?.error) setFormError(res.error);
  };

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {formError && resend !== "sent" && (
        <Alert>
          {formError}
          {unconfirmed && (
            <button
              type="button"
              onClick={resendConfirmationEmail}
              disabled={resend === "sending"}
              className="mt-1 block font-medium underline underline-offset-2"
            >
              {resend === "sending" ? "Sending…" : "Resend confirmation email"}
            </button>
          )}
        </Alert>
      )}
      {resend === "sent" && <Alert tone="success">We sent a new confirmation link. Check your inbox.</Alert>}
      <Field
        label="Work email"
        type="email"
        autoComplete="email"
        autoFocus
        error={errors.email?.message}
        {...register("email")}
      />
      <PasswordField
        autoComplete="current-password"
        error={errors.password?.message}
        labelAside={
          <Link href="/forgot-password" className="text-sm font-medium text-brand-700 hover:text-brand-800">
            Forgot password?
          </Link>
        }
        {...register("password")}
      />
      <SubmitButton pending={isSubmitting} pendingLabel="Signing in…">
        Sign in
      </SubmitButton>
    </form>
  );
}

function MagicLinkForm({ onSent }: { onSent: (email: string) => void }) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<EmailInput>({ resolver: zodResolver(emailSchema), defaultValues: { email: "" } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const res = await sendMagicLink(values, { next: readSearchParam("next") });
    if (!res || applyServerErrors(res.fieldErrors, setError)) return;
    if (res.error) setFormError(res.error);
    else if (res.sentTo) onSent(res.sentTo);
  });

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {formError && <Alert>{formError}</Alert>}
      <Field
        label="Work email"
        type="email"
        autoComplete="email"
        autoFocus
        error={errors.email?.message}
        hint="We'll email you a link that signs you in, so you don't need a password."
        {...register("email")}
      />
      <SubmitButton pending={isSubmitting} pendingLabel="Sending link…">
        Email me a sign-in link
      </SubmitButton>
    </form>
  );
}
