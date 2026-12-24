"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { toFieldErrors, type FieldErrors } from "@/lib/auth/schemas";
import { planLimitMessage } from "@/lib/billing/plans";
import { actionContext } from "@/lib/dashboard/context";
import { jobSchema, jobSlug, jobStatusSchema, toFormSchema, type JobOutput } from "@/lib/dashboard/schemas";
import { createClient } from "@/lib/supabase/server";

export type JobActionResult = { error?: string; fieldErrors?: FieldErrors };

function jobColumns(job: JobOutput) {
  return {
    title: job.title,
    department: job.department,
    location: job.location,
    remote_type: job.remoteType,
    employment_type: job.employmentType,
    salary_min: job.salaryMin,
    salary_max: job.salaryMax,
    salary_currency: job.salaryCurrency,
    description: job.description,
    reply_within_days: job.replyWithinDays,
    form_schema: toFormSchema(job.questions, job.demographics),
  };
}

export async function createJob(input: unknown): Promise<JobActionResult> {
  const ctx = await actionContext("jobs");
  if ("error" in ctx) return ctx;

  const parsed = jobSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const base = jobSlug(parsed.data.title);
  // Slugs are unique per workspace; on a clash try base-2, base-3, then a random suffix.
  const candidates = [base, `${base}-2`, `${base}-3`, `${base}-${crypto.randomUUID().slice(0, 6)}`];

  for (const slug of candidates) {
    const { data, error } = await supabase
      .from("jobs")
      .insert({ ...jobColumns(parsed.data), org_id: ctx.org.orgId, slug, status: "draft", created_by: ctx.user.id })
      .select("id")
      .single();
    if (!error && data) redirect(`/dashboard/jobs/${data.id}?created=1`);
    if (error?.code !== "23505") {
      console.error("create job failed", error);
      return { error: "We couldn't create that job. Please try again." };
    }
  }
  return { error: "We couldn't create that job. Please try again." };
}

export async function updateJob(jobId: string, input: unknown): Promise<JobActionResult> {
  const ctx = await actionContext("jobs");
  if ("error" in ctx) return ctx;
  if (!z.uuid().safeParse(jobId).success) return { error: "That job doesn't exist." };

  const parsed = jobSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  // The slug stays as it was, so shared careers links keep working.
  const { data, error } = await supabase
    .from("jobs")
    .update(jobColumns(parsed.data))
    .eq("org_id", ctx.org.orgId)
    .eq("id", jobId)
    .select("id");
  if (error) {
    console.error("update job failed", error);
    return { error: "We couldn't save your changes. Please try again." };
  }
  if (!data?.length) return { error: "That job doesn't exist." };
  redirect(`/dashboard/jobs/${jobId}?saved=1`);
}

export async function setJobStatus(input: unknown): Promise<JobActionResult> {
  const ctx = await actionContext("jobs");
  if ("error" in ctx) return ctx;

  const parsed = jobStatusSchema.safeParse(input);
  if (!parsed.success) return { error: "That isn't a valid change." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jobs")
    .update({ status: parsed.data.status })
    .eq("org_id", ctx.org.orgId)
    .eq("id", parsed.data.jobId)
    .select("id");
  if (error) {
    const limit = planLimitMessage(error, "jobs");
    if (limit) return { error: limit };
    console.error("set job status failed", error);
    return { error: "We couldn't update the job. Please try again." };
  }
  if (!data?.length) return { error: "That job doesn't exist." };
  refresh();
  return {};
}
