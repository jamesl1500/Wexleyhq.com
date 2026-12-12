"use client";

import type { ReactNode } from "react";

/** Shown after we send any auth email: confirmation, magic link or password reset. */
export function CheckInbox({
  email,
  title,
  body,
  onBack,
  backLabel = "Use a different email",
  children,
}: {
  email: string;
  title: string;
  body: string;
  onBack?: () => void;
  backLabel?: string;
  children?: ReactNode;
}) {
  return (
    <div className="animate-fade-up">
      <span className="flex size-12 items-center justify-center rounded-full bg-brand-100 text-brand-700">
        <svg viewBox="0 0 24 24" className="size-6" fill="none" aria-hidden="true">
          <path d="M3.5 6.5h17v11h-17z M4 7l8 6 8-6" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </span>
      <h2 className="font-heading mt-6 text-2xl font-semibold tracking-[-0.02em] text-stone-950">{title}</h2>
      <p className="mt-3 leading-7 text-stone-600">
        We sent an email to <span className="font-medium text-stone-900">{email}</span>. {body}
      </p>
      <ul className="mt-6 space-y-2 rounded-xl bg-stone-50 p-4 text-sm text-stone-600 ring-1 ring-stone-200">
        <li>Can&apos;t find it? Check your spam or promotions folder.</li>
        <li>Open the link on this device to continue where you left off.</li>
      </ul>
      {children}
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="mt-6 text-sm font-medium text-brand-700 hover:text-brand-800"
        >
          ← {backLabel}
        </button>
      )}
    </div>
  );
}
