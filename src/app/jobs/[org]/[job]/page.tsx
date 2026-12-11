import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getOpenJob, getPublicOrg } from "@/lib/jobs/public";
import { formatSalary, jobMeta } from "@/lib/jobs/format";
import { JsonLd } from "@/components/marketing/ui";
import { excerpt, jobPostingLd } from "@/lib/jobs/structured-data";
import { accentHex } from "@/lib/dashboard/settings";
import { ApplyForm } from "./apply-form";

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
    openGraph: { type: "website", title, description, url: `/jobs/${org.slug}/${job.slug}`, images: ["/opengraph-image"] },
  };
}

// Not async: the shell renders instantly and the job streams in.
export default function JobPage({ params }: PageProps<"/jobs/[org]/[job]">) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
      <Suspense fallback={<JobSkeleton />}>
        <JobDetail params={params} />
      </Suspense>
    </main>
  );
}

async function JobDetail({ params }: { params: Params }) {
  const { org: orgSlug, job: jobSlug } = await params;
  const org = await getPublicOrg(orgSlug);
  if (!org) notFound();
  const job = await getOpenJob(org.id, jobSlug);
  if (!job) notFound();

  const salary = org.showSalary ? formatSalary(job.salary_min, job.salary_max, job.salary_currency) : null;
  const accent = accentHex(org.branding.accent);

  return (
    <>
      <JsonLd data={jobPostingLd(job, org)} />
      <Link href={`/jobs/${org.slug}`} className="text-sm text-stone-500 hover:text-stone-800">
        ← All roles at {org.name}
      </Link>

      <header className="mt-6">
        <h1 className="text-3xl font-semibold tracking-tight text-stone-900">{job.title}</h1>
        <p className="mt-2 text-stone-600">{jobMeta(job).join(" · ")}</p>
        {salary && <p className="mt-1 text-sm text-stone-500">{salary}</p>}
      </header>

      {job.description && (
        <section className="mt-8 whitespace-pre-line leading-7 text-stone-700">{job.description}</section>
      )}

      <section className="mt-12 rounded-2xl border border-stone-200 border-t-4 bg-white p-6 sm:p-8" style={{ borderTopColor: accent }}>
        <h2 className="text-xl font-semibold text-stone-900">Apply for this role</h2>
        <ApplyForm jobId={job.id} questions={job.form.questions} />
      </section>
    </>
  );
}

function JobSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading job" className="animate-pulse">
      <div className="h-4 w-40 rounded bg-stone-200" />
      <div className="mt-6 h-9 w-3/4 rounded bg-stone-200" />
      <div className="mt-3 h-5 w-1/2 rounded bg-stone-200" />
      <div className="mt-8 space-y-3">
        <div className="h-4 rounded bg-stone-100" />
        <div className="h-4 rounded bg-stone-100" />
        <div className="h-4 w-5/6 rounded bg-stone-100" />
      </div>
      <div className="mt-12 h-80 rounded-2xl bg-stone-100" />
    </div>
  );
}
