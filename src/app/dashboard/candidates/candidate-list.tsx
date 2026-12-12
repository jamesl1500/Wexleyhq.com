"use client";

import Link from "next/link";
import { useState, useTransition, type CSSProperties } from "react";
import { Alert } from "@/components/auth/form";
import { RejectDialog, type RejectPreview, type RejectValues } from "@/components/dashboard/reject-dialog";
import { useToast } from "@/components/dashboard/toast";
import { Avatar, Card, StageBadge, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { toCsv } from "@/lib/dashboard/csv";
import { formatDate, plural } from "@/lib/dashboard/format";
import { rejectedToast } from "@/lib/dashboard/rejection";
import type { StageKind } from "@/lib/dashboard/schemas";
import { moveApplication, moveApplications, rejectApplications } from "../actions/applications";

export type CandidateRow = {
  id: string;
  full_name: string;
  email: string;
  location: string | null;
  created_at: string;
  /** Newest first. Bulk actions act on the newest one. */
  applications: { id: string; stageId: string; jobTitle: string | null; stageName: string | null; stageKind: StageKind | null }[];
};

const MOVE_TARGETS: { kind: Exclude<StageKind, "rejected">; label: string }[] = [
  { kind: "applied", label: "Applied" },
  { kind: "screen", label: "Screen" },
  { kind: "interview", label: "Interview" },
  { kind: "offer", label: "Offer" },
  { kind: "hired", label: "Hired" },
];

/**
 * The candidates list. Tick rows to move their latest application to a stage,
 * reject them, or export them as CSV.
 */
export function CandidateList({
  rows,
  now,
  canAct,
  rejectPreview,
}: {
  rows: CandidateRow[];
  now: string;
  canAct: boolean;
  rejectPreview: Omit<RejectPreview, "firstName" | "jobTitle"> | null;
}) {
  const toast = useToast();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const nowDate = new Date(now);

  const picked = rows.filter((r) => selected.has(r.id) && r.applications[0]);
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /** Put each moved application back where it was. */
  const undo = (previous: Map<string, string>, ids: string[]) =>
    startTransition(async () => {
      const results = await Promise.all(ids.map((id) => moveApplication({ applicationId: id, stageId: previous.get(id)! })));
      const failed = results.filter((r) => r.error).length;
      if (failed) setError(`${plural(failed, "candidate")} couldn't be moved back. Refresh and check.`);
      else toast.show({ message: `${plural(ids.length, "candidate")} moved back`, tone: "info" });
    });

  const latest = () => {
    const apps = picked.map((r) => r.applications[0]);
    return { ids: apps.map((a) => a.id), previous: new Map(apps.map((a) => [a.id, a.stageId])) };
  };

  const move = (kind: Exclude<StageKind, "rejected">) => {
    const { ids, previous } = latest();
    setError(null);
    startTransition(async () => {
      const res = await moveApplications({ applicationIds: ids, kind });
      if (res.error) return setError(res.error);
      const moved = res.moved ?? [];
      setSelected(new Set());
      const label = MOVE_TARGETS.find((t) => t.kind === kind)?.label ?? kind;
      const skipped = ids.length - moved.length;
      toast.show({
        message: `Moved ${plural(moved.length, "candidate")} to ${label}${skipped ? ` (${skipped} already there or later)` : ""}`,
        ...(moved.length ? { action: { label: "Undo", onClick: () => undo(previous, moved) } } : {}),
      });
    });
  };

  const reject = (values: RejectValues) => {
    const { ids, previous } = latest();
    setRejecting(false);
    setError(null);
    startTransition(async () => {
      const res = await rejectApplications({ applicationIds: ids, ...values });
      if (res.error || res.fieldErrors) return setError(res.error ?? "We couldn't reject those candidates. Please try again.");
      setSelected(new Set());
      const count = res.rejected ?? 0;
      toast.show({
        message: rejectedToast(plural(count, "candidate"), values.timing),
        ...(count ? { action: { label: "Undo", onClick: () => undo(previous, ids) } } : {}),
      });
    });
  };

  const exportCsv = () => {
    const csv = toCsv(
      ["Name", "Email", "Location", "Job", "Stage", "First applied"],
      picked.map((r) => [r.full_name, r.email, r.location ?? "", r.applications[0]?.jobTitle ?? "", r.applications[0]?.stageName ?? "", r.created_at.slice(0, 10)]),
    );
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `candidates-${now.slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };

  const jobTitles = [...new Set(picked.map((r) => r.applications[0]?.jobTitle).filter(Boolean))];

  return (
    <>
      {error && (
        <div className="mb-3 animate-shake">
          <Alert>{error}</Alert>
        </div>
      )}

      {canAct && (
        <div
          className={cx(
            "sticky top-2 z-10 mb-2 flex min-h-11 flex-wrap items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition",
            picked.length ? "bg-stone-900 text-white shadow-lg" : "text-stone-500",
          )}
          role="region"
          aria-label="Bulk actions"
        >
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={allOnPage}
              onChange={() => setSelected(allOnPage ? new Set() : new Set(rows.map((r) => r.id)))}
              className="size-4 accent-brand-600"
              aria-label={allOnPage ? "Clear selection" : "Select everyone on this page"}
            />
            <span role="status" className={cx(picked.length > 0 && "font-medium")}>
              {picked.length ? `${plural(picked.length, "candidate")} selected` : "Select candidates to act on them together"}
            </span>
          </label>
          {picked.length > 0 && (
            <span className="ml-auto flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="bulk-move">
                Move to stage
              </label>
              <select
                id="bulk-move"
                value=""
                disabled={pending}
                onChange={(e) => e.target.value && move(e.target.value as Exclude<StageKind, "rejected">)}
                className={cx(selectClass, "h-8 border-stone-600 bg-stone-800 text-white")}
              >
                <option value="">Move to…</option>
                {MOVE_TARGETS.map((t) => (
                  <option key={t.kind} value={t.kind}>
                    {t.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={pending}
                onClick={() => setRejecting(true)}
                className="rounded-md bg-white px-3 py-1 font-semibold text-rose-700 transition hover:bg-rose-50"
              >
                Reject
              </button>
              <button type="button" onClick={exportCsv} className="rounded-md px-2.5 py-1 text-stone-200 transition hover:bg-white/10 hover:text-white">
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="rounded-md px-2.5 py-1 text-stone-300 transition hover:bg-white/10 hover:text-white"
              >
                Clear
              </button>
            </span>
          )}
        </div>
      )}

      <Card className="divide-y divide-stone-100">
        {rows.map((c, i) => {
          const latestApp = c.applications[0];
          const on = selected.has(c.id);
          return (
            <div
              key={c.id}
              className={cx(
                "flex animate-fade-up flex-col gap-2 px-4 py-3 transition sm:flex-row sm:items-center sm:gap-4 sm:px-5",
                on ? "bg-brand-50/60" : "hover:bg-stone-50/70",
              )}
              style={{ animationDelay: `${Math.min(i, 15) * 25}ms` } as CSSProperties}
            >
              <div className="flex items-center gap-3">
                {canAct && (
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={!latestApp}
                    onChange={() => toggle(c.id)}
                    aria-label={`Select ${c.full_name}`}
                    className="size-4 accent-brand-600"
                  />
                )}
                <Avatar name={c.full_name} className="hidden sm:inline-flex" />
              </div>
              <div className="min-w-0 flex-1">
                {latestApp ? (
                  <Link href={`/dashboard/applications/${latestApp.id}`} className="text-sm font-medium text-stone-900 hover:text-brand-700">
                    {c.full_name}
                  </Link>
                ) : (
                  <span className="text-sm font-medium text-stone-900">{c.full_name}</span>
                )}
                <p className="truncate text-sm text-stone-500">
                  {c.email}
                  {c.location ? ` · ${c.location}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                {c.applications.slice(0, 3).map((a) => (
                  <Link key={a.id} href={`/dashboard/applications/${a.id}`} className="flex items-center gap-1.5 text-xs text-stone-600 hover:text-stone-900">
                    <span className="max-w-40 truncate">{a.jobTitle}</span>
                    {a.stageName && a.stageKind && <StageBadge name={a.stageName} kind={a.stageKind} />}
                  </Link>
                ))}
                {c.applications.length > 3 && <span className="text-xs text-stone-500">+{c.applications.length - 3} more</span>}
              </div>
              <span className="hidden w-16 text-right text-xs text-stone-500 sm:block">{formatDate(c.created_at, nowDate)}</span>
            </div>
          );
        })}
      </Card>

      {canAct && (
        <RejectDialog
          open={rejecting}
          count={picked.length}
          who={picked.length === 1 ? picked[0].full_name : null}
          preview={
            rejectPreview
              ? { ...rejectPreview, jobTitle: jobTitles.length === 1 ? jobTitles[0]! : "[job title]", firstName: null }
              : null
          }
          onClose={() => setRejecting(false)}
          onConfirm={reject}
        />
      )}
    </>
  );
}

