"use client";

import { useState, useTransition } from "react";
import { useToast } from "@/components/dashboard/toast";
import { buttonClass } from "@/components/dashboard/ui";
import { inviteSecondLook } from "../../actions/second-look";

export function InviteButton({ jobId, candidateId, name }: { jobId: string; candidateId: string; name: string }) {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-1">
      <button
        type="button"
        disabled={pending}
        aria-label={`Invite ${name} to apply`}
        className={buttonClass.secondary}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const res = await inviteSecondLook({ jobId, candidateId });
            if (res.error) setError(res.error);
            else toast.show({ message: `Invited ${name} to apply` });
          });
        }}
      >
        {pending ? "Sending…" : "Invite to apply"}
      </button>
      {error && (
        <p role="alert" className="max-w-60 text-sm text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
