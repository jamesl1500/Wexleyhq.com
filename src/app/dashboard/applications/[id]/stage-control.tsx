"use client";

import { useState, useTransition } from "react";
import { useToast } from "@/components/dashboard/toast";
import { buttonClass, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import type { StageKind } from "@/lib/dashboard/schemas";
import { moveApplication } from "../../actions/applications";

export function StageControl({
  applicationId,
  currentStageId,
  stages,
}: {
  applicationId: string;
  currentStageId: string;
  stages: { id: string; name: string; kind: StageKind }[];
}) {
  const toast = useToast();
  const [stageId, setStageId] = useState(currentStageId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const target = stages.find((s) => s.id === stageId);
  const changed = stageId !== currentStageId;
  const rejected = stages.find((s) => s.kind === "rejected");

  const submit = (toStage: string, why?: string) => {
    setError(null);
    startTransition(async () => {
      const res = await moveApplication({ applicationId, stageId: toStage, reason: why });
      if (res.error) {
        setError(res.error);
        return;
      }
      setReason("");
      const to = stages.find((s) => s.id === toStage);
      toast.show({ message: to?.kind === "rejected" ? "Candidate rejected" : `Moved to ${to?.name ?? "the new stage"}` });
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="stage" className="sr-only">
          Stage
        </label>
        <select id="stage" value={stageId} onChange={(e) => setStageId(e.target.value)} className={selectClass} disabled={pending}>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!changed || pending}
          onClick={() => submit(stageId, target?.kind === "rejected" ? reason : undefined)}
          className={cx(buttonClass.primary, !changed && "opacity-50")}
        >
          {pending ? "Moving…" : "Move"}
        </button>
        {rejected && currentStageId !== rejected.id && !changed && (
          <button type="button" className={buttonClass.danger} disabled={pending} onClick={() => setStageId(rejected.id)}>
            Reject
          </button>
        )}
      </div>
      {target?.kind === "rejected" && changed && (
        <div className="animate-fade-up">
          <label htmlFor="reason" className="text-sm font-medium text-stone-800">
            Reason <span className="font-normal text-stone-500">(internal, optional)</span>
          </label>
          <input
            id="reason"
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Not enough backend experience"
            className={cx(selectClass, "mt-1 w-full pr-3")}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
