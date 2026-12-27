"use client";

import { useState, useTransition } from "react";
import { RejectDialog, type RejectPreview, type RejectValues } from "@/components/dashboard/reject-dialog";
import { useToast } from "@/components/dashboard/toast";
import { buttonClass, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { rejectedToast } from "@/lib/dashboard/rejection";
import type { RatedCriterion } from "@/lib/dashboard/feedback";
import type { StageKind } from "@/lib/dashboard/schemas";
import { moveApplication } from "../../actions/applications";

export function StageControl({
  applicationId,
  candidateName,
  currentStageId,
  stages,
  preview,
  rated = [],
}: {
  applicationId: string;
  candidateName: string | null;
  currentStageId: string;
  stages: { id: string; name: string; kind: StageKind }[];
  preview: RejectPreview | null;
  /** What their interviewers rated, for the feedback note. */
  rated?: RatedCriterion[];
}) {
  const toast = useToast();
  const [stageId, setStageId] = useState(currentStageId);
  const [rejectInto, setRejectInto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const target = stages.find((s) => s.id === stageId);
  const changed = stageId !== currentStageId;
  const current = stages.find((s) => s.id === currentStageId);
  const rejected = stages.find((s) => s.kind === "rejected");

  const submit = (toStage: string, rejection?: RejectValues) => {
    setError(null);
    startTransition(async () => {
      const res = await moveApplication({ applicationId, stageId: toStage, ...rejection });
      if (res.error) {
        setError(res.error);
        return;
      }
      const to = stages.find((s) => s.id === toStage);
      setStageId(toStage);
      toast.show({
        message: rejection ? rejectedToast(candidateName ?? "Candidate", rejection.timing) : `Moved to ${to?.name ?? "the new stage"}`,
        ...(rejection && current
          ? { action: { label: "Undo", onClick: () => submit(current.id) } }
          : {}),
      });
    });
  };

  const move = () => {
    if (target?.kind === "rejected") setRejectInto(target.id);
    else submit(stageId);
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
        <button type="button" disabled={!changed || pending} onClick={move} className={cx(buttonClass.primary, !changed && "opacity-50")}>
          {pending ? "Moving…" : "Move"}
        </button>
        {rejected && current?.kind !== "rejected" && !changed && (
          <button type="button" className={buttonClass.danger} disabled={pending} onClick={() => setRejectInto(rejected.id)}>
            Reject
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      )}
      <RejectDialog
        open={rejectInto !== null}
        who={candidateName}
        preview={preview}
        feedback={{ applicationId, criteria: rated }}
        onClose={() => setRejectInto(null)}
        onConfirm={(values) => {
          const into = rejectInto;
          setRejectInto(null);
          if (into) submit(into, values);
        }}
      />
    </div>
  );
}
