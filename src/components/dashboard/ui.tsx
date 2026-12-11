import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/marketing/ui";
import { initials } from "@/lib/dashboard/format";
import type { JobStatus, StageKind } from "@/lib/dashboard/schemas";

export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-8">
      {back && (
        <Link href={back.href} className="mb-3 inline-flex items-center gap-1 text-sm text-stone-500 hover:text-stone-900">
          <span aria-hidden="true">←</span> {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-stone-950">{title}</h1>
          {description && <div className="mt-1.5 text-sm text-stone-600">{description}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-xl bg-white ring-1 ring-stone-200", className)}>{children}</div>;
}

export function EmptyState({ title, body, action }: { title: string; body: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
      <p className="font-medium text-stone-900">{title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-stone-600">{body}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

const STATUS_STYLES: Record<JobStatus, string> = {
  open: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  draft: "bg-stone-100 text-stone-700 ring-stone-200",
  closed: "bg-amber-50 text-amber-800 ring-amber-200",
  archived: "bg-stone-50 text-stone-500 ring-stone-200",
};

export const STATUS_LABELS: Record<JobStatus, string> = {
  open: "Open",
  draft: "Draft",
  closed: "Closed",
  archived: "Archived",
};

export function JobStatusBadge({ status }: { status: JobStatus }) {
  return (
    <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1", STATUS_STYLES[status])}>
      {STATUS_LABELS[status]}
    </span>
  );
}

const STAGE_STYLES: Record<StageKind, string> = {
  applied: "bg-sky-50 text-sky-700 ring-sky-200",
  screen: "bg-violet-50 text-violet-700 ring-violet-200",
  interview: "bg-brand-50 text-brand-700 ring-brand-200",
  offer: "bg-amber-50 text-amber-800 ring-amber-200",
  hired: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rejected: "bg-stone-100 text-stone-600 ring-stone-200",
};

export function StageBadge({ name, kind }: { name: string; kind: StageKind }) {
  return (
    <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1", STAGE_STYLES[kind])}>
      {name}
    </span>
  );
}

export function Avatar({ name, className }: { name: string | null | undefined; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-stone-100 text-xs font-semibold text-stone-600",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export function AiBadge({ title = "Filled from the resume by AI and confirmed by the candidate" }: { title?: string }) {
  return (
    <span
      title={title}
      className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-1.5 py-0.5 text-[0.6875rem] font-medium text-brand-700 ring-1 ring-brand-200"
    >
      <svg viewBox="0 0 12 12" className="size-2.5" fill="currentColor" aria-hidden="true">
        <path d="M6 0l1.4 4.6L12 6l-4.6 1.4L6 12 4.6 7.4 0 6l4.6-1.4z" />
      </svg>
      AI
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded bg-stone-200/70", className)} />;
}

export const buttonClass = {
  primary:
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-wait disabled:opacity-70",
  secondary:
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-white px-3.5 text-sm font-medium text-stone-800 ring-1 ring-stone-300 transition ring-inset hover:bg-stone-50 disabled:cursor-wait disabled:opacity-70",
  danger:
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-white px-3.5 text-sm font-medium text-rose-700 ring-1 ring-rose-200 transition ring-inset hover:bg-rose-50 disabled:cursor-wait disabled:opacity-70",
  ghost:
    "inline-flex h-8 items-center justify-center rounded-md px-2.5 text-sm font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900 disabled:opacity-50",
} as const;

export const selectClass =
  "h-9 rounded-lg border border-stone-300 bg-white pr-8 pl-3 text-sm text-stone-900 shadow-sm outline-none focus:border-brand-500 focus:ring-3 focus:ring-brand-100 disabled:bg-stone-50";
