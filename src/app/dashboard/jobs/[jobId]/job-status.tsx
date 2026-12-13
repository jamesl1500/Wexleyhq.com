"use client";

import { useState, useTransition } from "react";
import { buttonClass } from "@/components/dashboard/ui";
import { track } from "@/lib/analytics";
import type { JobStatus } from "@/lib/dashboard/schemas";
import { setJobStatus } from "../../actions/jobs";

const TRANSITIONS: Record<JobStatus, { to: JobStatus; label: string; primary?: boolean; confirm?: string }[]> = {
  draft: [{ to: "open", label: "Publish", primary: true }],
  open: [{ to: "closed", label: "Close job", confirm: "Close this job? It will disappear from your careers page and stop taking applications." }],
  closed: [
    { to: "open", label: "Reopen", primary: true },
    { to: "archived", label: "Archive" },
  ],
  archived: [{ to: "closed", label: "Unarchive" }],
};

export function JobStatusActions({ jobId, status }: { jobId: string; status: JobStatus }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      {error && (
        <span role="alert" className="text-sm text-rose-600">
          {error}
        </span>
      )}
      {TRANSITIONS[status].map((t) => (
        <button
          key={t.to}
          type="button"
          disabled={pending}
          className={t.primary ? buttonClass.primary : buttonClass.secondary}
          onClick={() => {
            if (t.confirm && !window.confirm(t.confirm)) return;
            setError(null);
            startTransition(async () => {
              const res = await setJobStatus({ jobId, status: t.to });
              if (res.error) setError(res.error);
              else if (status === "draft" && t.to === "open") track("job_published", { job_id: jobId });
            });
          }}
        >
          {t.label}
        </button>
      ))}
    </>
  );
}
