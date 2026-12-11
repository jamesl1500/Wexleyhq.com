"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { Alert } from "@/components/auth/form";
import { AiBadge, StageBadge, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { timeAgo } from "@/lib/dashboard/format";
import type { StageKind } from "@/lib/dashboard/schemas";
import { moveApplication } from "../../actions/applications";

export type BoardStage = { id: string; name: string; kind: StageKind };
export type BoardApplication = {
  id: string;
  stage_id: string;
  created_at: string;
  ai_prefilled_fields: string[];
  candidates: { full_name: string; email: string } | null;
};

/**
 * Kanban-style pipeline. Moving a candidate updates the board immediately
 * (useOptimistic) and rolls back on its own if the server refuses.
 */
export function Board({
  stages,
  applications,
  canMove,
  now,
}: {
  stages: BoardStage[];
  applications: BoardApplication[];
  canMove: boolean;
  now: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [optimistic, applyMove] = useOptimistic(applications, (state, move: { id: string; stageId: string }) =>
    state.map((a) => (a.id === move.id ? { ...a, stage_id: move.stageId } : a)),
  );
  const [showClosed, setShowClosed] = useState(false);
  const nowDate = new Date(now);

  const move = (id: string, stageId: string) => {
    setError(null);
    startTransition(async () => {
      applyMove({ id, stageId });
      const res = await moveApplication({ applicationId: id, stageId });
      if (res.error) setError(res.error);
    });
  };

  const byStage = new Map(stages.map((s) => [s.id, [] as BoardApplication[]]));
  for (const a of optimistic) byStage.get(a.stage_id)?.push(a);

  const closedKinds: StageKind[] = ["hired", "rejected"];
  const visible = showClosed ? stages : stages.filter((s) => !closedKinds.includes(s.kind));
  const hiddenCount = stages
    .filter((s) => closedKinds.includes(s.kind))
    .reduce((n, s) => n + (byStage.get(s.id)?.length ?? 0), 0);

  return (
    <div>
      {error && (
        <div className="mb-4">
          <Alert>{error}</Alert>
        </div>
      )}
      <div className="mb-3 flex justify-end">
        <label className="flex items-center gap-2 text-sm text-stone-600">
          <input type="checkbox" className="size-4 accent-brand-600" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />
          Show hired and rejected ({hiddenCount})
        </label>
      </div>
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
        {visible.map((stage) => {
          const cards = byStage.get(stage.id) ?? [];
          return (
            <section
              key={stage.id}
              aria-label={`${stage.name}, ${cards.length} candidates`}
              className="flex w-72 shrink-0 snap-start flex-col rounded-xl bg-stone-100/70 p-2"
            >
              <header className="flex items-center justify-between px-2 py-1.5">
                <StageBadge name={stage.name} kind={stage.kind} />
                <span className="text-xs font-medium text-stone-500 tabular-nums">{cards.length}</span>
              </header>
              <ul className="mt-1 space-y-2">
                {cards.map((a) => (
                  <li key={a.id} className="rounded-lg bg-white p-3 shadow-xs ring-1 ring-stone-200">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/dashboard/applications/${a.id}`}
                        className="min-w-0 truncate text-sm font-medium text-stone-900 hover:text-brand-700"
                      >
                        {a.candidates?.full_name ?? "Unknown candidate"}
                      </Link>
                      {a.ai_prefilled_fields.length > 0 && <AiBadge title="Applied with resume autofill" />}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-stone-500">{a.candidates?.email}</p>
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span className="text-xs text-stone-400">{timeAgo(a.created_at, nowDate)}</span>
                      {canMove && (
                        <select
                          aria-label={`Move ${a.candidates?.full_name ?? "candidate"} to stage`}
                          value={a.stage_id}
                          onChange={(e) => move(a.id, e.target.value)}
                          className={cx(selectClass, "h-7 max-w-36 pr-7 pl-2 text-xs")}
                        >
                          {stages.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </li>
                ))}
                {cards.length === 0 && <li className="px-2 py-6 text-center text-xs text-stone-400">No candidates</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
