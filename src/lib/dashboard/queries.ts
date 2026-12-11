import "server-only";
import { readFormSchema } from "@/lib/jobs/form-schema";
import { createClient } from "@/lib/supabase/server";
import { searchTerm, type StageKind } from "./schemas";

/**
 * Dashboard reads. Every query runs as the signed-in user (RLS applies), filters
 * by org_id explicitly so the composite indexes are used, and selects only the
 * columns the page renders (never candidates.embedding).
 */

export type { StageKind };

function check<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error;
  return data;
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export async function getOverview(orgId: string) {
  const supabase = await createClient();
  const [stats, recent] = await Promise.all([
    supabase.rpc("org_overview", { p_org: orgId }),
    supabase
      .from("applications")
      .select("id, created_at, ai_prefilled_fields, candidates(full_name), jobs(id, title), pipeline_stages(name, kind)")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);
  const row = check(stats)?.[0];
  return {
    stats: {
      openJobs: Number(row?.open_jobs ?? 0),
      activeApplications: Number(row?.active_applications ?? 0),
      newThisWeek: Number(row?.new_this_week ?? 0),
      hiredThisMonth: Number(row?.hired_this_month ?? 0),
    },
    recent: check(recent) ?? [],
  };
}

// ---------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------

export async function listJobs(orgId: string) {
  const supabase = await createClient();
  const rows = check(await supabase.rpc("job_summaries", { p_org: orgId })) ?? [];
  return rows.map((j) => ({ ...j, total: Number(j.total), active: Number(j.active), new_this_week: Number(j.new_this_week) }));
}

export async function getJob(orgId: string, jobId: string) {
  const supabase = await createClient();
  const job = check(
    await supabase
      .from("jobs")
      .select(
        "id, title, slug, status, department, location, remote_type, employment_type, salary_min, salary_max, salary_currency, description, form_schema, published_at, updated_at",
      )
      .eq("org_id", orgId)
      .eq("id", jobId)
      .maybeSingle(),
  );
  if (!job) return null;
  const { form_schema, ...rest } = job;
  return { ...rest, form: readFormSchema(form_schema) };
}

/** Most applications a board renders at once; beyond this the page says so. */
export const BOARD_LIMIT = 1000;

export async function getBoard(orgId: string, jobId: string) {
  const supabase = await createClient();
  const [job, stages, applications] = await Promise.all([
    supabase.from("jobs").select("id, title, slug, status").eq("org_id", orgId).eq("id", jobId).maybeSingle(),
    supabase.from("pipeline_stages").select("id, name, kind, position").eq("org_id", orgId).eq("job_id", jobId).order("position"),
    supabase
      .from("applications")
      .select("id, stage_id, created_at, updated_at, source, ai_prefilled_fields, candidates(full_name, email)")
      .eq("org_id", orgId)
      .eq("job_id", jobId)
      .order("created_at", { ascending: false })
      .limit(BOARD_LIMIT + 1),
  ]);
  const jobRow = check(job);
  if (!jobRow) return null;
  const apps = check(applications) ?? [];
  return {
    job: jobRow,
    stages: (check(stages) ?? []) as { id: string; name: string; kind: StageKind; position: number }[],
    applications: apps.slice(0, BOARD_LIMIT),
    truncated: apps.length > BOARD_LIMIT,
  };
}

// ---------------------------------------------------------------------------
// One application
// ---------------------------------------------------------------------------

export async function getApplication(orgId: string, applicationId: string) {
  const supabase = await createClient();
  const app = check(
    await supabase
      .from("applications")
      .select(
        `id, job_id, candidate_id, stage_id, answers, ai_prefilled_fields, source, rejected_reason, created_at, updated_at,
         candidates(id, full_name, email, phone, location, links),
         jobs(id, title, form_schema),
         resumes(id, file_name, mime_type, size_bytes, parsed, parse_status)`,
      )
      .eq("org_id", orgId)
      .eq("id", applicationId)
      .maybeSingle(),
  );
  if (!app) return null;

  const [stages, notes, events, others] = await Promise.all([
    supabase
      .from("pipeline_stages")
      .select("id, name, kind, position")
      .eq("org_id", orgId)
      .eq("job_id", app.job_id)
      .order("position"),
    supabase
      .from("notes")
      .select("id, author_id, body, created_at")
      .eq("org_id", orgId)
      .eq("application_id", app.id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("application_events")
      .select("id, actor_id, type, payload, created_at")
      .eq("org_id", orgId)
      .eq("application_id", app.id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("applications")
      .select("id, created_at, jobs(title), pipeline_stages(name, kind)")
      .eq("org_id", orgId)
      .eq("candidate_id", app.candidate_id)
      .neq("id", app.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const noteRows = check(notes) ?? [];
  const eventRows = check(events) ?? [];
  const people = await namesFor([...noteRows.map((n) => n.author_id), ...eventRows.map((e) => e.actor_id)]);

  const { jobs: job, ...rest } = app;
  return {
    ...rest,
    job: job ? { id: job.id, title: job.title, form: readFormSchema(job.form_schema) } : null,
    stages: (check(stages) ?? []) as { id: string; name: string; kind: StageKind; position: number }[],
    notes: noteRows.map((n) => ({ ...n, authorName: people.get(n.author_id) ?? "Former teammate" })),
    events: eventRows.map((e) => ({ ...e, actorName: e.actor_id ? (people.get(e.actor_id) ?? "Former teammate") : null })),
    otherApplications: check(others) ?? [],
  };
}

/** Display names for teammates, in one query. RLS limits profiles to people in your orgs. */
async function namesFor(ids: (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) return new Map();
  const supabase = await createClient();
  const rows = check(await supabase.from("profiles").select("id, full_name").in("id", unique)) ?? [];
  return new Map(rows.map((p) => [p.id, p.full_name || "Teammate"]));
}

export async function getResumeFile(orgId: string, applicationId: string) {
  const supabase = await createClient();
  const app = check(
    await supabase
      .from("applications")
      .select("resumes(storage_path, file_name)")
      .eq("org_id", orgId)
      .eq("id", applicationId)
      .maybeSingle(),
  );
  return app?.resumes ?? null;
}

// ---------------------------------------------------------------------------
// Candidates
// ---------------------------------------------------------------------------

export const CANDIDATES_PAGE_SIZE = 50;

export async function listCandidates(orgId: string, rawQuery: unknown, page: number) {
  const supabase = await createClient();
  const term = searchTerm(rawQuery);
  const from = Math.max(0, page - 1) * CANDIDATES_PAGE_SIZE;

  let query = supabase
    .from("candidates")
    .select("id, full_name, email, location, created_at, applications(id, created_at, jobs(title), pipeline_stages(name, kind))")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false })
    // One extra row tells us whether there's a next page without a COUNT(*).
    .range(from, from + CANDIDATES_PAGE_SIZE);
  if (term) query = query.or(`full_name.ilike.*${term}*,email.ilike.*${term}*`);

  const rows = check(await query) ?? [];
  return {
    term,
    candidates: rows.slice(0, CANDIDATES_PAGE_SIZE).map((c) => ({
      ...c,
      applications: [...c.applications].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    })),
    hasNext: rows.length > CANDIDATES_PAGE_SIZE,
  };
}

// ---------------------------------------------------------------------------
// Team
// ---------------------------------------------------------------------------

export async function getTeam(orgId: string, includeInvites: boolean) {
  const supabase = await createClient();
  const [members, invites] = await Promise.all([
    supabase.rpc("org_directory", { p_org: orgId }),
    includeInvites
      ? supabase
          .from("org_invitations")
          .select("id, email, role, token, created_at, expires_at")
          .eq("org_id", orgId)
          .is("accepted_at", null)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);
  return { members: check(members) ?? [], invites: check(invites) ?? [] };
}

export async function getOrgSettings(orgId: string) {
  const supabase = await createClient();
  return check(await supabase.from("organizations").select("id, name, slug, plan, created_at").eq("id", orgId).maybeSingle());
}
