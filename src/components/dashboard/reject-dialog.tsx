"use client";

import { useId, useState, useTransition } from "react";
import { draftRejectionFeedback } from "@/app/dashboard/actions/applications";
import { Dialog } from "@/components/dashboard/dialog";
import { buttonClass, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { MAX_FOCUS, type RatedCriterion } from "@/lib/dashboard/feedback";
import {
  DEFAULT_TIMING,
  FEEDBACK_AI_NOTE,
  FEEDBACK_HEADING,
  MAX_FEEDBACK,
  REJECTION_CATEGORIES,
  REJECTION_TIMINGS,
  fillMessage,
  type RejectionCategory,
  type RejectionTiming,
} from "@/lib/dashboard/rejection";

export type RejectValues = { category: RejectionCategory; reason: string; timing: RejectionTiming; feedback?: string; feedbackAi?: boolean };

/** What the email preview needs. firstName null means several candidates. */
export type RejectPreview = { message: string; company: string; jobTitle: string; firstName: string | null };

/** Who the feedback is for and what their interviewers rated. No ratings, no feedback section. */
export type RejectFeedback = { applicationId: string; criteria: RatedCriterion[] };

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
  feedback,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (values: RejectValues) => void;
  /** The candidate's name, for a single rejection. */
  who?: string | null;
  count?: number;
  preview?: RejectPreview | null;
  /** Single rejections only. */
  feedback?: RejectFeedback | null;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={count > 1 ? `Reject ${count} candidates` : `Reject ${who ?? "this candidate"}`}
      description="The reason and note stay inside your team. Candidates only see the email."
    >
      {/* Remounted on each open, so it starts fresh. */}
      {open && (
        <RejectForm
          onClose={onClose}
          onConfirm={onConfirm}
          count={count}
          preview={preview ?? null}
          feedback={count === 1 && feedback?.criteria.length ? feedback : null}
        />
      )}
    </Dialog>
  );
}

function RejectForm({
  onClose,
  onConfirm,
  count,
  preview,
  feedback,
}: {
  onClose: () => void;
  onConfirm: (values: RejectValues) => void;
  count: number;
  preview: RejectPreview | null;
  feedback: RejectFeedback | null;
}) {
  const id = useId();
  const [category, setCategory] = useState<RejectionCategory | "">("");
  const [reason, setReason] = useState("");
  const [timing, setTiming] = useState<RejectionTiming>(DEFAULT_TIMING);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<FeedbackNote>({ text: "", ai: false, approved: false });
  const [noteError, setNoteError] = useState<string | null>(null);
  // The email carries the feedback, so without one there's nothing to send.
  const sendsFeedback = feedback !== null && timing !== "none" && note.text.trim() !== "";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!category) {
      setError("Choose a reason");
      return;
    }
    if (sendsFeedback && note.ai && !note.approved) {
      setNoteError("Read the draft and tick the box, or clear it");
      return;
    }
    onConfirm({ category, reason: reason.trim(), timing, ...(sendsFeedback ? { feedback: note.text.trim(), feedbackAi: note.ai } : {}) });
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
          Note for your team <span className="font-normal text-stone-500">(optional)</span>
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

      {feedback && timing !== "none" && (
        <FeedbackSection
          feedback={feedback}
          note={note}
          error={noteError}
          onChange={(next) => {
            setNote(next);
            setNoteError(null);
          }}
        />
      )}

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
            {sendsFeedback && (
              <>
                <p className="font-medium">{FEEDBACK_HEADING}</p>
                <p className="break-words">{note.text.trim()}</p>
                {note.ai && <p className="text-xs text-stone-500">{FEEDBACK_AI_NOTE}</p>}
              </>
            )}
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

type FeedbackNote = { text: string; ai: boolean; approved: boolean };

/**
 * Optional feedback for someone who was interviewed. Staff can write it, or pick
 * what it's about and have AI draft it. A draft can't go out until they've ticked
 * that they read it.
 */
function FeedbackSection({
  feedback,
  note,
  error,
  onChange,
}: {
  feedback: RejectFeedback;
  note: FeedbackNote;
  error: string | null;
  onChange: (note: FeedbackNote) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState<RatedCriterion["key"][]>([]);
  const [detail, setDetail] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const [drafting, startDraft] = useTransition();

  if (!open) {
    return (
      <div>
        <button type="button" className={buttonClass.secondary} onClick={() => setOpen(true)}>
          Add feedback from their interviews
        </button>
        <p className="mt-2 text-xs text-stone-500">Optional. A few honest sentences they can use next time.</p>
      </div>
    );
  }

  const draft = () => {
    setDraftError(null);
    startDraft(async () => {
      const res = await draftRejectionFeedback({ applicationId: feedback.applicationId, criteria: focus, detail });
      if (res.note) onChange({ text: res.note, ai: true, approved: false });
      else setDraftError(res.error ?? "We couldn't draft a note just now. Try again, or write it yourself.");
    });
  };

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-4 rounded-md p-4 ring-1 ring-stone-200">
      <h3 id={`${id}-title`} className="text-sm font-medium text-stone-800">
        Feedback for the candidate <span className="font-normal text-stone-500">(optional)</span>
      </h3>

      <fieldset disabled={drafting}>
        <legend className="text-sm text-stone-700">What would have made the difference? Choose up to {MAX_FOCUS}.</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {feedback.criteria.map((c) => {
            const on = focus.includes(c.key);
            return (
              <label
                key={c.key}
                className={cx(
                  "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm ring-1 transition",
                  on ? "bg-brand-50 text-brand-900 ring-brand-300" : "text-stone-700 ring-stone-200",
                )}
              >
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!on && focus.length >= MAX_FOCUS}
                  onChange={() => setFocus(on ? focus.filter((k) => k !== c.key) : [...focus, c.key])}
                  className="size-4 accent-brand-600"
                />
                {c.label} <span className="text-xs text-stone-500">{c.average} / 4</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <label htmlFor={`${id}-detail`} className="text-sm text-stone-700">
          What did you see? <span className="text-stone-500">Good and bad. Leave out names.</span>
        </label>
        <textarea
          id={`${id}-detail`}
          value={detail}
          maxLength={600}
          rows={2}
          disabled={drafting}
          onChange={(e) => setDetail(e.target.value)}
          placeholder="e.g. Explained trade-offs clearly, but missed how the cache goes stale"
          className={cx(selectClass, "mt-1 h-auto w-full py-2 pr-3")}
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button type="button" className={buttonClass.secondary} disabled={drafting || focus.length === 0} onClick={draft}>
            {drafting ? "Drafting…" : note.text ? "Draft again with AI" : "Draft with AI"}
          </button>
          <p className="min-w-0 flex-1 basis-56 text-xs text-stone-500">
            AI sees the job title, the areas you ticked and what you typed here. Not their name, resume or scorecards.
          </p>
        </div>
        {draftError && (
          <p role="alert" className="mt-2 text-sm text-rose-600">
            {draftError}
          </p>
        )}
      </div>

      <div>
        <label htmlFor={`${id}-text`} className="text-sm text-stone-700">
          What they&apos;ll read
        </label>
        <textarea
          id={`${id}-text`}
          value={note.text}
          maxLength={MAX_FEEDBACK}
          rows={5}
          disabled={drafting}
          // Clearing it starts over: what they write next is their own.
          onChange={(e) => onChange({ ...note, text: e.target.value, ai: note.ai && e.target.value.trim() !== "" })}
          placeholder="Write it yourself, or draft it above"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cx(selectClass, "mt-1 h-auto w-full py-2 pr-3 leading-6")}
        />
        {note.ai && (
          <label className="mt-2 flex items-start gap-2 text-sm text-stone-800">
            <input
              type="checkbox"
              checked={note.approved}
              onChange={(e) => onChange({ ...note, approved: e.target.checked })}
              className="mt-0.5 size-4 accent-brand-600"
            />
            I&apos;ve read this, and it&apos;s fair and accurate
          </label>
        )}
        {error && (
          <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-rose-600">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
