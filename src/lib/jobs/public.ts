import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { readBranding, readWorkspaceSettings, type Branding } from "@/lib/dashboard/settings";
import { readResponseRecord, type ResponseRecord } from "@/lib/replies";
import { readFormSchema, type JobFormSchema } from "./form-schema";

/**
 * Read-only data for public careers pages. These run without a signed-in user, so
 * they use the admin client and select only fields that are safe to publish.
 */

export type PublicOrg = { id: string; name: string; slug: string; branding: Branding; showSalary: boolean; showResponseRecord: boolean };

export type PublicJob = {
  id: string;
  org_id: string;
  title: string;
  slug: string;
  department: string | null;
  location: string | null;
  remote_type: string | null;
  employment_type: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string;
  description: string;
  reply_within_days: number | null;
  published_at: string | null;
  form: JobFormSchema;
};

const JOB_COLUMNS =
  "id, org_id, title, slug, department, location, remote_type, employment_type, salary_min, salary_max, salary_currency, description, reply_within_days, published_at, form_schema" as const;

export const getPublicOrg = cache(async (orgSlug: string): Promise<PublicOrg | null> => {
  const { data } = await createAdminClient()
    .from("organizations")
    .select("id, name, slug, branding, settings")
    .eq("slug", orgSlug)
    .maybeSingle();
  if (!data) return null;
  const settings = readWorkspaceSettings(data.settings);
  return {
    id: data.id,
    name: data.name,
    slug: data.slug,
    branding: readBranding(data.branding, data.id),
    showSalary: settings.showSalary,
    showResponseRecord: settings.showResponseRecord,
  };
});

/** The company's response record, if it has chosen to show it. A failure just leaves it off the page. */
export async function getPublicResponseRecord(org: PublicOrg): Promise<ResponseRecord | null> {
  if (!org.showResponseRecord) return null;
  const { data, error } = await createAdminClient().rpc("org_response_record", { p_org: org.id });
  if (error) {
    console.error("org_response_record failed", error);
    return null;
  }
  return readResponseRecord(data?.[0]);
}

export type OpenJobSummary = Awaited<ReturnType<typeof listOpenJobs>>[number];

export const listOpenJobs = cache(async (orgId: string) => {
  const { data, error } = await createAdminClient()
    .from("jobs")
    .select("id, title, slug, department, location, remote_type, employment_type, salary_min, salary_max, salary_currency, published_at")
    .eq("org_id", orgId)
    .eq("status", "open")
    .order("published_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  return data;
});

export const getOpenJob = cache(async (orgId: string, jobSlug: string): Promise<PublicJob | null> => {
  const { data } = await createAdminClient()
    .from("jobs")
    .select(JOB_COLUMNS)
    .eq("org_id", orgId)
    .eq("slug", jobSlug)
    .eq("status", "open")
    .maybeSingle();
  if (!data) return null;
  const { form_schema, ...job } = data;
  return { ...job, form: readFormSchema(form_schema) };
});

/** Look up an open job by id (used by the apply API, which receives ids, not slugs). */
export async function getOpenJobById(jobId: string): Promise<PublicJob | null> {
  const { data } = await createAdminClient()
    .from("jobs")
    .select(JOB_COLUMNS)
    .eq("id", jobId)
    .eq("status", "open")
    .maybeSingle();
  if (!data) return null;
  const { form_schema, ...job } = data;
  return { ...job, form: readFormSchema(form_schema) };
}
