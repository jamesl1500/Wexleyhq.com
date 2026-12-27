import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Alert } from "@/components/auth/form";
import { DemographicsSummary } from "@/components/dashboard/demographics-summary";
import { EmptyState, JobStatusBadge, PageHeader, Skeleton, buttonClass } from "@/components/dashboard/ui";
import { requireRole } from "@/lib/dashboard/context";
import { plural } from "@/lib/dashboard/format";
import { canManageJobs, canMoveCandidates, isAdmin } from "@/lib/dashboard/permissions";
import { BOARD_LIMIT, getBoard, getOrgSettings } from "@/lib/dashboard/queries";
import { Board } from "./board";
import { JobStatusActions } from "./job-status";
import { SecondLook } from "./second-look";

export const metadata = { title: "Pipeline" };
/** Drafting feedback from the reject dialog can take a while. */
export const maxDuration = 60;

export default function JobPage({ params, searchParams }: PageProps<"/dashboard/jobs/[jobId]">) {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <JobBoard params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function JobBoard({
  params,
  searchParams,
}: {
  params: PageProps<"/dashboard/jobs/[jobId]">["params"];
  searchParams: PageProps<"/dashboard/jobs/[jobId]">["searchParams"];
}) {
  const [{ jobId }, query] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(jobId).success) notFound();
  const { org } = await requireRole("staff", `/dashboard/jobs/${jobId}`);
  const [board, settings] = await Promise.all([getBoard(org.orgId, jobId), getOrgSettings(org.orgId)]);
  if (!board) notFound();

  const { job, stages, applications, truncated } = board;
  const manage = canManageJobs(org.role);

  return (
    <>
      {query.created === "1" && (
        <div className="mb-6">
          <Alert tone="success">Job saved as a draft. Publish it when you&apos;re ready.</Alert>
        </div>
      )}
      {query.saved === "1" && (
        <div className="mb-6">
          <Alert tone="success">Changes saved.</Alert>
        </div>
      )}

      <PageHeader
        back={{ href: "/dashboard/jobs", label: "Jobs" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {job.title} <JobStatusBadge status={job.status} />
          </span>
        }
        description={plural(applications.length, "candidate") + (truncated ? ` (showing the latest ${BOARD_LIMIT})` : "")}
        actions={
          <>
            {job.status === "open" && (
              <Link href={`/jobs/${org.orgSlug}/${job.slug}`} target="_blank" className={buttonClass.secondary}>
                View posting ↗
              </Link>
            )}
            {manage && (
              <>
                <Link href={`/dashboard/jobs/${job.id}/edit`} className={buttonClass.secondary}>
                  Edit
                </Link>
                <JobStatusActions jobId={job.id} status={job.status} />
              </>
            )}
          </>
        }
      />

      {job.status === "open" && (
        <Suspense fallback={null}>
          <SecondLook jobId={job.id} />
        </Suspense>
      )}

      {applications.length === 0 ? (
        <EmptyState
          title="No candidates yet"
          body={
            job.status === "open"
              ? "Share the posting. New applications land in the first stage."
              : "Publish this job to start receiving applications."
          }
        />
      ) : (
        <Board
          stages={stages}
          applications={applications}
          canMove={canMoveCandidates(org.role)}
          now={new Date().toISOString()}
          rejectPreview={settings ? { message: settings.settings.rejectionMessage, company: settings.name, jobTitle: job.title } : null}
        />
      )}

      {isAdmin(org.role) && (
        <Suspense fallback={null}>
          <DemographicsSummary orgId={org.orgId} jobId={job.id} />
        </Suspense>
      )}
    </>
  );
}

function BoardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading pipeline">
      <Skeleton className="h-8 w-72" />
      <Skeleton className="mt-3 h-4 w-40" />
      <div className="mt-8 flex gap-3 overflow-hidden">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-96 w-72 shrink-0 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
