import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageHeader, Skeleton } from "@/components/dashboard/ui";
import { requireRole } from "@/lib/dashboard/context";
import { toJobInput } from "@/lib/dashboard/job-input";
import { planIncludes } from "@/lib/billing/plans";
import { getJob, getOrgPlan } from "@/lib/dashboard/queries";
import { updateJob } from "../../../actions/jobs";
import { JobForm } from "../../job-form";

export const metadata = { title: "Edit job" };

export default function EditJobPage({ params }: PageProps<"/dashboard/jobs/[jobId]/edit">) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem] rounded-xl" />}>
      <EditJob params={params} />
    </Suspense>
  );
}

async function EditJob({ params }: { params: PageProps<"/dashboard/jobs/[jobId]/edit">["params"] }) {
  const { jobId } = await params;
  if (!z.uuid().safeParse(jobId).success) notFound();
  const { org } = await requireRole("jobs", `/dashboard/jobs/${jobId}/edit`);
  const [job, plan] = await Promise.all([getJob(org.orgId, jobId), getOrgPlan(org.orgId)]);
  if (!job) notFound();

  return (
    <>
      <PageHeader
        title={`Edit ${job.title}`}
        description={
          job.status === "open"
            ? "This job is live. Changes appear on the posting as soon as you save."
            : "Changes are saved to the draft."
        }
        back={{ href: `/dashboard/jobs/${job.id}`, label: job.title }}
      />
      <JobForm
        action={updateJob.bind(null, job.id)}
        defaultValues={toJobInput(job)}
        submitLabel="Save changes"
        cancelHref={`/dashboard/jobs/${job.id}`}
        questionAutofill={planIncludes(plan, "question_autofill")}
      />
    </>
  );
}
