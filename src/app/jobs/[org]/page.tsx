import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ResponseRecord } from "@/components/jobs/response-record";
import { accentHex } from "@/lib/dashboard/settings";
import { formatSalary, jobMeta } from "@/lib/jobs/format";
import { getPublicOrg, getPublicResponseRecord, listOpenJobs } from "@/lib/jobs/public";
import { RoleBrowser, type RoleCard } from "./role-browser";

export async function generateMetadata({ params }: PageProps<"/jobs/[org]">): Promise<Metadata> {
  const { org: orgSlug } = await params;
  const org = await getPublicOrg(orgSlug);
  if (!org) return { title: "Careers", robots: { index: false } };
  return {
    title: `Careers at ${org.name}`,
    description:
      org.branding.intro.slice(0, 160) ||
      `See open roles at ${org.name} and apply in seconds: upload your resume and we'll fill in the application for you.`,
    alternates: { canonical: `/jobs/${org.slug}` },
    ...(org.branding.coverUrl ? { openGraph: { images: [org.branding.coverUrl] } } : {}),
  };
}

const NEW_FOR_MS = 7 * 24 * 60 * 60 * 1000;

/** Published in the last week. */
function isRecent(publishedAt: string | null): boolean {
  return publishedAt ? Date.now() - Date.parse(publishedAt) < NEW_FOR_MS : false;
}

// Not async: the shell renders instantly and the org-specific list streams in.
export default function CareersPage({ params }: PageProps<"/jobs/[org]">) {
  return (
    <Suspense fallback={<CareersSkeleton />}>
      <Careers params={params} />
    </Suspense>
  );
}

async function Careers({ params }: { params: PageProps<"/jobs/[org]">["params"] }) {
  const { org: orgSlug } = await params;
  const org = await getPublicOrg(orgSlug);
  if (!org) notFound();

  const [jobs, record] = await Promise.all([listOpenJobs(org.id), getPublicResponseRecord(org)]);
  const roles: RoleCard[] = jobs.map((job) => ({
    id: job.id,
    title: job.title,
    slug: job.slug,
    department: job.department,
    location: job.location,
    remoteType: job.remote_type,
    // Grouped by department already, so leave it out of the line under each title.
    meta: jobMeta({ ...job, department: null }),
    salary: org.showSalary ? formatSalary(job.salary_min, job.salary_max, job.salary_currency) : null,
    isNew: isRecent(job.published_at),
  }));

  return (
    <div style={{ "--accent": accentHex(org.branding.accent) } as React.CSSProperties}>
      <section className="border-b border-stone-200 bg-white">
        {org.branding.coverUrl && (
          <div className="relative h-44 w-full overflow-hidden bg-stone-100 sm:h-64 lg:h-80">
            <Image src={org.branding.coverUrl} alt="" fill priority sizes="100vw" className="animate-fade-in object-cover" />
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1" style={{ backgroundColor: "var(--accent)" }} />
          </div>
        )}
        <div className={org.branding.coverUrl ? "mx-auto max-w-6xl px-6 pt-10 pb-14 sm:pb-16" : "mx-auto max-w-6xl px-6 py-14 sm:py-16"}>
          <p className="animate-fade-up font-mono text-xs tracking-[0.16em] text-(--accent) uppercase">Careers</p>
          <h1 className="mt-2 animate-fade-up text-4xl font-semibold tracking-tight text-balance text-stone-950 [animation-delay:40ms] sm:text-5xl">
            Join {org.name}
          </h1>
          {org.branding.intro ? (
            <p className="mt-5 max-w-2xl animate-fade-up text-lg leading-8 whitespace-pre-line text-stone-600 [animation-delay:80ms]">
              {org.branding.intro}
            </p>
          ) : (
            <p className="mt-5 max-w-2xl animate-fade-up text-lg leading-8 text-stone-600 [animation-delay:80ms]">
              Find a role that fits. Applying takes a couple of minutes: upload your resume and we&apos;ll fill in the form for you.
            </p>
          )}
          <ResponseRecord record={record} className="mt-6 max-w-2xl animate-fade-up border-l-2 border-(--accent) pl-4 [animation-delay:120ms]" />
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 py-10 sm:py-12">
        {roles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
            <p className="font-medium text-stone-900">No open roles right now</p>
            <p className="mt-1 text-sm text-stone-600">
              {org.branding.website ? (
                <>
                  Check back soon, or learn more about{" "}
                  <a href={org.branding.website} target="_blank" rel="noopener noreferrer" className="font-medium text-(--accent) hover:underline">
                    {org.name}
                  </a>
                  .
                </>
              ) : (
                "Check back soon."
              )}
            </p>
          </div>
        ) : (
          <RoleBrowser orgSlug={org.slug} roles={roles} />
        )}
      </section>
    </div>
  );
}

function CareersSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading open roles">
      <div className="border-b border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl animate-pulse px-6 py-14 sm:py-16">
          <div className="h-4 w-16 rounded bg-stone-200" />
          <div className="mt-4 h-11 w-2/3 rounded bg-stone-200" />
          <div className="mt-6 h-5 w-full max-w-xl rounded bg-stone-100" />
        </div>
      </div>
      <div className="mx-auto max-w-6xl animate-pulse px-6 py-10">
        <div className="h-11 rounded-lg bg-stone-200" />
        <div className="mt-8 h-64 rounded-xl bg-white ring-1 ring-stone-200" />
      </div>
    </div>
  );
}
