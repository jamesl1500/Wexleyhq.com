"use client";

import Link from "next/link";
import { useMemo, useOptimistic, useState, useTransition, type CSSProperties, type DragEvent } from "react";
import { Alert } from "@/components/auth/form";
import { RejectDialog, type RejectPreview, type RejectValues } from "@/components/dashboard/reject-dialog";
import { formatLocal, useHydrated } from "@/components/dashboard/motion";
import { useToast } from "@/components/dashboard/toast";
import { AiBadge, Avatar, ReplyBadge, StageBadge, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { plural, timeAgo } from "@/lib/dashboard/format";
import { ratedCriteria } from "@/lib/dashboard/feedback";
import { firstNameOf, rejectedToast } from "@/lib/dashboard/rejection";
import type { StageKind } from "@/lib/dashboard/schemas";
import { replyDue, type ReplyClock } from "@/lib/replies";
import { moveApplication, moveApplications, rejectApplications } from "../../actions/applications";

export type BoardStage = { id: string; name: string; kind: StageKind };
export type BoardApplication = {
  id: string;
  stage_id: string;
  created_at: string;
  updated_at?: string;
  ai_prefilled_fields: string[];
  withdrawn_at?: string | null;
  candidates: { full_name: string; email: string } | null;
  interviews?: { scheduled_at: string | null; scorecards?: { ratings: unknown; submitted_at: string | null }[] }[];
  application_replies?: ReplyClock | null;
};

type Sort = "newest" | "oldest" | "waiting";

const DAY = 86_400_000;
/** Active candidates untouched this long get flagged on their card. */
const STALE_AFTER_DAYS = 7;
const CLOSED_KINDS: StageKind[] = ["hired", "rejected"];

const COLUMN_ACCENT: Record<StageKind, string> = {
  applied: "bg-sky-400",
  screen: "bg-violet-400",
  interview: "bg-indigo-500",
  offer: "bg-amber-400",
  hired: "bg-emerald-500",
  rejected: "bg-stone-400",
};

/**
 * Kanban-style pipeline. Drag a card to another column (or use its stage menu,
 * which also works from the keyboard). Moves show immediately (useOptimistic),
 * roll back on their own if the server refuses, and can be undone from a toast.
 * Moving into Rejected asks why first; tick cards to reject several at once.
 */
export function Board({
  stages,
  applications,
  canMove,
  now,
  rejectPreview = null,
}: {
  stages: BoardStage[];
  applications: BoardApplication[];
  canMove: boolean;
  now: string;
  /** The rejection email, for the reject dialog's preview (firstName is filled per candidate). */
  rejectPreview?: Omit<RejectPreview, "firstName"> | null;
}) {
  const toast = useToast();
  const hydrated = useHydrated();
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [optimistic, applyMove] = useOptimistic(applications, (state, move: { ids: string[]; stageId: string }) =>
    state.map((a) => (move.ids.includes(a.id) ? { ...a, stage_id: move.stageId, updated_at: new Date().toISOString() } : a)),
  );
  /** Cards ticked for a bulk reject. */
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  /** What the reject dialog is for: one card being moved, or the ticked cards. */
  const [rejecting, setRejecting] = useState<{ ids: string[]; stageId: string } | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const nowDate = useMemo(() => new Date(now), [now]);
  const stageName = (id: string) => stages.find((s) => s.id === id)?.name ?? "another stage";

  const rejectedStage = stages.find((s) => s.kind === "rejected");

  const send = (id: string, stageId: string, name: string, undoTo: string | null, rejection?: RejectValues) => {
    setError(null);
    startTransition(async () => {
      applyMove({ ids: [id], stageId });
      const res = await moveApplication({ applicationId: id, stageId, ...rejection });
      if (res.error) {
        setError(res.error);
        return;
      }
      if (undoTo) {
        toast.show({
          message: rejection ? rejectedToast(name, rejection.timing) : `Moved ${name} to ${stageName(stageId)}`,
          // Undo doesn't look at the board's state, which is stale by the time it's clicked.
          action: { label: "Undo", onClick: () => send(id, undoTo, name, null) },
        });
      } else {
        toast.show({ message: `${name} is back in ${stageName(stageId)}`, tone: "info" });
      }
    });
  };

  const move = (id: string, stageId: string) => {
    const app = optimistic.find((a) => a.id === id);
    if (!app || app.stage_id === stageId) return;
    if (stages.find((s) => s.id === stageId)?.kind === "rejected") {
      setRejecting({ ids: [id], stageId });
      return;
    }
    send(id, stageId, app.candidates?.full_name ?? "Candidate", app.stage_id);
  };

  /** Ticked cards that can still be rejected (the selection survives filtering, so recheck). */
  const selectable = (a: BoardApplication) => stages.find((s) => s.id === a.stage_id)?.kind !== "rejected";
  const selectedApps = optimistic.filter((a) => selected.has(a.id) && selectable(a));
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const rejectMany = (apps: BoardApplication[], values: RejectValues) => {
    if (!rejectedStage) return;
    const previous = new Map(apps.map((a) => [a.id, a.stage_id]));
    const ids = [...previous.keys()];
    setError(null);
    setSelected(new Set());
    startTransition(async () => {
      applyMove({ ids, stageId: rejectedStage.id });
      const res = await rejectApplications({ applicationIds: ids, ...values });
      if (res.error || res.fieldErrors) {
        setError(res.error ?? "We couldn't reject those candidates. Please try again.");
        return;
      }
      const count = res.rejected ?? ids.length;
      toast.show({
        message: rejectedToast(plural(count, "candidate"), values.timing),
        action: {
          label: "Undo",
          onClick: () =>
            startTransition(async () => {
              const results = await Promise.all(ids.map((id) => moveApplication({ applicationId: id, stageId: previous.get(id)! })));
              const failed = results.filter((r) => r.error).length;
              if (failed) setError(`${plural(failed, "candidate")} couldn't be moved back. Refresh and check the board.`);
              else toast.show({ message: `${plural(ids.length, "candidate")} moved back`, tone: "info" });
            }),
        },
      });
    });
  };

  const moveMany = (stageId: string) => {
    const apps = selectedApps.filter((a) => a.stage_id !== stageId);
    if (!apps.length) return;
    const previous = new Map(apps.map((a) => [a.id, a.stage_id]));
    const ids = [...previous.keys()];
    setError(null);
    setSelected(new Set());
    startTransition(async () => {
      applyMove({ ids, stageId });
      const res = await moveApplications({ applicationIds: ids, stageId });
      if (res.error) {
        setError(res.error);
        return;
      }
      const moved = res.moved ?? [];
      toast.show({
        message: `Moved ${plural(moved.length, "candidate")} to ${stageName(stageId)}`,
        ...(moved.length
          ? {
              action: {
                label: "Undo",
                onClick: () =>
                  startTransition(async () => {
                    const results = await Promise.all(moved.map((id) => moveApplication({ applicationId: id, stageId: previous.get(id)! })));
                    const failed = results.filter((r) => r.error).length;
                    if (failed) setError(`${plural(failed, "candidate")} couldn't be moved back. Refresh and check the board.`);
                    else toast.show({ message: `${plural(moved.length, "candidate")} moved back`, tone: "info" });
                  }),
              },
            }
          : {}),
      });
    });
  };

  const confirmReject = (values: RejectValues) => {
    const job = rejecting;
    setRejecting(null);
    if (!job) return;
    if (job.ids.length === 1) {
      const app = optimistic.find((a) => a.id === job.ids[0]);
      setSelected((prev) => (prev.has(job.ids[0]) ? new Set([...prev].filter((id) => id !== job.ids[0])) : prev));
      if (app) send(app.id, job.stageId, app.candidates?.full_name ?? "Candidate", app.stage_id, values);
      return;
    }
    rejectMany(optimistic.filter((a) => job.ids.includes(a.id)), values);
  };

  const rejectingOne = rejecting?.ids.length === 1 ? optimistic.find((a) => a.id === rejecting.ids[0]) : undefined;

  const term = filter.trim().toLowerCase();
  const byStage = new Map(stages.map((s) => [s.id, [] as BoardApplication[]]));
  for (const a of optimistic) {
    if (term && !`${a.candidates?.full_name ?? ""} ${a.candidates?.email ?? ""}`.toLowerCase().includes(term)) continue;
    byStage.get(a.stage_id)?.push(a);
  }
  const stamp = (a: BoardApplication) => a.updated_at ?? a.created_at;
  // Overdue replies come first, longest overdue at the top, whatever the sort.
  const lateSince = (a: BoardApplication) => {
    const reply = replyDue(a.application_replies, { kind: stages.find((s) => s.id === a.stage_id)?.kind, withdrawn: Boolean(a.withdrawn_at) }, nowDate);
    return reply?.tone === "overdue" ? Date.parse(reply.dueAt) : Infinity;
  };
  const late = new Map(optimistic.map((a) => [a.id, lateSince(a)]));
  for (const list of byStage.values()) {
    list.sort((a, b) =>
      late.get(a.id) !== late.get(b.id)
        ? late.get(a.id)! - late.get(b.id)!
        : sort === "newest"
        ? b.created_at.localeCompare(a.created_at)
        : sort === "oldest"
          ? a.created_at.localeCompare(b.created_at)
          : stamp(a).localeCompare(stamp(b)),
    );
  }

  const visible = showClosed ? stages : stages.filter((s) => !CLOSED_KINDS.includes(s.kind));
  const hiddenCount = stages
    .filter((s) => CLOSED_KINDS.includes(s.kind))
    .reduce((n, s) => n + (byStage.get(s.id)?.length ?? 0), 0);
  const shownCount = [...byStage.values()].reduce((n, l) => n + l.length, 0);

  const onDrop = (e: DragEvent, stageId: string) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/x-wexley-application") || dragging;
    setOver(null);
    setDragging(null);
    if (id) move(id, stageId);
  };

  return (
    <div>
      {error && (
        <div className="mb-4 animate-shake">
          <Alert>{error}</Alert>
        </div>
      )}
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <svg viewBox="0 0 20 20" fill="none" className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-stone-400" aria-hidden="true">
              <circle cx="9" cy="9" r="5.75" stroke="currentColor" strokeWidth="1.5" />
              <path d="m13.5 13.5 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter by name or email"
              aria-label="Filter candidates"
              maxLength={100}
              className={cx(selectClass, "w-60 pl-8")}
            />
          </div>
          <label className="sr-only" htmlFor="board-sort">
            Sort cards
          </label>
          <select id="board-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={selectClass}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="waiting">Waiting longest</option>
          </select>
          {term && (
            <span className="animate-fade-in text-sm text-stone-500" role="status">
              {shownCount} {shownCount === 1 ? "match" : "matches"}
            </span>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm text-stone-600">
          <input type="checkbox" className="size-4 accent-brand-600" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />
          Show hired and rejected ({hiddenCount})
        </label>
      </div>

      {canMove && selectedApps.length > 0 ? (
        <div
          role="region"
          aria-label="Selected candidates"
          className="sticky top-2 z-10 mb-3 flex min-h-11 animate-fade-in flex-wrap items-center justify-between gap-2 rounded-lg bg-stone-900 px-3 py-2 text-sm text-white shadow-lg"
        >
          <span className="font-medium" role="status">
            {plural(selectedApps.length, "candidate")} selected
          </span>
          <span className="flex items-center gap-2">
            <button type="button" className="rounded-md px-2.5 py-1 text-stone-300 transition hover:bg-white/10 hover:text-white" onClick={() => setSelected(new Set())}>
              Clear
            </button>
            <label className="sr-only" htmlFor="board-bulk-move">
              Move selected to stage
            </label>
            <select
              id="board-bulk-move"
              value=""
              onChange={(e) => e.target.value && moveMany(e.target.value)}
              className={cx(selectClass, "h-7 border-stone-600 bg-stone-800 text-sm text-white")}
            >
              <option value="">Move to…</option>
              {stages
                .filter((s) => s.kind !== "rejected")
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
            {rejectedStage && (
              <button
                type="button"
                className="rounded-md bg-white px-3 py-1 font-semibold text-rose-700 transition hover:bg-rose-50"
                onClick={() => setRejecting({ ids: selectedApps.map((a) => a.id), stageId: rejectedStage.id })}
              >
                Reject selected
              </button>
            )}
          </span>
        </div>
      ) : (
        canMove && (
          // As tall as the selection bar, so ticking a card doesn't push the board down.
          <p className="mb-3 hidden min-h-11 items-center text-xs text-stone-500 sm:flex">
            Drag cards between columns, or use the stage menu on each card. Tick cards to move or reject several at once.
          </p>
        )
      )}

      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
        {visible.map((stage, col) => {
          const cards = byStage.get(stage.id) ?? [];
          const isOver = over === stage.id && dragging !== null;
          return (
            <section
              key={stage.id}
              aria-label={`${stage.name}, ${cards.length} candidates`}
              onDragOver={
                canMove
                  ? (e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (over !== stage.id) setOver(stage.id);
                    }
                  : undefined
              }
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === stage.id ? null : o));
              }}
              onDrop={canMove ? (e) => onDrop(e, stage.id) : undefined}
              style={{ animationDelay: `${col * 50}ms` }}
              className={cx(
                "flex w-72 shrink-0 animate-fade-up snap-start flex-col rounded-xl p-2 transition-all duration-200",
                isOver ? "bg-brand-50 ring-2 ring-brand-300 ring-inset" : "bg-stone-100/70",
              )}
            >
              <header className="flex items-center justify-between px-2 py-1.5">
                <span className="flex items-center gap-2">
                  <span className={cx("size-2 rounded-full", COLUMN_ACCENT[stage.kind])} aria-hidden="true" />
                  <StageBadge name={stage.name} kind={stage.kind} />
                </span>
                <span
                  key={cards.length}
                  className="min-w-6 animate-scale-in rounded-full bg-white px-1.5 text-center text-xs font-medium text-stone-600 tabular-nums ring-1 ring-stone-200"
                >
                  {cards.length}
                </span>
              </header>
              <ul className="mt-1 min-h-24 flex-1 space-y-2">
                {cards.map((a, i) => (
                  <Card
                    key={`${stage.id}:${a.id}`}
                    app={a}
                    stage={stage}
                    stages={stages}
                    canMove={canMove}
                    now={nowDate}
                    hydrated={hydrated}
                    dragging={dragging === a.id}
                    index={i}
                    onMove={(stageId) => move(a.id, stageId)}
                    selectable={canMove && stage.kind !== "rejected"}
                    selected={selected.has(a.id)}
                    onToggle={() => toggle(a.id)}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/x-wexley-application", a.id);
                      e.dataTransfer.effectAllowed = "move";
                      setDragging(a.id);
                    }}
                    onDragEnd={() => {
                      setDragging(null);
                      setOver(null);
                    }}
                  />
                ))}
                {cards.length === 0 && (
                  <li
                    className={cx(
                      "rounded-lg border border-dashed px-2 py-6 text-center text-xs transition-colors",
                      isOver ? "border-brand-300 text-brand-600" : "border-transparent text-stone-500",
                    )}
                  >
                    {isOver ? "Drop here" : term ? "No matches" : "No candidates"}
                  </li>
                )}
              </ul>
            </section>
          );
        })}
      </div>

      <RejectDialog
        open={rejecting !== null}
        count={rejecting?.ids.length ?? 1}
        who={rejectingOne?.candidates?.full_name}
        preview={
          rejectPreview
            ? { ...rejectPreview, firstName: rejecting?.ids.length === 1 ? firstNameOf(rejectingOne?.candidates?.full_name) : null }
            : null
        }
        feedback={
          rejectingOne
            ? { applicationId: rejectingOne.id, criteria: ratedCriteria((rejectingOne.interviews ?? []).flatMap((i) => i.scorecards ?? [])) }
            : null
        }
        onClose={() => setRejecting(null)}
        onConfirm={confirmReject}
      />
    </div>
  );
}

function Card({
  app: a,
  stage,
  stages,
  canMove,
  now,
  hydrated,
  dragging,
  index,
  onMove,
  selectable,
  selected,
  onToggle,
  onDragStart,
  onDragEnd,
}: {
  app: BoardApplication;
  stage: BoardStage;
  stages: BoardStage[];
  canMove: boolean;
  now: Date;
  hydrated: boolean;
  dragging: boolean;
  index: number;
  onMove: (stageId: string) => void;
  selectable: boolean;
  selected: boolean;
  onToggle: () => void;
  onDragStart: (e: DragEvent) => void;
  onDragEnd: () => void;
}) {
  const name = a.candidates?.full_name ?? "Unknown candidate";
  const since = a.updated_at ?? a.created_at;
  const daysInStage = Math.max(0, Math.floor((now.getTime() - new Date(since).getTime()) / DAY));
  const stale = !CLOSED_KINDS.includes(stage.kind) && daysInStage >= STALE_AFTER_DAYS;
  const reply = replyDue(a.application_replies, { kind: stage.kind, withdrawn: Boolean(a.withdrawn_at) }, now);
  const nextInterview = (a.interviews ?? [])
    .map((i) => i.scheduled_at)
    .filter((t): t is string => !!t && new Date(t) >= now)
    .sort()[0];

  return (
    <li
      draggable={canMove}
      onDragStart={canMove ? onDragStart : undefined}
      onDragEnd={canMove ? onDragEnd : undefined}
      style={{ animationDelay: `${Math.min(index, 10) * 30}ms` } as CSSProperties}
      className={cx(
        "group animate-card-in rounded-lg bg-white p-3 shadow-xs transition duration-200",
        canMove && "cursor-grab hover:shadow-md active:cursor-grabbing",
        dragging && "scale-[0.98] opacity-40",
        selected ? "ring-2 ring-brand-500" : cx("ring-1 ring-stone-200", canMove && "hover:ring-stone-300"),
      )}
    >
      <div className="flex items-start gap-2.5">
        {selectable ? (
          <span className="relative size-7 shrink-0">
            <Avatar
              name={name}
              className={cx(
                "size-7 text-[0.6875rem] transition group-hover:opacity-0 pointer-coarse:opacity-0",
                selected && "opacity-0",
              )}
            />
            <input
              type="checkbox"
              checked={selected}
              onChange={onToggle}
              aria-label={`Select ${name}`}
              className={cx(
                "absolute inset-0 m-auto size-4 cursor-pointer accent-brand-600 transition group-hover:opacity-100 focus:opacity-100 pointer-coarse:opacity-100",
                selected ? "opacity-100" : "opacity-0",
              )}
            />
          </span>
        ) : (
          <Avatar name={name} className="size-7 text-[0.6875rem] transition group-hover:bg-brand-100 group-hover:text-brand-700" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link
              href={`/dashboard/applications/${a.id}`}
              draggable={false}
              className="min-w-0 truncate text-sm font-medium text-stone-900 hover:text-brand-700"
            >
              {name}
            </Link>
            {a.ai_prefilled_fields.length > 0 && <AiBadge title="Applied with resume autofill" />}
            {a.withdrawn_at && (
              <span className="shrink-0 rounded-full bg-stone-100 px-1.5 py-0.5 text-[0.6875rem] font-medium text-stone-600" title="The candidate withdrew">
                Withdrawn
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-stone-500">{a.candidates?.email}</p>
        </div>
      </div>

      {(nextInterview || stale || reply) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {reply && <ReplyBadge reply={reply} />}
          {nextInterview && (
            <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[0.6875rem] font-medium text-brand-700">
              <svg viewBox="0 0 20 20" fill="none" className="size-3" aria-hidden="true">
                <path d="M4 6.5A1.5 1.5 0 0 1 5.5 5h9A1.5 1.5 0 0 1 16 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 15.5zM4 9h12" stroke="currentColor" strokeWidth="1.6" />
              </svg>
              <span suppressHydrationWarning>{hydrated ? formatLocal(nextInterview) : "Interview scheduled"}</span>
            </span>
          )}
          {stale && (
            <span
              title={`No stage change in ${daysInStage} days`}
              className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[0.6875rem] font-medium text-amber-800"
            >
              <span className="size-1.5 animate-pulse rounded-full bg-amber-500" aria-hidden="true" />
              {daysInStage}d in stage
            </span>
          )}
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-xs text-stone-500">Applied {timeAgo(a.created_at, now)}</span>
        {canMove && (
          <select
            aria-label={`Move ${a.candidates?.full_name ?? "candidate"} to stage`}
            value={a.stage_id}
            // A change made before hydration would be silently lost.
            disabled={!hydrated}
            onChange={(e) => onMove(e.target.value)}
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
  );
}
