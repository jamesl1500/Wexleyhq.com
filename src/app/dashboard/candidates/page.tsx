import Link from "next/link";
import { Suspense } from "react";
import { inputClass } from "@/components/auth/form";
import { AutoSubmitSelect } from "@/components/dashboard/auto-submit";
import { Avatar, Card, EmptyState, PageHeader, Skeleton, StageBadge, buttonClass, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { requireRole } from "@/lib/dashboard/context";
import { formatDate } from "@/lib/dashboard/format";
import { CANDIDATE_STAGE_FILTERS, listCandidates, listJobOptions } from "@/lib/dashboard/queries";
import type { StageKind } from "@/lib/dashboard/schemas";
import { z } from "zod";
import type { CSSProperties } from "react";

const STAGE_LABELS: Record<StageKind, string> = {
  applied: "Applied",
  screen: "Screen",
  interview: "Interview",
  offer: "Offer",
  hired: "Hired",
  rejected: "Rejected",
};

export const metadata = { title: "Candidates" };

export default function CandidatesPage({ searchParams }: PageProps<"/dashboard/candidates">) {
  return (
    <>
      <PageHeader title="Candidates" description="Everyone who has applied to any of your jobs." />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Candidates searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Candidates({ searchParams }: { searchParams: PageProps<"/dashboard/candidates">["searchParams"] }) {
  const { org } = await requireRole("staff", "/dashboard/candidates");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const page = Math.min(1000, Math.max(1, Number.parseInt(typeof params.page === "string" ? params.page : "1", 10) || 1));
  const stage = CANDIDATE_STAGE_FILTERS.find((k) => k === params.stage) ?? null;
  const jobId = typeof params.job === "string" && z.uuid().safeParse(params.job).success ? params.job : null;
  const [{ term, candidates, hasNext }, jobs] = await Promise.all([
    listCandidates(org.orgId, q, page, { stage, jobId }),
    listJobOptions(org.orgId),
  ]);
  const now = new Date();
  const filtered = Boolean(term || stage || jobId);

  const href = (overrides: { page?: number; stage?: StageKind | null }) => {
    const sp = new URLSearchParams();
    if (term) sp.set("q", term);
    const st = "stage" in overrides ? overrides.stage : stage;
    if (st) sp.set("stage", st);
    if (jobId) sp.set("job", jobId);
    if (overrides.page && overrides.page > 1) sp.set("page", String(overrides.page));
    const s = sp.toString();
    return s ? `/dashboard/candidates?${s}` : "/dashboard/candidates";
  };
  const pageHref = (p: number) => href({ page: p });

  return (
    <>
      <form role="search" action="/dashboard/candidates" className="mb-3 flex flex-wrap gap-2">
        {stage && <input type="hidden" name="stage" value={stage} />}
        <label htmlFor="q" className="sr-only">
          Search candidates
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={term}
          maxLength={100}
          placeholder="Search by name or email"
          className={cx(inputClass, "h-10 max-w-md border-stone-300")}
        />
        <label htmlFor="job" className="sr-only">
          Job
        </label>
        <AutoSubmitSelect id="job" name="job" defaultValue={jobId ?? ""} className={cx(selectClass, "h-10 max-w-60")}>
          <option value="">All jobs</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title}
              {j.status !== "open" ? ` (${j.status})` : ""}
            </option>
          ))}
        </AutoSubmitSelect>
        <button type="submit" className={cx(buttonClass.secondary, "h-10")}>
          Search
        </button>
        {filtered && (
          <Link href="/dashboard/candidates" className={cx(buttonClass.ghost, "h-10")}>
            Clear
          </Link>
        )}
      </form>

      <nav aria-label="Filter by stage" className="mb-4 flex flex-wrap gap-1.5">
        {([null, ...CANDIDATE_STAGE_FILTERS] as (StageKind | null)[]).map((k) => {
          const on = stage === k;
          return (
            <Link
              key={k ?? "all"}
              href={href({ stage: k })}
              aria-current={on ? "page" : undefined}
              className={cx(
                "rounded-full px-3 py-1 text-sm font-medium ring-1 transition duration-150 active:scale-95",
                on ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-600 ring-stone-200 hover:text-stone-900 hover:ring-stone-300",
              )}
            >
              {k ? STAGE_LABELS[k] : "All stages"}
            </Link>
          );
        })}
      </nav>

      {candidates.length === 0 ? (
        filtered ? (
          <EmptyState
            title="No matches"
            body={term ? `Nobody matches “${term}” with these filters. Try part of a name or an email address.` : "Nobody matches these filters."}
            action={
              <Link href="/dashboard/candidates" className={buttonClass.secondary}>
                Clear filters
              </Link>
            }
          />
        ) : (
          <EmptyState title="No candidates yet" body="Candidates appear here as soon as they apply to one of your jobs." />
        )
      ) : (
        <Card className="divide-y divide-stone-100">
          {candidates.map((c, i) => {
            const latest = c.applications[0];
            return (
              <div
                key={c.id}
                className="flex animate-fade-up flex-col gap-2 px-4 py-3 transition hover:bg-stone-50/70 sm:flex-row sm:items-center sm:gap-4 sm:px-5"
                style={{ animationDelay: `${Math.min(i, 15) * 25}ms` } as CSSProperties}
              >
                <Avatar name={c.full_name} className="hidden sm:inline-flex" />
                <div className="min-w-0 flex-1">
                  {latest ? (
                    <Link href={`/dashboard/applications/${latest.id}`} className="text-sm font-medium text-stone-900 hover:text-brand-700">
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
                      <span className="max-w-40 truncate">{a.jobs?.title}</span>
                      {a.pipeline_stages && <StageBadge name={a.pipeline_stages.name} kind={a.pipeline_stages.kind} />}
                    </Link>
                  ))}
                  {c.applications.length > 3 && <span className="text-xs text-stone-500">+{c.applications.length - 3} more</span>}
                </div>
                <span className="hidden w-16 text-right text-xs text-stone-500 sm:block">{formatDate(c.created_at, now)}</span>
              </div>
            );
          })}
        </Card>
      )}

      {(page > 1 || hasNext) && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className={buttonClass.secondary}>
              ← Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-stone-500">Page {page}</span>
          {hasNext ? (
            <Link href={pageHref(page + 1)} className={buttonClass.secondary}>
              Next →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
