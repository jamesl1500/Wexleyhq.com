import Link from "next/link";
import { Suspense } from "react";
import { inputClass } from "@/components/auth/form";
import { Card, EmptyState, PageHeader, Skeleton, StageBadge, buttonClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { requireRole } from "@/lib/dashboard/context";
import { formatDate } from "@/lib/dashboard/format";
import { listCandidates } from "@/lib/dashboard/queries";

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
  const { term, candidates, hasNext } = await listCandidates(org.orgId, q, page);
  const now = new Date();

  const pageHref = (p: number) => {
    const sp = new URLSearchParams();
    if (term) sp.set("q", term);
    if (p > 1) sp.set("page", String(p));
    const s = sp.toString();
    return s ? `/dashboard/candidates?${s}` : "/dashboard/candidates";
  };

  return (
    <>
      <form role="search" action="/dashboard/candidates" className="mb-4 flex gap-2">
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
        <button type="submit" className={cx(buttonClass.secondary, "h-10")}>
          Search
        </button>
      </form>

      {candidates.length === 0 ? (
        term ? (
          <EmptyState title="No matches" body={`Nobody matches “${term}”. Try part of a name or an email address.`} />
        ) : (
          <EmptyState title="No candidates yet" body="Candidates appear here as soon as they apply to one of your jobs." />
        )
      ) : (
        <Card className="divide-y divide-stone-100">
          {candidates.map((c) => {
            const latest = c.applications[0];
            return (
              <div key={c.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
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
