"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { formatLocal, useHydrated } from "@/components/dashboard/motion";
import { Avatar, StageBadge, buttonClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import type { StageKind } from "@/lib/dashboard/schemas";
import { RecommendationPill } from "../applications/[id]/interviews";

export type InterviewRow = {
  id: string;
  title: string;
  scheduled_at: string | null;
  duration_minutes: number;
  meeting_url: string | null;
  interviewerNames: string[];
  applications: {
    id: string;
    candidates: { full_name: string } | null;
    jobs: { title: string } | null;
    pipeline_stages: { name: string; kind: StageKind } | null;
  } | null;
  myScorecard: { recommendation: string | null; submitted_at: string | null } | null;
  mine: boolean;
};

const UTC_DAY = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });

/** Interviews grouped by day in the viewer's time zone (UTC until hydrated). */
export function InterviewList({
  rows,
  now,
  emptyText,
  scorecardsEnabled = true,
}: {
  rows: InterviewRow[];
  now: string;
  emptyText: string;
  /** False on Starter, where scorecards need an upgrade. */
  scorecardsEnabled?: boolean;
}) {
  const hydrated = useHydrated();
  const nowDate = new Date(now);
  if (rows.length === 0) return <p className="rounded-xl border border-dashed border-stone-300 bg-white px-6 py-10 text-center text-sm text-stone-500">{emptyText}</p>;

  const dayKey = (iso: string) => {
    const d = new Date(iso);
    return hydrated ? d.toDateString() : d.toISOString().slice(0, 10);
  };
  const dayLabel = (iso: string) => {
    const d = new Date(iso);
    if (!hydrated) return UTC_DAY.format(d);
    const today = new Date(nowDate);
    const diff = Math.round((new Date(d.toDateString()).getTime() - new Date(today.toDateString()).getTime()) / 86_400_000);
    if (diff === 0) return "Today";
    if (diff === 1) return "Tomorrow";
    if (diff === -1) return "Yesterday";
    return d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  };

  const groups: { key: string; label: string; rows: InterviewRow[] }[] = [];
  for (const r of rows) {
    const key = r.scheduled_at ? dayKey(r.scheduled_at) : "unscheduled";
    let group = groups.find((g) => g.key === key);
    if (!group) {
      group = { key, label: r.scheduled_at ? dayLabel(r.scheduled_at) : "No time set", rows: [] };
      groups.push(group);
    }
    group.rows.push(r);
  }

  let n = 0;
  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <section key={g.key}>
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-stone-500 uppercase" suppressHydrationWarning>
            {g.label}
          </h3>
          <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl bg-white ring-1 ring-stone-200">
            {g.rows.map((r) => {
              const i = n++;
              const start = r.scheduled_at ? new Date(r.scheduled_at) : null;
              const end = start ? new Date(start.getTime() + r.duration_minutes * 60_000) : null;
              const live = start && end ? start <= nowDate && nowDate <= end : false;
              const past = end ? end < nowDate : false;
              const app = r.applications;
              return (
                <li
                  key={r.id}
                  className="flex animate-fade-up flex-col gap-3 px-4 py-3.5 transition hover:bg-stone-50/70 sm:flex-row sm:items-center sm:gap-4 sm:px-5"
                  style={{ animationDelay: `${Math.min(i, 12) * 35}ms` } as CSSProperties}
                >
                  <div className="w-24 shrink-0 text-sm tabular-nums">
                    <p className="font-semibold text-stone-900" suppressHydrationWarning>
                      {r.scheduled_at ? (hydrated ? formatLocal(r.scheduled_at, "time") : r.scheduled_at.slice(11, 16) + " UTC") : "—"}
                    </p>
                    <p className="text-xs text-stone-500">{r.duration_minutes} min</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      {app ? (
                        <Link href={`/dashboard/applications/${app.id}`} className="font-medium text-stone-900 hover:text-brand-700">
                          {app.candidates?.full_name ?? "Candidate"}
                        </Link>
                      ) : (
                        <span className="font-medium text-stone-900">Candidate</span>
                      )}
                      <span className="text-stone-400">·</span>
                      <span className="text-stone-600">{r.title}</span>
                      {live && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[0.6875rem] font-medium text-rose-700 ring-1 ring-rose-200">
                          <span className="size-1.5 animate-pulse rounded-full bg-rose-500" aria-hidden="true" />
                          Now
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
                      {app?.jobs?.title}
                      {app?.pipeline_stages && <StageBadge name={app.pipeline_stages.name} kind={app.pipeline_stages.kind} />}
                      <span className="flex items-center gap-1">
                        <span className="flex -space-x-1">
                          {r.interviewerNames.slice(0, 4).map((name, k) => (
                            <span key={k} className="rounded-full ring-2 ring-white">
                              <Avatar name={name} className="size-5 text-[0.5625rem]" />
                            </span>
                          ))}
                        </span>
                        {r.interviewerNames.join(", ")}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {r.mine && r.myScorecard?.submitted_at && <RecommendationPill value={r.myScorecard.recommendation} />}
                    {scorecardsEnabled && r.mine && past && !r.myScorecard?.submitted_at && app && (
                      <Link href={`/dashboard/applications/${app.id}`} className={cx(buttonClass.primary, "h-8")}>
                        Write scorecard
                      </Link>
                    )}
                    {!past && r.meeting_url && (
                      <a
                        href={r.meeting_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cx(live ? buttonClass.primary : buttonClass.secondary, "h-8")}
                      >
                        Join ↗
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
