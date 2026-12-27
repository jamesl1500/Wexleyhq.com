"use client";

import { useState, useTransition } from "react";
import { LocalTime } from "@/components/portal/local-time";
import { setFutureRoles } from "../../../actions";

/** Opt in or out of hearing about other roles at this company. Off unless the candidate turns it on. */
export function FutureRoles({ applicationId, orgName, openUntil }: { applicationId: string; orgName: string; openUntil: string | null }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const on = openUntil !== null;

  return (
    <section aria-labelledby="future-heading" className="mt-8 rounded-xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
      <h2 id="future-heading" className="font-semibold text-stone-950">
        {on ? `You're open to other roles at ${orgName}` : `Open to other roles at ${orgName}?`}
      </h2>
      <p className="mt-2 text-sm leading-6 text-stone-700">
        {on ? (
          <>
            Until <LocalTime iso={openUntil} style="date" />, their hiring team can look back at your interviews when a new role opens and
            invite you to apply. You decide whether to.
          </>
        ) : (
          "If you say yes, their hiring team can look back at your interviews when a new role opens and invite you to apply. It lasts 12 months, it isn't a promise, and you can turn it off here at any time."
        )}
      </p>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const res = await setFutureRoles(applicationId, !on);
            if (res.error) setError(res.error);
          });
        }}
        className="mt-4 inline-flex h-9 items-center rounded-lg bg-white px-3.5 text-sm font-medium text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50 disabled:opacity-60"
      >
        {pending ? "Saving…" : on ? "Turn this off" : "Yes, keep me in mind"}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
