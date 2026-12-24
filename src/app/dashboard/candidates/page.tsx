import Link from "next/link";
import { Suspense } from "react";
import { inputClass } from "@/components/auth/form";
import { AutoSubmitSelect } from "@/components/dashboard/auto-submit";
import { EmptyState, PageHeader, Skeleton, buttonClass, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { requireRole } from "@/lib/dashboard/context";
import { isAdmin } from "@/lib/dashboard/permissions";
import { CANDIDATE_STAGE_FILTERS, getOrgSettings, listCandidates, listJobOptions, listSavedViews } from "@/lib/dashboard/queries";
import type { StageKind } from "@/lib/dashboard/schemas";
import { z } from "zod";
import { CandidateList, type CandidateRow } from "./candidate-list";
import { SavedViews } from "./saved-views";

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
  const { org, user } = await requireRole("staff", "/dashboard/candidates");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const page = Math.min(1000, Math.max(1, Number.parseInt(typeof params.page === "string" ? params.page : "1", 10) || 1));
  const stage = CANDIDATE_STAGE_FILTERS.find((k) => k === params.stage) ?? null;
  const jobId = typeof params.job === "string" && z.uuid().safeParse(params.job).success ? params.job : null;
  const [{ term, candidates, hasNext }, jobs, views, settings] = await Promise.all([
    listCandidates(org.orgId, q, page, { stage, jobId }),
    listJobOptions(org.orgId),
    listSavedViews(org.orgId, user.id),
    getOrgSettings(org.orgId),
  ]);
  const rows: CandidateRow[] = candidates.map((c) => ({
    id: c.id,
    full_name: c.full_name,
    email: c.email,
    location: c.location,
    created_at: c.created_at,
    applications: c.applications.map((a) => ({
      id: a.id,
      stageId: a.stage_id,
      jobTitle: a.jobs?.title ?? null,
      stageName: a.pipeline_stages?.name ?? null,
      stageKind: a.pipeline_stages?.kind ?? null,
    })),
  }));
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
      <SavedViews
        views={views}
        current={{ q: term || undefined, stage: stage ?? undefined, job: jobId ?? undefined }}
        canDeleteShared={isAdmin(org.role)}
      />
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
          className={cx(inputClass, "h-10! max-w-md border-stone-300")}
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
        <CandidateList
          key={`${term}|${stage}|${jobId}|${page}`}
          rows={rows}
          now={new Date().toISOString()}
          canAct
          rejectPreview={settings ? { message: settings.settings.rejectionMessage, company: settings.name } : null}
        />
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
