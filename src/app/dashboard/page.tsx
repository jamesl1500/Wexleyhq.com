import Link from "next/link";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { Alert } from "@/components/auth/form";
import { BarList, DailyBars } from "@/components/dashboard/charts";
import { CountUp, Greeting, LocalTime } from "@/components/dashboard/motion";
import { AiBadge, Avatar, Card, PageHeader, ReplyBadge, Skeleton, StageBadge, buttonClass } from "@/components/dashboard/ui";
import { Check, cx } from "@/components/marketing/ui";
import { sourceLabel } from "@/lib/apply/source";
import { getDashboardContext } from "@/lib/dashboard/context";
import { describeEvent } from "@/lib/dashboard/events";
import { plural, timeAgo } from "@/lib/dashboard/format";
import { canManageJobs, isAdmin, isStaff } from "@/lib/dashboard/permissions";
import { getOverview, listInterviews } from "@/lib/dashboard/queries";
import { replyDue } from "@/lib/replies";
import type { StageKind } from "@/lib/dashboard/schemas";
import { InterviewList } from "./interviews/interview-list";

export const metadata = { title: "Overview" };

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}

const FUNNEL: { kind: StageKind; label: string }[] = [
  { kind: "applied", label: "Applied" },
  { kind: "screen", label: "Screen" },
  { kind: "interview", label: "Interview" },
  { kind: "offer", label: "Offer" },
  { kind: "hired", label: "Hired" },
];


async function Overview({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  const { user, org } = await getDashboardContext();
  const params = await searchParams;
  const firstName = user.fullName?.split(" ")[0];
  const now = new Date();

  const banners = (
    <>
      {params.welcome === "1" && (
        <div className="mb-6 animate-fade-up">
          <Alert tone="success">Your workspace is set up. Welcome to Wexley!</Alert>
        </div>
      )}
      {params.joined === "1" && (
        <div className="mb-6 animate-fade-up">
          <Alert tone="success">You&apos;ve joined {org.orgName}.</Alert>
        </div>
      )}
    </>
  );

  if (!isStaff(org.role)) return <InterviewerOverview banners={banners} firstName={firstName} />;

  const { stats, recent, insights, upcoming, stale, replies, repliesTotal, activity } = await getOverview(org.orgId);
  const owed = replies.flatMap(({ applications: a, ...clock }) => {
    const reply = replyDue(clock, { kind: a.pipeline_stages.kind, withdrawn: Boolean(a.withdrawn_at) }, now);
    return reply ? [{ ...a, reply }] : [];
  });
  // Someone who's owed a reply is listed once, for that.
  const stalled = stale.filter((a) => !owed.some((o) => o.id === a.id)).slice(0, Math.max(0, 6 - owed.length));
  const last14 = insights.daily.reduce((n, d) => n + d.count, 0);
  const prior7 = insights.daily.slice(0, 7).reduce((n, d) => n + d.count, 0);
  const this7 = insights.daily.slice(7).reduce((n, d) => n + d.count, 0);
  const trend = prior7 === 0 ? null : Math.round(((this7 - prior7) / prior7) * 100);
  const sources = Object.entries(insights.sources)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([key, value]) => ({ key, label: sourceLabel(key), value }));

  return (
    <>
      {banners}
      <PageHeader
        title={<Greeting name={firstName} />}
        description={`Here's what's happening at ${org.orgName}.`}
        actions={
          canManageJobs(org.role) && (
            <Link href="/dashboard/jobs/new" className={cx(buttonClass.primary, "group")}>
              <span aria-hidden="true" className="transition-transform duration-200 group-hover:rotate-90">
                +
              </span>
              New job
            </Link>
          )
        }
      />

      <dl className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat i={0} label="Open jobs" value={stats.openJobs} href="/dashboard/jobs" icon="M7 6V4.5A1.5 1.5 0 0 1 8.5 3h3A1.5 1.5 0 0 1 13 4.5V6m-9.5 0h13a1 1 0 0 1 1 1v8.5a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z" />
        <Stat i={1} label="Active candidates" value={stats.activeApplications} href="/dashboard/candidates" icon="M7.5 9a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5zM2.5 16.5a5 5 0 0 1 10 0M13 4a2.5 2.5 0 0 1 0 5M15 12a4.5 4.5 0 0 1 2.5 4.5" />
        <Stat
          i={2}
          label="New this week"
          value={stats.newThisWeek}
          icon="M10 4v12M4 10h12"
          footer={
            trend !== null && (
              <span className={cx("text-xs font-medium", trend >= 0 ? "text-emerald-700" : "text-rose-700")}>
                {trend >= 0 ? "▲" : "▼"} {Math.abs(trend)}% vs last week
              </span>
            )
          }
        />
        <Stat i={3} label="Hired this month" value={stats.hiredThisMonth} icon="M5 10.5l3 3 7-7" />
      </dl>

      {stats.openJobs === 0 && recent.length === 0 ? (
        <GettingStarted orgSlug={org.orgSlug} canManageJobs={canManageJobs(org.role)} canInvite={isAdmin(org.role)} />
      ) : (
        <>
          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <Panel className="lg:col-span-3" delay={1}>
              <DailyBars data={insights.daily} label={`Applications, last 14 days · ${last14} total`} />
            </Panel>
            <Panel className="lg:col-span-2" delay={2} title="Pipeline" subtitle="Candidates in open jobs, by stage">
              <BarList
                unit="candidates"
                emptyText="No candidates in open jobs yet."
                rows={FUNNEL.map((f) => ({ key: f.kind, label: f.label, value: insights.funnel[f.kind] ?? 0 }))}
              />
            </Panel>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Panel
              delay={3}
              title="Needs attention"
              subtitle={
                [
                  repliesTotal > 0 && `${plural(repliesTotal, "promised reply", "promised replies")} due or overdue`,
                  insights.stale > 0 && `${plural(insights.stale, "candidate")} with no stage change in 7+ days`,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Everyone's moving. Nice work."
              }
            >
              {owed.length + stalled.length === 0 ? (
                <div className="flex flex-col items-center py-6 text-center">
                  <span className="flex size-10 animate-scale-in items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <Check className="size-5" />
                  </span>
                  <p className="mt-2 text-sm text-stone-500">No stalled candidates.</p>
                </div>
              ) : (
                <ul className="-mx-2 stagger">
                  {owed.map((a, i) => (
                    <li key={a.id} className="animate-fade-up" style={{ "--i": i } as CSSProperties}>
                      <Link href={`/dashboard/applications/${a.id}`} className="group flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-stone-50">
                        <Avatar name={a.candidates?.full_name} className="size-7 text-[0.6875rem]" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-stone-900 group-hover:text-brand-700">
                            {a.candidates?.full_name ?? "Unknown candidate"}
                          </p>
                          <p className="truncate text-xs text-stone-500">{a.jobs?.title}</p>
                        </div>
                        <ReplyBadge reply={a.reply} />
                      </Link>
                    </li>
                  ))}
                  {stalled.map((a, i) => (
                    <li key={a.id} className="animate-fade-up" style={{ "--i": owed.length + i } as CSSProperties}>
                      <Link href={`/dashboard/applications/${a.id}`} className="group flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-stone-50">
                        <Avatar name={a.candidates?.full_name} className="size-7 text-[0.6875rem]" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-stone-900 group-hover:text-brand-700">
                            {a.candidates?.full_name ?? "Unknown candidate"}
                          </p>
                          <p className="truncate text-xs text-stone-500">{a.jobs?.title}</p>
                        </div>
                        {a.pipeline_stages && <StageBadge name={a.pipeline_stages.name} kind={a.pipeline_stages.kind} />}
                        <span className="w-16 text-right text-xs font-medium text-amber-700 tabular-nums">
                          {Math.floor((now.getTime() - new Date(a.updated_at).getTime()) / 86_400_000)}d idle
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel delay={4} title="Upcoming interviews" subtitle="Next 7 days" action={<PanelLink href="/dashboard/interviews?scope=all">All interviews</PanelLink>}>
              {upcoming.length === 0 ? (
                <p className="py-6 text-center text-sm text-stone-500">Nothing on the calendar this week.</p>
              ) : (
                <ul className="-mx-2">
                  {upcoming.map((iv, i) => (
                    <li key={iv.id} className="animate-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
                      <Link
                        href={iv.applications ? `/dashboard/applications/${iv.applications.id}` : "/dashboard/interviews"}
                        className="group flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-stone-50"
                      >
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 transition group-hover:bg-brand-100">
                          <svg viewBox="0 0 20 20" fill="none" className="size-4" aria-hidden="true">
                            <path d="M4 6.5A1.5 1.5 0 0 1 5.5 5h9A1.5 1.5 0 0 1 16 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 15.5zM4 9h12M7.5 3v3.5M12.5 3v3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                          </svg>
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-stone-900 group-hover:text-brand-700">
                            {iv.applications?.candidates?.full_name ?? "Candidate"}{" "}
                            <span className="font-normal text-stone-500">· {iv.title}</span>
                          </p>
                          <p className="truncate text-xs text-stone-500">
                            {iv.scheduled_at && <LocalTime iso={iv.scheduled_at} />} · {iv.interviewerNames.join(", ")}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <Panel className="lg:col-span-3" delay={5} title="Latest applications" action={<PanelLink href="/dashboard/candidates">All candidates</PanelLink>}>
              {recent.length === 0 ? (
                <p className="py-6 text-center text-sm text-stone-500">No applications yet. Share your careers page to get the first ones in.</p>
              ) : (
                <ul className="-mx-2">
                  {recent.map((a, i) => (
                    <li key={a.id} className="animate-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
                      <Link href={`/dashboard/applications/${a.id}`} className="group flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-stone-50">
                        <Avatar name={a.candidates?.full_name} className="size-7 text-[0.6875rem]" />
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2 truncate text-sm font-medium text-stone-900 group-hover:text-brand-700">
                            {a.candidates?.full_name ?? "Unknown candidate"}
                            {a.ai_prefilled_fields.length > 0 && <AiBadge title="Applied with resume autofill" />}
                          </p>
                          <p className="truncate text-xs text-stone-500">{a.jobs?.title}</p>
                        </div>
                        {a.pipeline_stages && <StageBadge name={a.pipeline_stages.name} kind={a.pipeline_stages.kind} />}
                        <span className="hidden w-16 text-right text-xs text-stone-500 sm:block">{timeAgo(a.created_at, now)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel className="lg:col-span-2" delay={6} title="Where candidates come from" subtitle="Last 30 days">
              <BarList unit="applications" emptyText="No applications in the last 30 days." rows={sources} />
            </Panel>
          </div>

          <Panel className="mt-6" delay={7} title="Team activity">
            {activity.length === 0 ? (
              <p className="py-6 text-center text-sm text-stone-500">No activity yet.</p>
            ) : (
              <ol className="relative space-y-4 border-l border-stone-200 pl-5">
                {activity.map((e, i) => (
                  <li key={e.id} className="relative animate-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
                    <span className="absolute top-1 -left-[1.6rem] flex size-3 items-center justify-center rounded-full bg-white ring-2 ring-brand-200" aria-hidden="true">
                      <span className="size-1.5 rounded-full bg-brand-500" />
                    </span>
                    <p className="text-sm text-stone-800">
                      <span className="font-medium">{e.actorName ?? e.applications?.candidates?.full_name ?? "Candidate"}</span>
                      <span className="text-stone-500"> · </span>
                      <Link href={`/dashboard/applications/${e.application_id}`} className="hover:text-brand-700">
                        {describeEvent(e.type, e.payload as Record<string, unknown>)}
                        {e.actorName && e.applications?.candidates?.full_name ? ` · ${e.applications.candidates.full_name}` : ""}
                      </Link>
                    </p>
                    <p className="text-xs text-stone-500">{timeAgo(e.created_at, now)}</p>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </>
      )}
    </>
  );
}

async function InterviewerOverview({ banners, firstName }: { banners: ReactNode; firstName?: string }) {
  const { user, org } = await getDashboardContext();
  const now = new Date();
  const rows = await listInterviews(org.orgId, user.id, "mine", new Date(now.getTime() - 14 * 86_400_000));
  const view = rows.map((r) => ({ ...r, mine: true }));
  const ended = (r: (typeof view)[number]) => !!r.scheduled_at && new Date(r.scheduled_at).getTime() + r.duration_minutes * 60_000 < now.getTime();
  const owed = view.filter((r) => ended(r) && !r.myScorecard?.submitted_at);
  const upcoming = view.filter((r) => !ended(r));

  return (
    <>
      {banners}
      <PageHeader
        title={<Greeting name={firstName} />}
        description={`You're an interviewer at ${org.orgName}. Here's your schedule.`}
      />
      <dl className="stagger grid grid-cols-2 gap-3">
        <Stat i={0} label="Upcoming interviews" value={upcoming.length} href="/dashboard/interviews" icon="M4 6.5A1.5 1.5 0 0 1 5.5 5h9A1.5 1.5 0 0 1 16 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 15.5zM4 9h12" />
        <Stat i={1} label="Scorecards to write" value={owed.length} icon="M5 10.5l3 3 7-7" />
      </dl>
      {owed.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-base font-semibold text-stone-950">Waiting for your scorecard</h2>
          <InterviewList rows={owed} now={now.toISOString()} emptyText="" />
        </section>
      )}
      <section className="mt-8">
        <h2 className="mb-3 text-base font-semibold text-stone-950">Coming up</h2>
        <InterviewList
          rows={upcoming}
          now={now.toISOString()}
          emptyText="Nothing scheduled. When a recruiter adds you to an interview, the candidate and your scorecard appear here."
        />
      </section>
    </>
  );
}

function Stat({
  label,
  value,
  href,
  icon,
  footer,
  i,
}: {
  label: string;
  value: number;
  href?: string;
  icon: string;
  footer?: ReactNode;
  i: number;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <dt className="text-sm text-stone-500">{label}</dt>
        <span className="flex size-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
          <svg viewBox="0 0 20 20" fill="none" className="size-4" aria-hidden="true">
            <path d={icon} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </div>
      <dd className="mt-1 text-3xl font-semibold tracking-tight text-stone-950 tabular-nums">
        <CountUp value={value} />
      </dd>
      {footer && <dd className="mt-1">{footer}</dd>}
    </>
  );
  const cls = "group block animate-fade-up rounded-xl bg-white p-4 ring-1 ring-stone-200 transition duration-200";
  const style = { "--i": i } as CSSProperties;
  return href ? (
    <Link href={href} style={style} className={cx(cls, "hover:-translate-y-0.5 hover:shadow-md hover:ring-stone-300")}>
      {body}
    </Link>
  ) : (
    <div style={style} className={cls}>
      {body}
    </div>
  );
}

function Panel({
  title,
  subtitle,
  action,
  children,
  className,
  delay = 0,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <section
      className={cx("animate-fade-up rounded-xl bg-white p-5 ring-1 ring-stone-200", className)}
      style={{ animationDelay: `${delay * 60}ms` }}
    >
      <div>
        {(title || action) && (
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              {title && <h2 className="text-sm font-semibold text-stone-950">{title}</h2>}
              {subtitle && <p className="mt-0.5 text-xs text-stone-500">{subtitle}</p>}
            </div>
            {action}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

function PanelLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="group inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand-700 hover:text-brand-800">
      {children}
      <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
        →
      </span>
    </Link>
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
  const doneCount = steps.filter((s) => s.done).length;
  return (
    <section className="mt-10 animate-fade-up">
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-base font-semibold text-stone-950">Get set up</h2>
        <p className="text-sm text-stone-500">
          {doneCount} of {steps.length} done
        </p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-200">
        <div className="h-full origin-left animate-grow-x rounded-full bg-brand-500" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>
      <Card className="mt-4 divide-y divide-stone-100">
        {steps.map((s, i) => (
          <div key={s.title} className="flex animate-fade-up items-start gap-4 p-4 sm:p-5" style={{ animationDelay: `${i * 70}ms` }}>
            <span
              className={cx(
                "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full",
                s.done ? "animate-scale-in bg-emerald-500 text-white" : "ring-2 ring-stone-300",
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
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Skeleton className="h-56 rounded-xl lg:col-span-3" />
        <Skeleton className="h-56 rounded-xl lg:col-span-2" />
      </div>
    </div>
  );
}
