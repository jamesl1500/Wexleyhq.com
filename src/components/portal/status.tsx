import { cx } from "@/components/marketing/ui";
import { PROGRESS_STEPS, STATUS_COPY, progressIndex, type PortalStatus } from "@/lib/portal/model";

const TONE: Record<(typeof STATUS_COPY)[PortalStatus]["tone"], string> = {
  neutral: "bg-stone-100 text-stone-700 ring-stone-200",
  active: "bg-sky-50 text-sky-800 ring-sky-200",
  good: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  closed: "bg-stone-100 text-stone-500 ring-stone-200",
};

export function StatusPill({ status, className }: { status: PortalStatus; className?: string }) {
  const copy = STATUS_COPY[status];
  return (
    <span
      className={cx(
        "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-medium ring-1 ring-inset",
        TONE[copy.tone],
        className,
      )}
    >
      {copy.label}
    </span>
  );
}

/** Applied → Review → Interviews → Offer, filled up to the current step. */
export function ProgressTracker({ status, compact = false }: { status: PortalStatus; compact?: boolean }) {
  const current = progressIndex(status);
  if (current < 0) return null;

  if (compact) {
    return (
      <div className="flex gap-1" aria-hidden="true">
        {PROGRESS_STEPS.map((step, i) => (
          <span key={step.key} className={cx("h-1 flex-1 rounded-full", i <= current ? "bg-(--accent)" : "bg-stone-200")} />
        ))}
      </div>
    );
  }

  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Application progress">
      {PROGRESS_STEPS.map((step, i) => {
        const done = i < current || current >= PROGRESS_STEPS.length;
        const here = i === current;
        return (
          <li key={step.key} aria-current={here ? "step" : undefined}>
            <span
              className={cx(
                "block h-1.5 rounded-full transition-colors",
                done || here ? "bg-(--accent)" : "bg-stone-200",
                here && "animate-grow-x origin-left",
              )}
            />
            <span className={cx("mt-2 block text-xs", here ? "font-semibold text-stone-900" : done ? "text-stone-700" : "text-stone-400")}>
              {step.label}
              {done && <span className="sr-only"> (done)</span>}
              {here && <span className="sr-only"> (current)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function OrgBadge({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx("flex size-10 shrink-0 items-center justify-center rounded-lg bg-(--accent) font-semibold text-white", className)}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
