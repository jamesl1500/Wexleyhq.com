import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/dashboard/ui";
import { requireRole } from "@/lib/dashboard/context";
import { createJob } from "../../actions/jobs";
import { JobForm } from "../job-form";

export const metadata = { title: "New job" };

export default function NewJobPage() {
  return (
    <>
      <PageHeader
        title="New job"
        description="Saved as a draft. Publish it when you're ready and it appears on your careers page."
        back={{ href: "/dashboard/jobs", label: "Jobs" }}
      />
      <Suspense fallback={<Skeleton className="h-[40rem] rounded-xl" />}>
        <NewJob />
      </Suspense>
    </>
  );
}

async function NewJob() {
  await requireRole("jobs", "/dashboard/jobs/new");
  return <JobForm action={createJob} submitLabel="Save draft" cancelHref="/dashboard/jobs" />;
}
