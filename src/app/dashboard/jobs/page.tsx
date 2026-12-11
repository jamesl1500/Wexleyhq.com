import Link from "next/link";
import { Suspense } from "react";
import { Card, EmptyState, JobStatusBadge, PageHeader, Skeleton, buttonClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { requireRole } from "@/lib/dashboard/context";
import { formatDate, plural } from "@/lib/dashboard/format";
import { canManageJobs } from "@/lib/dashboard/permissions";
import { listJobs } from "@/lib/dashboard/queries";
import { JOB_STATUSES, type JobStatus } from "@/lib/dashboard/schemas";

export const metadata = { title: "Jobs" };

const FILTERS = [
  { value: "active", label: "Active" },
  { value: "open", label: "Open" },
  { value: "draft", label: "Drafts" },
  { value: "closed", label: "Closed" },
  { value: "archived", label: "Archived" },
] as const;

export default function JobsPage({ searchParams }: PageProps<"/dashboard/jobs">) {
  return (
    <Suspense fallback={<JobsSkeleton />}>
      <Jobs searchParams={searchParams} />
    </Suspense>
  );
}

async function Jobs({ searchParams }: { searchParams: PageProps<"/dashboard/jobs">["searchParams"] }) {
  const { org } = await requireRole("staff", "/dashboard/jobs");
  const params = await searchParams;
  const filter = FILTERS.some((f) => f.value === params.status) ? (params.status as (typeof FILTERS)[number]["value"]) : "active";

  const all = await listJobs(org.orgId);
  const jobs = all.filter((j) =>
    filter === "active" ? j.status !== "archived" : j.status === (filter as JobStatus),
  );
  const counts = Object.fromEntries(JOB_STATUSES.map((s) => [s, all.filter((j) => j.status === s).length]));
  const manage = canManageJobs(org.role);
  const now = new Date();

  return (
    <>
      <PageHeader
        title="Jobs"
        description={`${plural(counts.open ?? 0, "open role")} at ${org.orgName}.`}
        actions={
          <>
            <Link href={`/jobs/${org.orgSlug}`} className={buttonClass.secondary} target="_blank">
              Careers page ↗
            </Link>
            {manage && (
              <Link href="/dashboard/jobs/new" className={buttonClass.primary}>
                New job
              </Link>
            )}
          </>
        }
      />

      <nav aria-label="Filter jobs" className="mb-4 flex gap-1 overflow-x-auto border-b border-stone-200">
        {FILTERS.map((f) => {
          const count = f.value === "active" ? all.length - (counts.archived ?? 0) : (counts[f.value] ?? 0);
          return (
            <Link
              key={f.value}
              href={f.value === "active" ? "/dashboard/jobs" : `/dashboard/jobs?status=${f.value}`}
              aria-current={filter === f.value ? "page" : undefined}
              className={cx(
                "-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-200",
                filter === f.value ? "border-brand-600 text-stone-950" : "border-transparent text-stone-500 hover:text-stone-800",
              )}
            >
              {f.label} <span className="ml-1 text-stone-400 tabular-nums">{count}</span>
            </Link>
          );
        })}
      </nav>

      {jobs.length === 0 ? (
        all.length === 0 ? (
          <EmptyState
            title="No jobs yet"
            body="Create a role, add screening questions, and publish it to your careers page."
            action={
              manage && (
                <Link href="/dashboard/jobs/new" className={buttonClass.primary}>
                  Create your first job
                </Link>
              )
            }
          />
        ) : (
          <EmptyState title="Nothing here" body="No jobs match this filter." />
        )
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs font-medium text-stone-500">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium sm:px-5">
                  Role
                </th>
                <th scope="col" className="hidden px-4 py-2.5 font-medium md:table-cell">
                  Status
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">
                  Active
                </th>
                <th scope="col" className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">
                  New (7d)
                </th>
                <th scope="col" className="hidden px-4 py-2.5 text-right font-medium lg:table-cell">
                  Total
                </th>
                <th scope="col" className="hidden px-4 py-2.5 text-right font-medium sm:px-5 lg:table-cell">
                  Updated
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {jobs.map((j, i) => (
                <tr
                  key={j.id}
                  className="group relative animate-fade-up transition-colors hover:bg-brand-50/40"
                  style={{ animationDelay: `${Math.min(i, 15) * 30}ms` }}
                >
                  <td className="px-4 py-3 sm:px-5">
                    <Link
                      href={`/dashboard/jobs/${j.id}`}
                      className="inline-flex items-center gap-1 font-medium text-stone-900 group-hover:text-brand-700 after:absolute after:inset-0"
                    >
                      {j.title}
                      <span aria-hidden="true" className="-translate-x-1 text-brand-500 opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:opacity-100">
                        →
                      </span>
                    </Link>
                    <p className="mt-0.5 truncate text-xs text-stone-500">
                      {[j.department, j.location].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">
                    <JobStatusBadge status={j.status} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <span className="inline-flex items-center gap-2">
                      <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-stone-100 xl:block" aria-hidden="true">
                        <span
                          className="block h-full origin-left animate-grow-x rounded-full bg-brand-400"
                          style={{ width: `${j.total ? Math.max(4, (j.active / j.total) * 100) : 0}%` }}
                        />
                      </span>
                      {j.active}
                    </span>
                  </td>
                  <td className="hidden px-4 py-3 text-right tabular-nums sm:table-cell">
                    {j.new_this_week > 0 ? <span className="font-medium text-brand-700">+{j.new_this_week}</span> : "0"}
                  </td>
                  <td className="hidden px-4 py-3 text-right text-stone-500 tabular-nums lg:table-cell">{j.total}</td>
                  <td className="hidden px-4 py-3 text-right text-stone-500 sm:px-5 lg:table-cell">{formatDate(j.updated_at, now)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}

function JobsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading jobs">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-3 h-4 w-64" />
      <Skeleton className="mt-8 h-80 rounded-xl" />
    </div>
  );
}
