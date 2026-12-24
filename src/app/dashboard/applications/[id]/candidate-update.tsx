"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/auth/form";
import { Dialog } from "@/components/dashboard/dialog";
import { useToast } from "@/components/dashboard/toast";
import { buttonClass, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { DEFAULT_UPDATE, MAX_UPDATE } from "@/lib/replies";
import { sendCandidateUpdate } from "../../actions/applications";

/** Email the candidate a short update: the way to keep a reply promise before there's a decision. */
export function CandidateUpdate({ applicationId, candidateName, urgent }: { applicationId: string; candidateName: string; urgent: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={cx(urgent ? buttonClass.primary : buttonClass.secondary, "mt-3")} onClick={() => setOpen(true)}>
        Send an update
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Update ${candidateName}`}
        description="Sent by email. If they answer, it comes to you."
      >
        {/* Remounted on each open, so it starts fresh. */}
        {open && <UpdateForm applicationId={applicationId} candidateName={candidateName} onClose={() => setOpen(false)} />}
      </Dialog>
    </>
  );
}

function UpdateForm({ applicationId, candidateName, onClose }: { applicationId: string; candidateName: string; onClose: () => void }) {
  const id = useId();
  const toast = useToast();
  const [message, setMessage] = useState(DEFAULT_UPDATE);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await sendCandidateUpdate({ applicationId, message });
      const problem = res.error ?? res.fieldErrors?.message;
      if (problem) {
        setError(problem);
        return;
      }
      toast.show({ message: `Update on its way to ${candidateName}` });
      onClose();
    } catch {
      setError("We couldn't send that. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error && <Alert>{error}</Alert>}
      <div>
        <label htmlFor={id} className="text-sm font-medium text-stone-800">
          Message
        </label>
        <textarea
          id={id}
          rows={6}
          maxLength={MAX_UPDATE}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className={cx(selectClass, "mt-1.5 h-auto w-full py-2.5 pr-3 leading-6")}
        />
        <p className="mt-1.5 text-sm text-stone-500">We add the greeting, your company&apos;s name and a link to their application.</p>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className={buttonClass.secondary} onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className={buttonClass.primary} disabled={sending || !message.trim()}>
          {sending ? "Sending…" : "Send update"}
        </button>
      </div>
    </form>
  );
}
