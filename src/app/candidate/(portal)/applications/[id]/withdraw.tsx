"use client";

import { useState, useTransition } from "react";
import { Dialog } from "@/components/dashboard/dialog";
import { withdrawApplication } from "../../../actions";

/** Withdraw, behind a confirmation: it can't be undone from the portal. */
export function WithdrawButton({ applicationId, orgName, jobTitle }: { applicationId: string; orgName: string; jobTitle: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm font-medium text-stone-500 underline-offset-2 hover:text-red-700 hover:underline"
      >
        Withdraw application
      </button>
      <Dialog
        open={open}
        onClose={() => !pending && setOpen(false)}
        title="Withdraw your application?"
        description={`${orgName} will be told you're no longer interested in ${jobTitle}. You can't undo this here; to apply again, contact the team.`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            startTransition(async () => {
              const res = await withdrawApplication({ applicationId, reason });
              if (res.error || res.fieldErrors) setError(res.error ?? Object.values(res.fieldErrors ?? {})[0] ?? "Please try again.");
              else setOpen(false);
            });
          }}
        >
          <label htmlFor="withdraw-reason" className="text-sm font-medium text-stone-800">
            Want to tell them why? <span className="font-normal text-stone-500">(optional)</span>
          </label>
          <textarea
            id="withdraw-reason"
            rows={3}
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="For example: I accepted another offer"
            className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-stone-400 focus:ring-2 focus:ring-stone-200"
          />
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={pending}
              className="inline-flex h-9 items-center rounded-lg bg-white px-4 text-sm font-medium text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50"
            >
              Keep my application
            </button>
            <button
              type="submit"
              disabled={pending}
              className="inline-flex h-9 items-center rounded-lg bg-red-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
            >
              {pending ? "Withdrawing…" : "Withdraw"}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
