import Link from "next/link";
import { Suspense } from "react";
import { Alert } from "@/components/auth/form";
import { AiBadge, Card, EmptyState, PageHeader, Skeleton, StageBadge, buttonClass } from "@/components/dashboard/ui";
import { Check, cx } from "@/components/marketing/ui";
import { getDashboardContext } from "@/lib/dashboard/context";
import { timeAgo } from "@/lib/dashboard/format";
import { canManageJobs, isAdmin, isStaff } from "@/lib/dashboard/permissions";
import { getOverview } from "@/lib/dashboard/queries";

export const metadata = { title: "Overview" };

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}

async function Overview({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  const { user, org } = await getDashboardContext();
  const params = await searchParams;
  const firstName = user.fullName?.split(" ")[0];

  if (!isStaff(org.role)) {
    return (
      <>
        {params.joined === "1" && <JoinedAlert orgName={org.orgName} />}
        <PageHeader title={firstName ? `Hi ${firstName}` : "Welcome"} description={`You're an interviewer at ${org.orgName}.`} />
        <EmptyState
          title="Nothing to review yet"
          body="When a recruiter adds you to an interview, the candidate and your scorecard will appear here."
        />
      </>
    );
  }

  const { stats, recent } = await getOverview(org.orgId);
  const now = new Date();

  return (
    <>
      {params.welcome === "1" && (
        <div className="mb-6">
          <Alert tone="success">Your workspace is set up. Welcome to Wexley!</Alert>
        </div>
      )}
      {params.joined === "1" && <JoinedAlert orgName={org.orgName} />}

      <PageHeader
        title={firstName ? `Hi ${firstName}` : "Welcome"}
        description={`Here's what's happening at ${org.orgName}.`}
        actions={
          canManageJobs(org.role) && (
            <Link href="/dashboard/jobs/new" className={buttonClass.primary}>
              New job
            </Link>
          )
        }
      />

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Open jobs" value={stats.openJobs} href="/dashboard/jobs" />
        <Stat label="Active candidates" value={stats.activeApplications} href="/dashboard/candidates" />
        <Stat label="New this week" value={stats.newThisWeek} />
        <Stat label="Hired this month" value={stats.hiredThisMonth} />
      </dl>

      {stats.openJobs === 0 && recent.length === 0 ? (
        <GettingStarted orgSlug={org.orgSlug} canManageJobs={canManageJobs(org.role)} canInvite={isAdmin(org.role)} />
      ) : (
        <section className="mt-10">
          <h2 className="text-base font-semibold text-stone-950">Latest applications</h2>
          {recent.length === 0 ? (
            <p className="mt-3 text-sm text-stone-600">No applications yet. Share your careers page to get the first ones in.</p>
          ) : (
            <Card className="mt-3 divide-y divide-stone-100">
              {recent.map((a) => (
                <Link
                  key={a.id}
                  href={`/dashboard/applications/${a.id}`}
                  className="flex items-center gap-4 px-4 py-3 transition hover:bg-stone-50 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate text-sm font-medium text-stone-900">
                      {a.candidates?.full_name ?? "Unknown candidate"}
                      {a.ai_prefilled_fields.length > 0 && <AiBadge title="Applied with resume autofill" />}
                    </p>
                    <p className="truncate text-sm text-stone-500">{a.jobs?.title}</p>
                  </div>
                  {a.pipeline_stages && <StageBadge name={a.pipeline_stages.name} kind={a.pipeline_stages.kind} />}
                  <span className="hidden w-20 text-right text-xs text-stone-500 sm:block">{timeAgo(a.created_at, now)}</span>
                </Link>
              ))}
            </Card>
          )}
        </section>
      )}
    </>
  );
}

function JoinedAlert({ orgName }: { orgName: string }) {
  return (
    <div className="mb-6">
      <Alert tone="success">You&apos;ve joined {orgName}.</Alert>
    </div>
  );
}

function Stat({ label, value, href }: { label: string; value: number; href?: string }) {
  const body = (
    <>
      <dt className="text-sm text-stone-500">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tracking-tight text-stone-950 tabular-nums">{value.toLocaleString("en-US")}</dd>
    </>
  );
  return href ? (
    <Link href={href} className="rounded-xl bg-white p-4 ring-1 ring-stone-200 transition hover:ring-stone-300">
      {body}
    </Link>
  ) : (
    <div className="rounded-xl bg-white p-4 ring-1 ring-stone-200">{body}</div>
  );
}

function GettingStarted({ orgSlug, canManageJobs, canInvite }: { orgSlug: string; canManageJobs: boolean; canInvite: boolean }) {
  const steps = [
    { done: true, title: "Create your workspace", body: "You're in." },
    ...(canManageJobs
      ? [{ done: false, title: "Open your first role", body: "Write the posting, add screening questions, publish.", href: "/dashboard/jobs/new", cta: "Create a job" }]
      : []),
    ...(canInvite
      ? [{ done: false, title: "Invite your team", body: "Recruiters, hiring managers and interviewers.", href: "/dashboard/team", cta: "Invite" }]
      : []),
    { done: false, title: "Share your careers page", body: "Every open role is listed here automatically.", href: `/jobs/${orgSlug}`, cta: "View page" },
  ];
  return (
    <section className="mt-10">
      <h2 className="text-base font-semibold text-stone-950">Get set up</h2>
      <Card className="mt-3 divide-y divide-stone-100">
        {steps.map((s) => (
          <div key={s.title} className="flex items-start gap-4 p-4 sm:p-5">
            <span
              className={cx(
                "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full",
                s.done ? "bg-emerald-500 text-white" : "ring-2 ring-stone-300",
              )}
            >
              {s.done && <Check className="size-3.5" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cx("font-medium", s.done ? "text-stone-500 line-through" : "text-stone-950")}>{s.title}</p>
              <p className="mt-0.5 text-sm text-stone-600">{s.body}</p>
            </div>
            {"href" in s && s.href && (
              <Link href={s.href} className={buttonClass.secondary}>
                {s.cta}
              </Link>
            )}
          </div>
        ))}
      </Card>
    </section>
  );
}

function OverviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading overview">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="mt-3 h-4 w-80" />
      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
      <Skeleton className="mt-10 h-64 rounded-xl" />
    </div>
  );
}
