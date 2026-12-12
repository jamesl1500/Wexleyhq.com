"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useToast } from "@/components/dashboard/toast";
import { Avatar, buttonClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { timeAgo } from "@/lib/dashboard/format";
import { applyServerErrors } from "@/lib/hooks/use-server-errors";
import { addNote, deleteNote } from "../../actions/applications";

const formSchema = z.object({
  body: z.string().trim().min(1, "Write a note first").max(5000, "Use 5,000 characters or fewer"),
});

export type NoteView = { id: string; author_id: string | null; authorName: string; body: string; created_at: string };

export function Notes({
  applicationId,
  notes,
  currentUserId,
  canDeleteAny,
  now,
}: {
  applicationId: string;
  notes: NoteView[];
  currentUserId: string;
  canDeleteAny: boolean;
  now: string;
}) {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [deleting, startDelete] = useTransition();
  const {
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<{ body: string }>({ resolver: zodResolver(formSchema), defaultValues: { body: "" } });
  const nowDate = new Date(now);

  const onSubmit = handleSubmit(async ({ body }) => {
    setError(null);
    const res = await addNote({ applicationId, body });
    if (applyServerErrors(res.fieldErrors, setFieldError)) return;
    if (res.error) setError(res.error);
    else {
      reset();
      toast.show({ message: "Note added" });
    }
  });

  return (
    <div>
      <form onSubmit={onSubmit} noValidate>
        <label htmlFor="note" className="sr-only">
          Add a note
        </label>
        <textarea
          id="note"
          rows={3}
          placeholder="Add a note for your team…"
          aria-invalid={errors.body ? true : undefined}
          className={cx(
            "block w-full rounded-lg border bg-white px-3 py-2 text-sm leading-6 text-stone-900 shadow-sm outline-none placeholder:text-stone-400 focus:border-brand-500 focus:ring-3 focus:ring-brand-100",
            errors.body ? "border-rose-400" : "border-stone-300",
          )}
          onKeyDown={(e) => {
            // Cmd/Ctrl+Enter saves.
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void onSubmit();
            }
          }}
          {...register("body")}
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-xs text-rose-600" role={errors.body || error ? "alert" : undefined}>
            {errors.body?.message ?? error}
          </p>
          <button type="submit" disabled={isSubmitting} className={buttonClass.primary} title="Ctrl+Enter">
            {isSubmitting ? "Saving…" : "Add note"}
          </button>
        </div>
      </form>

      <ul className="mt-5 space-y-4">
        {notes.map((n) => (
          <li key={n.id} className="flex animate-fade-up gap-3">
            <Avatar name={n.authorName} className="size-7 text-[0.6875rem]" />
            <div className="min-w-0 flex-1">
              <p className="flex items-baseline justify-between gap-2 text-xs text-stone-500">
                <span>
                  <span className="font-medium text-stone-800">{n.authorName}</span> · {timeAgo(n.created_at, nowDate)}
                </span>
                {(n.author_id === currentUserId || canDeleteAny) && (
                  <button
                    type="button"
                    disabled={deleting}
                    className="text-stone-400 hover:text-rose-600"
                    onClick={() => {
                      if (!window.confirm("Delete this note?")) return;
                      startDelete(async () => {
                        const res = await deleteNote(n.id);
                        if (res.error) setError(res.error);
                        else toast.show({ message: "Note deleted", tone: "info" });
                      });
                    }}
                  >
                    Delete
                  </button>
                )}
              </p>
              <p className="mt-1 text-sm leading-6 break-words whitespace-pre-line text-stone-800">{n.body}</p>
            </div>
          </li>
        ))}
        {notes.length === 0 && <li className="text-sm text-stone-500">No notes yet.</li>}
      </ul>
    </div>
  );
}
