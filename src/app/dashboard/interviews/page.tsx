import Link from "next/link";
import { Suspense } from "react";
import { Card, PageHeader, Skeleton } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { requireRole } from "@/lib/dashboard/context";
import { plural } from "@/lib/dashboard/format";
import { isStaff } from "@/lib/dashboard/permissions";
import { getOrgPlan, listInterviews } from "@/lib/dashboard/queries";
import { planIncludes } from "@/lib/billing/plans";
import { InterviewList, type InterviewRow } from "./interview-list";

export const metadata = { title: "Interviews" };

export default function InterviewsPage({ searchParams }: PageProps<"/dashboard/interviews">) {
  return (
    <Suspense fallback={<InterviewsSkeleton />}>
      <Interviews searchParams={searchParams} />
    </Suspense>
  );
}

/** How long after an interview it still shows under "Recent". */
const RECENT_DAYS = 14;

async function Interviews({ searchParams }: { searchParams: PageProps<"/dashboard/interviews">["searchParams"] }) {
  const { user, org } = await requireRole("member", "/dashboard/interviews");
  const params = await searchParams;
  const staff = isStaff(org.role);
  const scope = staff && params.scope === "all" ? "all" : "mine";
  const now = new Date();
  const recentSince = now.getTime() - RECENT_DAYS * 86_400_000;
  const [rows, plan] = await Promise.all([listInterviews(org.orgId, user.id, scope, new Date(recentSince)), getOrgPlan(org.orgId)]);
  const scorecardsEnabled = planIncludes(plan, "scorecards");

  const view: InterviewRow[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    scheduled_at: r.scheduled_at,
    duration_minutes: r.duration_minutes,
    meeting_url: r.meeting_url,
    interviewerNames: r.interviewerNames,
    applications: r.applications,
    myScorecard: r.myScorecard,
    mine: r.interviewer_ids.includes(user.id),
  }));
  const endOf = (r: InterviewRow) => (r.scheduled_at ? new Date(r.scheduled_at).getTime() + r.duration_minutes * 60_000 : null);
  const upcoming = view.filter((r) => {
    const end = endOf(r);
    return end === null || end >= now.getTime();
  });
  const past = view.filter((r) => {
    const end = endOf(r);
    return end !== null && end < now.getTime();
  });
  const owed = scorecardsEnabled ? past.filter((r) => r.mine && !r.myScorecard?.submitted_at) : [];
  const recent = [...past].reverse();

  return (
    <>
      <PageHeader
        title="Interviews"
        description={
          scope === "mine"
            ? `Your interviews at ${org.orgName}. Times are shown in your time zone.`
            : `Every interview at ${org.orgName}. Times are shown in your time zone.`
        }
        actions={
          staff && (
            <div className="flex rounded-lg bg-stone-100 p-0.5 text-sm" role="tablist" aria-label="Whose interviews">
              {(["mine", "all"] as const).map((s) => (
                <Link
                  key={s}
                  role="tab"
                  aria-selected={scope === s}
                  href={s === "mine" ? "/dashboard/interviews" : "/dashboard/interviews?scope=all"}
                  className={cx(
                    "rounded-md px-3 py-1.5 font-medium transition",
                    scope === s ? "bg-white text-stone-950 shadow-sm" : "text-stone-600 hover:text-stone-900",
                  )}
                >
                  {s === "mine" ? "Mine" : "Everyone"}
                </Link>
              ))}
            </div>
          )
        }
      />

      {owed.length > 0 && (
        <Card className="mb-8 animate-fade-up border-l-4 border-l-amber-400 p-5">
          <h2 className="text-sm font-semibold text-stone-950">
            {plural(owed.length, "scorecard")} waiting on you
          </h2>
          <p className="mt-0.5 text-sm text-stone-600">Feedback is most useful while the interview is fresh.</p>
          <div className="mt-4">
            <InterviewList rows={owed} now={now.toISOString()} emptyText="" />
          </div>
        </Card>
      )}

      <section>
        <h2 className="mb-3 text-base font-semibold text-stone-950">
          Upcoming <span className="font-normal text-stone-500">({upcoming.length})</span>
        </h2>
        <InterviewList
          rows={upcoming}
          now={now.toISOString()}
          emptyText={
            staff
              ? "Nothing scheduled. Schedule interviews from a candidate's page."
              : "Nothing scheduled. When a recruiter adds you to an interview, it shows up here."
          }
        />
      </section>

      {recent.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-base font-semibold text-stone-950">
            Last {RECENT_DAYS} days <span className="font-normal text-stone-500">({recent.length})</span>
          </h2>
          <InterviewList rows={recent} now={now.toISOString()} emptyText="" scorecardsEnabled={scorecardsEnabled} />
        </section>
      )}
    </>
  );
}

function InterviewsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading interviews">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="mt-3 h-4 w-80" />
      <Skeleton className="mt-10 h-5 w-32" />
      <Skeleton className="mt-3 h-64 rounded-xl" />
    </div>
  );
}
