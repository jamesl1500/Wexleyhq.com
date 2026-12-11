"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert, Field, SubmitButton } from "@/components/auth/form";
import { emailSchema, type EmailInput } from "@/lib/auth/schemas";
import { applyServerErrors } from "@/lib/hooks/use-server-errors";
import { requestPasswordReset } from "../actions";
import { CheckInbox } from "../check-inbox";

export function ForgotPasswordForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<EmailInput>({ resolver: zodResolver(emailSchema), defaultValues: { email: "" } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const res = await requestPasswordReset(values);
    if (!res || applyServerErrors(res.fieldErrors, setError)) return;
    if (res.error) setFormError(res.error);
    else if (res.sentTo) setSentTo(res.sentTo);
  });

  if (sentTo) {
    return (
      <CheckInbox
        email={sentTo}
        title="Check your email"
        body="If there's a Wexley account for this address, the email has a link to choose a new password. It expires in one hour."
        onBack={() => setSentTo(null)}
      />
    );
  }

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-stone-950">Forgot your password?</h1>
      <p className="mt-2 text-stone-600">Enter your work email and we&apos;ll send you a link to reset it.</p>
      <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
        {formError && <Alert>{formError}</Alert>}
        <Field
          label="Work email"
          type="email"
          autoComplete="email"
          autoFocus
          error={errors.email?.message}
          {...register("email")}
        />
        <SubmitButton pending={isSubmitting} pendingLabel="Sending link…">
          Send reset link
        </SubmitButton>
      </form>
      <p className="mt-6 text-center text-sm text-stone-600">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-brand-700 hover:text-brand-800">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
