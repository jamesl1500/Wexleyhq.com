"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Alert, Field, PasswordField, SubmitButton } from "@/components/auth/form";
import { track } from "@/lib/analytics";
import { signUpSchema, type SignUpInput } from "@/lib/auth/schemas";
import { readSearchParam, useSearchParam } from "@/lib/hooks/use-search-param";
import { applyServerErrors } from "@/lib/hooks/use-server-errors";
import { resendConfirmation, signUp } from "../actions";
import { CheckInbox } from "../check-inbox";

const PLAN_LABELS: Record<string, string> = { starter: "Starter", essentials: "Essentials", growth: "Growth", enterprise: "Enterprise" };

export function SignupForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const plan = useSearchParam("plan");
  const invitedEmail = useSearchParam("email");
  const isInvite = (useSearchParam("next") ?? "").startsWith("/invite/");

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { fullName: "", email: "", password: "" },
  });

  // Prefill the invited email once the URL is readable on the client.
  useEffect(() => {
    if (invitedEmail && !getValues("email")) setValue("email", invitedEmail);
  }, [invitedEmail, getValues, setValue]);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const res = await signUp(values, { next: readSearchParam("next"), plan: readSearchParam("plan") });
    if (!res || applyServerErrors(res.fieldErrors, setError)) return;
    if (res.error) setFormError(res.error);
    else if (res.sentTo) {
      track("sign_up", { method: "email", plan: readSearchParam("plan") ?? undefined });
      setSentTo(res.sentTo);
    }
  });

  if (sentTo) return <ConfirmEmail email={sentTo} onBack={() => setSentTo(null)} />;

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {plan && PLAN_LABELS[plan] && (
        <Alert tone="info">
          You&apos;re starting on the <strong>{PLAN_LABELS[plan]}</strong>
          {plan === "growth" || plan === "essentials" ? " plan with a 14-day trial" : " plan"}. You can change plans anytime.
        </Alert>
      )}
      {isInvite && (
        <Alert tone="info">
          Create your account with the email your invitation was sent to, and you&apos;ll join your team right away.
        </Alert>
      )}
      {formError && <Alert>{formError}</Alert>}

      <Field label="Full name" autoComplete="name" autoFocus error={errors.fullName?.message} {...register("fullName")} />
      <Field label="Work email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
      <PasswordField autoComplete="new-password" showStrength error={errors.password?.message} {...register("password")} />
      <SubmitButton pending={isSubmitting} pendingLabel="Creating account…">
        Create account
      </SubmitButton>
      <p className="text-center text-xs text-stone-500">Free for your first role. No credit card required.</p>
    </form>
  );
}

function ConfirmEmail({ email, onBack }: { email: string; onBack: () => void }) {
  const [status, setStatus] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [sending, setSending] = useState(false);

  const resend = async () => {
    setSending(true);
    const res = await resendConfirmation({ email }, { next: readSearchParam("next") });
    setSending(false);
    setStatus(res?.error ? { tone: "error", text: res.error } : { tone: "success", text: "We sent a new confirmation link." });
  };

  return (
    <CheckInbox
      email={email}
      title="Confirm your email"
      body="Click the link in it to activate your account and set up your workspace."
      onBack={onBack}
    >
      <div className="mt-6 space-y-3">
        {status && <Alert tone={status.tone}>{status.text}</Alert>}
        <button
          type="button"
          onClick={resend}
          disabled={sending}
          className="flex h-11 w-full items-center justify-center rounded-lg bg-white text-[0.9375rem] font-medium text-stone-900 ring-1 ring-stone-300 transition ring-inset hover:bg-stone-50 disabled:cursor-wait disabled:opacity-70"
        >
          {sending ? "Sending…" : "Resend confirmation email"}
        </button>
      </div>
    </CheckInbox>
  );
}
