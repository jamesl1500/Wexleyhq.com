"use client";

import { useState, useTransition } from "react";
import { Dialog } from "@/components/dashboard/dialog";
import { requestDataDeletion } from "../../../actions";

/** Ask one company to delete everything it holds on the candidate. The company decides. */
export function RequestDeletion({ applicationId, orgName }: { applicationId: string; orgName: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="font-medium underline underline-offset-2 hover:text-red-700">
        Ask {orgName} to delete my data
      </button>
      <Dialog
        open={open}
        onClose={() => !pending && setOpen(false)}
        title={`Ask ${orgName} to delete your data?`}
        description={`This covers everything you've sent ${orgName}: your details, resume and answers, for every job you applied to there.`}
      >
        <p className="text-sm leading-6 text-stone-700">
          We&apos;ll email their admins. The law may require them to keep some hiring records for a time. Once they delete your data,
          your applications to them disappear from your list. Until then, your application stays active unless you withdraw it.
        </p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700">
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
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setError(null);
              startTransition(async () => {
                const res = await requestDataDeletion(applicationId);
                if (res.error) setError(res.error);
                else setOpen(false);
              });
            }}
            className="inline-flex h-9 items-center rounded-lg bg-red-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
          >
            {pending ? "Sending…" : "Send request"}
          </button>
        </div>
      </Dialog>
    </>
  );
}
