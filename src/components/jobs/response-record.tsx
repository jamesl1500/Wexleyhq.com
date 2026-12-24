import { cx } from "@/components/marketing/ui";
import type { ResponseRecord as Record } from "@/lib/replies";

/** "Replies to 96% of applicants, usually within 4 days." Nothing until there's enough to go on. */
export function ResponseRecord({ record, className }: { record: Record | null; className?: string }) {
  if (!record?.headline) return null;
  const { percent, usually } = record.headline;
  return (
    <div className={cx("text-sm text-stone-600", className)}>
      <p>
        <span className="font-semibold text-stone-950">Replies to {percent}% of applicants</span>
        {usually && `, ${usually}`}
      </p>
      <p className="mt-0.5 text-xs text-stone-500">
        Measured by Wexley from emails sent within 14 days of applying. {record.applicants.toLocaleString("en-US")} applicants over 90 days.
      </p>
    </div>
  );
}
