import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getPublicOrg, listOpenJobs } from "@/lib/jobs/public";
import { jobMeta } from "@/lib/jobs/format";
import { accentHex } from "@/lib/dashboard/settings";

export async function generateMetadata({ params }: PageProps<"/jobs/[org]">): Promise<Metadata> {
  const { org: orgSlug } = await params;
  const org = await getPublicOrg(orgSlug);
  if (!org) return { title: "Careers", robots: { index: false } };
  return {
    title: `Careers at ${org.name}`,
    description: `See open roles at ${org.name} and apply in seconds: upload your resume and we'll fill in the application for you.`,
    alternates: { canonical: `/jobs/${org.slug}` },
  };
}

// Not async: the shell renders instantly and the org-specific list streams in.
export default function CareersPage({ params }: PageProps<"/jobs/[org]">) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
      <Suspense fallback={<CareersSkeleton />}>
        <CareersList params={params} />
      </Suspense>
    </main>
  );
}

async function CareersList({ params }: { params: PageProps<"/jobs/[org]">["params"] }) {
  const { org: orgSlug } = await params;
  const org = await getPublicOrg(orgSlug);
  if (!org) notFound();

  const jobs = await listOpenJobs(org.id);
  const accent = accentHex(org.branding.accent);

  return (
    <>
      <div aria-hidden="true" className="mb-8 h-1.5 w-16 rounded-full" style={{ backgroundColor: accent }} />
      <h1 className="text-3xl font-semibold tracking-tight text-stone-900">Careers at {org.name}</h1>
      {org.branding.website && (
        <a
          href={org.branding.website}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-block text-sm font-medium hover:underline"
          style={{ color: accent }}
        >
          {org.branding.website.replace(/^https?:\/\//, "").replace(/\/$/, "")} ↗
        </a>
      )}
      {org.branding.intro && <p className="mt-5 leading-7 whitespace-pre-line text-stone-700">{org.branding.intro}</p>}
      <p className="mt-4 text-stone-600">
        {jobs.length === 0
          ? "There are no open roles right now. Check back soon."
          : `${jobs.length} open ${jobs.length === 1 ? "role" : "roles"}`}
      </p>

      {jobs.length > 0 && (
        <ul className="mt-10 divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
          {jobs.map((job) => (
            <li key={job.id}>
              <Link
                href={`/jobs/${org.slug}/${job.slug}`}
                className="flex flex-col gap-1 px-5 py-4 transition hover:bg-stone-50"
              >
                <span className="font-medium text-stone-900">{job.title}</span>
                <span className="text-sm text-stone-500">{jobMeta(job).join(" · ")}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function CareersSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading open roles" className="animate-pulse">
      <div className="h-9 w-2/3 rounded bg-stone-200" />
      <div className="mt-3 h-5 w-32 rounded bg-stone-200" />
      <div className="mt-10 h-48 rounded-xl bg-stone-100" />
    </div>
  );
}
