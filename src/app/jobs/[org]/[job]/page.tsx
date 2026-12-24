import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { JobDescription } from "@/components/jobs/job-description";
import { ResponseRecord } from "@/components/jobs/response-record";
import { OpenInDashboard } from "@/components/jobs/team-link";
import { JsonLd } from "@/components/marketing/ui";
import type { Membership } from "@/lib/auth/session";
import { canManageJobs, isStaff } from "@/lib/dashboard/permissions";
import { accentHex } from "@/lib/dashboard/settings";
import { EMPLOYMENT_LABELS, REMOTE_LABELS, formatSalary, jobMeta } from "@/lib/jobs/format";
import { getOpenJob, getPublicOrg, getPublicResponseRecord, listOpenJobs } from "@/lib/jobs/public";
import { getTeamMembership } from "@/lib/jobs/team";
import { excerpt, jobPostingLd } from "@/lib/jobs/structured-data";
import { ApplyForm } from "./apply-form";
import { MobileApplyBar, ShareButton } from "./job-actions";

type Params = PageProps<"/jobs/[org]/[job]">["params"];

export async function generateMetadata({ params }: PageProps<"/jobs/[org]/[job]">): Promise<Metadata> {
  const { org: orgSlug, job: jobSlug } = await params;
  const org = await getPublicOrg(orgSlug);
  const job = org ? await getOpenJob(org.id, jobSlug) : null;
  if (!job || !org) return { title: "Job not found", robots: { index: false } };
  const title = `${job.title} at ${org.name}`;
  const description = job.description
    ? excerpt(job.description)
    : `Apply for ${job.title} at ${org.name}. Upload your resume and we'll fill in the application for you.`;
  return {
    title,
    description,
    alternates: { canonical: `/jobs/${org.slug}/${job.slug}` },
    openGraph: { type: "website", title, description, url: `/jobs/${org.slug}/${job.slug}`, images: [org.branding.coverUrl ?? "/opengraph-image"] },
  };
}

// Not async: the shell renders instantly and the job streams in.
export default function JobPage({ params }: PageProps<"/jobs/[org]/[job]">) {
  return (
    <Suspense fallback={<JobSkeleton />}>
      <JobDetail params={params} />
    </Suspense>
  );
}

function postedLabel(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

async function JobDetail({ params }: { params: Params }) {
  const { org: orgSlug, job: jobSlug } = await params;
  const [org, team] = await Promise.all([getPublicOrg(orgSlug), getTeamMembership(orgSlug)]);
  if (!org) notFound();
  const [job, openJobs, record] = await Promise.all([getOpenJob(org.id, jobSlug), listOpenJobs(org.id), getPublicResponseRecord(org)]);
  if (!job) notFound();
  // Board for staff; interviewers can't open it, so their link goes to the dashboard.
  const manageHref = team && isStaff(team.role) ? `/dashboard/jobs/${job.id}` : "/dashboard";

  const salary = org.showSalary ? formatSalary(job.salary_min, job.salary_max, job.salary_currency) : null;
  const posted = postedLabel(job.published_at);
  const others = openJobs.filter((j) => j.id !== job.id).slice(0, 4);
  const facts = [
    { label: "Team", value: job.department },
    { label: "Location", value: job.location },
    { label: "Workplace", value: job.remote_type ? REMOTE_LABELS[job.remote_type] : null },
    { label: "Type", value: job.employment_type ? EMPLOYMENT_LABELS[job.employment_type] : null },
    { label: "Salary", value: salary },
    { label: "Posted", value: posted },
    { label: "You'll hear back", value: job.reply_within_days ? `Within ${job.reply_within_days} days` : null },
  ].filter((f): f is { label: string; value: string } => Boolean(f.value));

  return (
    <div style={{ "--accent": accentHex(org.branding.accent) } as React.CSSProperties} className="pb-24 lg:pb-0">
      <JsonLd data={jobPostingLd(job, org)} />

      <section className="border-b border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl px-6 pt-8 pb-10">
          <Link href={`/jobs/${org.slug}`} className="inline-flex items-center gap-1 text-sm text-stone-500 transition hover:text-stone-900">
            <span aria-hidden="true">←</span> All roles at {org.name}
          </Link>
          <h1 className="mt-5 animate-fade-up text-3xl font-semibold tracking-tight text-balance text-stone-950 sm:text-4xl">{job.title}</h1>
          <ul className="mt-4 flex animate-fade-up flex-wrap gap-2 [animation-delay:60ms]">
            {[...jobMeta(job), salary].filter(Boolean).map((m) => (
              <li key={m} className="rounded-full bg-stone-100 px-3 py-1 text-sm text-stone-700">
                {m}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-14">
        <div className="min-w-0">
          {job.description ? (
            <article className="animate-fade-up [animation-delay:100ms]">
              <JobDescription text={job.description} />
            </article>
          ) : (
            <p className="text-stone-600">The team hasn&apos;t added a description yet. Apply below and they&apos;ll tell you more.</p>
          )}

          {team ? (
            <TeamNotice team={team} jobId={job.id} orgName={org.name} manageHref={manageHref} />
          ) : (
            <section id="apply" aria-labelledby="apply-heading" className="mt-14 scroll-mt-6 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200 sm:p-8">
              <h2 id="apply-heading" className="text-xl font-semibold tracking-tight text-stone-950">
                Apply for this role
              </h2>
              <p className="mt-1 text-sm text-stone-600">Takes about two minutes. Start with your resume and we&apos;ll fill in the rest.</p>
              {job.reply_within_days && (
                <p className="mt-3 text-sm font-medium text-stone-900">You&apos;ll hear back within {job.reply_within_days} days.</p>
              )}
              <ResponseRecord record={record} className="mt-3" />
              <ApplyForm
                jobId={job.id}
                questions={job.form.questions}
                demographics={job.form.demographics}
                replyWithinDays={job.reply_within_days}
                orgName={org.name}
                jobTitle={job.title}
                careersHref={`/jobs/${org.slug}`}
              />
            </section>
          )}

          {others.length > 0 && (
            <section aria-labelledby="more-roles" className="mt-14">
              <h2 id="more-roles" className="text-sm font-semibold text-stone-950">
                More roles at {org.name}
              </h2>
              <ul className="mt-3 divide-y divide-stone-100 overflow-hidden rounded-xl bg-white ring-1 ring-stone-200">
                {others.map((o) => (
                  <li key={o.id}>
                    <Link href={`/jobs/${org.slug}/${o.slug}`} className="group flex items-center justify-between gap-4 px-5 py-3.5 transition hover:bg-stone-50">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-stone-900 group-hover:text-(--accent)">{o.title}</span>
                        <span className="block truncate text-xs text-stone-500">{jobMeta(o).join(" · ")}</span>
                      </span>
                      <span aria-hidden="true" className="text-stone-300 transition group-hover:translate-x-0.5 group-hover:text-(--accent)">
                        →
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-6 animate-fade-up rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200 [animation-delay:140ms]">
            <dl className="space-y-3.5 text-sm">
              {facts.map((f) => (
                <div key={f.label} className="flex justify-between gap-4">
                  <dt className="text-stone-500">{f.label}</dt>
                  <dd className="text-right font-medium text-stone-900">{f.value}</dd>
                </div>
              ))}
            </dl>
            {team ? (
              <OpenInDashboard
                orgId={team.orgId}
                next={manageHref}
                className="mt-6 flex h-11 w-full items-center justify-center rounded-lg bg-stone-900 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-800 active:scale-[0.99]"
              >
                {isStaff(team.role) ? "Manage this role" : "Go to dashboard"}
              </OpenInDashboard>
            ) : (
              <a
                href="#apply"
                className="mt-6 flex h-11 w-full items-center justify-center rounded-lg bg-(--accent) text-sm font-semibold text-white shadow-sm transition hover:brightness-110 active:scale-[0.99]"
              >
                Apply for this role
              </a>
            )}
            <ShareButton title={`${job.title} at ${org.name}`} className="mt-2 w-full" />
          </div>
        </aside>
      </div>

      {!team && <MobileApplyBar targetId="apply" />}
    </div>
  );
}

/** In place of the apply form for the company's own team: what they can do instead. */
function TeamNotice({ team, jobId, orgName, manageHref }: { team: Membership; jobId: string; orgName: string; manageHref: string }) {
  const staff = isStaff(team.role);
  return (
    <section aria-labelledby="team-heading" className="mt-14 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200 sm:p-8">
      <h2 id="team-heading" className="text-xl font-semibold tracking-tight text-stone-950">
        You&apos;re on the hiring team
      </h2>
      <p className="mt-2 text-sm text-stone-600">
        Members of {orgName} can&apos;t apply to its roles. Candidates see an application form here.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <OpenInDashboard
          orgId={team.orgId}
          next={manageHref}
          className="inline-flex h-10 items-center rounded-lg bg-stone-900 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-800"
        >
          {staff ? "See candidates for this role" : "Go to dashboard"}
        </OpenInDashboard>
        {canManageJobs(team.role) && (
          <OpenInDashboard
            orgId={team.orgId}
            next={`/dashboard/jobs/${jobId}/edit`}
            className="inline-flex h-10 items-center rounded-lg bg-white px-4 text-sm font-medium text-stone-800 ring-1 ring-stone-300 transition hover:bg-stone-50"
          >
            Edit job post
          </OpenInDashboard>
        )}
      </div>
    </section>
  );
}

function JobSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading job">
      <div className="border-b border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl animate-pulse px-6 pt-8 pb-10">
          <div className="h-4 w-40 rounded bg-stone-200" />
          <div className="mt-6 h-10 w-2/3 rounded bg-stone-200" />
          <div className="mt-4 flex gap-2">
            <div className="h-7 w-24 rounded-full bg-stone-100" />
            <div className="h-7 w-20 rounded-full bg-stone-100" />
          </div>
        </div>
      </div>
      <div className="mx-auto grid max-w-6xl animate-pulse gap-10 px-6 py-10 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-3">
          <div className="h-4 rounded bg-stone-200" />
          <div className="h-4 rounded bg-stone-200" />
          <div className="h-4 w-5/6 rounded bg-stone-200" />
          <div className="mt-10 h-96 rounded-2xl bg-white ring-1 ring-stone-200" />
        </div>
        <div className="hidden h-64 rounded-2xl bg-white ring-1 ring-stone-200 lg:block" />
      </div>
    </div>
  );
}
