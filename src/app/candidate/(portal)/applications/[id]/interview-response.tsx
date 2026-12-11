"use client";

import { useState, useTransition } from "react";
import { cx } from "@/components/marketing/ui";
import { respondToInterview } from "../../../actions";

type Response = "confirmed" | "reschedule_requested" | null;

/** Confirm an interview, or ask for another time with a note. Shows the current answer once given. */
export function InterviewResponse({
  interviewId,
  response,
  note,
}: {
  interviewId: string;
  response: Response;
  note: string | null;
}) {
  const [editing, setEditing] = useState(response === null);
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState(response === "reschedule_requested" ? (note ?? "") : "");
  const [error, setError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function send(next: Exclude<Response, null>) {
    setError(null);
    setNoteError(null);
    startTransition(async () => {
      const res = await respondToInterview({ interviewId, response: next, note: next === "reschedule_requested" ? text : "" });
      if (res.fieldErrors?.note) setNoteError(res.fieldErrors.note);
      else if (res.error) setError(res.error);
      else {
        setEditing(false);
        setAsking(false);
      }
    });
  }

  if (!editing && response) {
    return (
      <div
        className={cx(
          "flex flex-wrap items-start justify-between gap-3 rounded-lg px-4 py-3 text-sm",
          response === "confirmed" ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900",
        )}
        role="status"
      >
        <div className="min-w-0">
          <p className="font-medium">
            {response === "confirmed" ? "You confirmed you'll be there." : "You asked for another time."}
          </p>
          {response === "reschedule_requested" && note && (
            <p className="mt-1 whitespace-pre-line text-amber-800">“{note}”</p>
          )}
          {response === "reschedule_requested" && (
            <p className="mt-1 text-amber-800">The team will email you with a new time.</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="shrink-0 font-medium underline-offset-2 hover:underline"
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-lg bg-stone-50 p-4 ring-1 ring-stone-200">
      <p className="text-sm font-medium text-stone-900">Can you make it?</p>
      {!asking ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => send("confirmed")}
            className="inline-flex h-9 items-center rounded-lg bg-(--accent) px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
          >
            {pending ? "Sending…" : "Yes, I'll be there"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setAsking(true)}
            className="inline-flex h-9 items-center rounded-lg bg-white px-4 text-sm font-medium text-stone-800 ring-1 ring-stone-300 transition hover:bg-stone-50"
          >
            Ask for another time
          </button>
          {response && (
            <button type="button" onClick={() => setEditing(false)} className="px-2 text-sm text-stone-500 hover:text-stone-800">
              Cancel
            </button>
          )}
        </div>
      ) : (
        <form
          className="mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            send("reschedule_requested");
          }}
        >
          <label htmlFor={`note-${interviewId}`} className="text-sm text-stone-700">
            Which days and times work for you?
          </label>
          <textarea
            id={`note-${interviewId}`}
            rows={3}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="For example: weekdays after 2pm, or Thursday morning"
            aria-invalid={noteError ? true : undefined}
            aria-describedby={noteError ? `note-${interviewId}-error` : undefined}
            className={cx(
              "mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:ring-2 focus:ring-(--accent)/20",
              noteError ? "border-red-400" : "border-stone-300",
            )}
          />
          {noteError && (
            <p id={`note-${interviewId}-error`} className="mt-1 text-sm text-red-700">
              {noteError}
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <button
              type="submit"
              disabled={pending}
              className="inline-flex h-9 items-center rounded-lg bg-(--accent) px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
            >
              {pending ? "Sending…" : "Send to the team"}
            </button>
            <button type="button" onClick={() => setAsking(false)} className="px-2 text-sm text-stone-500 hover:text-stone-800">
              Back
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
