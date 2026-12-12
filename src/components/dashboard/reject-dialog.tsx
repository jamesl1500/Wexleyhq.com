"use client";

import { useId, useState } from "react";
import { Dialog } from "@/components/dashboard/dialog";
import { buttonClass, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import {
  DEFAULT_TIMING,
  REJECTION_CATEGORIES,
  REJECTION_TIMINGS,
  fillMessage,
  type RejectionCategory,
  type RejectionTiming,
} from "@/lib/dashboard/rejection";

export type RejectValues = { category: RejectionCategory; reason: string; timing: RejectionTiming };

/** What the email preview needs. firstName null means several candidates. */
export type RejectPreview = { message: string; company: string; jobTitle: string; firstName: string | null };

/**
 * Asks why (internal, for reporting) and when the candidate hears, and shows
 * the email they'll get. Used for one candidate and for a bulk rejection.
 */
export function RejectDialog({
  open,
  onClose,
  onConfirm,
  who,
  count = 1,
  preview,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (values: RejectValues) => void;
  /** The candidate's name, for a single rejection. */
  who?: string | null;
  count?: number;
  preview?: RejectPreview | null;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={count > 1 ? `Reject ${count} candidates` : `Reject ${who ?? "this candidate"}`}
      description="The reason stays inside your team. Candidates only see the email."
    >
      {/* Remounted on each open, so it starts fresh. */}
      {open && <RejectForm onClose={onClose} onConfirm={onConfirm} count={count} preview={preview ?? null} />}
    </Dialog>
  );
}

function RejectForm({
  onClose,
  onConfirm,
  count,
  preview,
}: {
  onClose: () => void;
  onConfirm: (values: RejectValues) => void;
  count: number;
  preview: RejectPreview | null;
}) {
  const id = useId();
  const [category, setCategory] = useState<RejectionCategory | "">("");
  const [reason, setReason] = useState("");
  const [timing, setTiming] = useState<RejectionTiming>(DEFAULT_TIMING);
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!category) {
      setError("Choose a reason");
      return;
    }
    onConfirm({ category, reason: reason.trim(), timing });
  };

  const name = preview?.firstName ?? "[first name]";
  const body = preview
    ? fillMessage(preview.message, { firstName: name, jobTitle: preview.jobTitle, company: preview.company })
    : null;

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div>
        <label htmlFor={`${id}-category`} className="text-sm font-medium text-stone-800">
          Reason
        </label>
        <select
          id={`${id}-category`}
          data-autofocus
          value={category}
          onChange={(e) => {
            setCategory(e.target.value as RejectionCategory);
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cx(selectClass, "mt-1 w-full")}
        >
          <option value="" disabled>
            Choose a reason
          </option>
          {REJECTION_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        {error && (
          <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-rose-600">
            {error}
          </p>
        )}
      </div>

      <div>
        <label htmlFor={`${id}-note`} className="text-sm font-medium text-stone-800">
          Note <span className="font-normal text-stone-500">(optional)</span>
        </label>
        <textarea
          id={`${id}-note`}
          value={reason}
          maxLength={500}
          rows={2}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Strong frontend, but the role needs more backend depth"
          className={cx(selectClass, "mt-1 h-auto w-full py-2 pr-3")}
        />
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-stone-800">Email {count > 1 ? "the candidates" : "the candidate"}</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {REJECTION_TIMINGS.map((t) => (
            <label
              key={t.value}
              className={cx(
                "flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm ring-1 transition",
                timing === t.value ? "bg-brand-50 text-brand-900 ring-brand-300" : "text-stone-700 ring-stone-200 hover:bg-stone-50",
              )}
            >
              <input
                type="radio"
                name={`${id}-timing`}
                value={t.value}
                checked={timing === t.value}
                onChange={() => setTiming(t.value)}
                className="size-4 accent-brand-600"
              />
              {t.label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-stone-500">
          {timing === "none"
            ? "No email. The candidate portal will show the decision straight away."
            : "Until it's sent, the candidate portal shows their previous status, and moving them back cancels the email."}
        </p>
      </fieldset>

      {body && timing !== "none" && (
        <details className="group rounded-md bg-stone-50 ring-1 ring-stone-200">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-stone-700 select-none">Preview the email</summary>
          <div className="space-y-3 border-t border-stone-200 px-3 py-3 text-sm whitespace-pre-line text-stone-700">
            <p className="text-xs text-stone-500">Subject: An update on your application to {preview!.company}</p>
            <p>Hi {name},</p>
            {body
              .split(/\n{2,}/)
              .filter(Boolean)
              .map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            <p>The {preview!.company} hiring team</p>
          </div>
        </details>
      )}

      <div className="flex justify-end gap-2 border-t border-stone-100 pt-4">
        <button type="button" onClick={onClose} className={buttonClass.secondary}>
          Cancel
        </button>
        <button type="submit" className={buttonClass.danger}>
          {count > 1 ? `Reject ${count}` : "Reject"}
        </button>
      </div>
    </form>
  );
}
