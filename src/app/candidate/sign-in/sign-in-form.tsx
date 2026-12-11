"use client";

import { useState, useTransition } from "react";
import { CheckInbox } from "@/app/(auth)/check-inbox";
import { cx } from "@/components/marketing/ui";
import { sendCandidateLink } from "../actions";

export function SignInForm({ next, linkInvalid }: { next: string | null; linkInvalid: boolean }) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(linkInvalid ? "That sign-in link has expired or was already used. Send yourself a new one." : null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (sentTo) {
    return (
      <CheckInbox
        email={sentTo}
        title="Check your email"
        body="Open the link in it to see your applications. It works once."
        onBack={() => setSentTo(null)}
      />
    );
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        setFieldError(null);
        startTransition(async () => {
          const res = await sendCandidateLink({ email }, next);
          if (res.fieldErrors?.email) setFieldError(res.fieldErrors.email);
          else if (res.error) setError(res.error);
          else if (res.sentTo) setSentTo(res.sentTo);
        });
      }}
    >
      <h1 className="text-2xl font-semibold tracking-tight text-stone-950">Track your applications</h1>
      <p className="mt-2 leading-7 text-stone-600">
        Enter the email you applied with. We&apos;ll send you a link to sign in, no password needed.
      </p>

      {error && (
        <p role="alert" className="mt-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <label htmlFor="candidate-email" className="mt-6 block text-sm font-medium text-stone-800">
        Email
      </label>
      <input
        id="candidate-email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        aria-invalid={fieldError ? true : undefined}
        aria-describedby={fieldError ? "candidate-email-error" : undefined}
        className={cx(
          "mt-1.5 h-11 w-full rounded-lg border bg-white px-3 text-stone-900 outline-none transition focus:border-stone-400 focus:ring-2 focus:ring-brand-100",
          fieldError ? "border-red-400" : "border-stone-300",
        )}
      />
      {fieldError && (
        <p id="candidate-email-error" className="mt-1.5 text-sm text-red-700">
          {fieldError}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="mt-6 flex h-11 w-full items-center justify-center rounded-lg bg-brand-600 font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
      >
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
      <p className="mt-4 text-center text-xs leading-5 text-stone-500">
        You&apos;ll only see applications sent with this email address.
      </p>
    </form>
  );
}
