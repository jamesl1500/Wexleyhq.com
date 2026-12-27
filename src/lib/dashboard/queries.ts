import "server-only";
import { cache } from "react";
import { isPlanId, type PlanId } from "@/lib/billing/plans";
import { readFormSchema } from "@/lib/jobs/form-schema";
import { readResponseRecord, type ResponseRecord } from "@/lib/replies";
import { createClient } from "@/lib/supabase/server";
import { isCandidateEvent } from "./events";
import { searchTerm, type StageKind } from "./schemas";
import { readSecondLook, type SecondLookPerson } from "./second-look";
import { readBranding, readWorkspaceSettings } from "./settings";
import { readViewFilters } from "./views";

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

export type Insights = {
  daily: { day: string; count: number }[];
  funnel: Partial<Record<StageKind, number>>;
  stale: number;
  sources: Record<string, number>;
};

/** org_insights returns jsonb; read it defensively so a bad row can't break the page. */
export function readInsights(raw: unknown): Insights {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const counts = (v: unknown) =>
    Object.fromEntries(
      Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {}).filter(
        (e): e is [string, number] => typeof e[1] === "number" && Number.isFinite(e[1]),
      ),
    );
  const daily = Array.isArray(obj.daily)
    ? obj.daily.flatMap((d) =>
        d && typeof d === "object" && typeof (d as { day?: unknown }).day === "string"
          ? [{ day: (d as { day: string }).day, count: Number((d as { count?: unknown }).count) || 0 }]
          : [],
      )
    : [];
  return { daily, funnel: counts(obj.funnel), stale: Number(obj.stale) || 0, sources: counts(obj.sources) };
}

const STALE_DAYS = 7;
/** Promised replies show on the overview from this many days before they're due. */
const REPLY_SOON_DAYS = 2;
const ACTIVE_KINDS: StageKind[] = ["applied", "screen", "interview", "offer"];

export async function getOverview(orgId: string) {
  const supabase = await createClient();
  const now = new Date();
  const weekAhead = new Date(now.getTime() + 7 * 86_400_000).toISOString();
  const staleBefore = new Date(now.getTime() - STALE_DAYS * 86_400_000).toISOString();

  const replyBefore = new Date(now.getTime() + REPLY_SOON_DAYS * 86_400_000).toISOString();

  const [stats, recent, insights, upcoming, stale, activity, replies] = await Promise.all([
    supabase.rpc("org_overview", { p_org: orgId }),
    supabase
      .from("applications")
      .select("id, created_at, ai_prefilled_fields, candidates(full_name), jobs(id, title), pipeline_stages(name, kind)")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(6),
    supabase.rpc("org_insights", { p_org: orgId }),
    supabase
      .from("interviews")
      .select("id, title, scheduled_at, duration_minutes, interviewer_ids, applications(id, candidates(full_name), jobs(title))")
      .eq("org_id", orgId)
      .gte("scheduled_at", now.toISOString())
      .lte("scheduled_at", weekAhead)
      .order("scheduled_at")
      .limit(6),
    supabase
      .from("applications")
      .select("id, updated_at, candidates(full_name), jobs!inner(title, status), pipeline_stages!inner(name, kind)")
      .eq("org_id", orgId)
      .eq("jobs.status", "open")
      .in("pipeline_stages.kind", ACTIVE_KINDS)
      .lt("updated_at", staleBefore)
      .order("updated_at")
      .limit(5),
    supabase
      .from("application_events")
      .select("id, type, payload, actor_id, created_at, application_id, applications(candidates(full_name))")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(8),
    // Promised replies that are late or nearly due, on any job: closing one doesn't cancel the promise.
    supabase
      .from("application_replies")
      .select(
        "due_at, first_reply_at, applications!inner(id, withdrawn_at, candidates(full_name), jobs(title), pipeline_stages!inner(name, kind))",
        { count: "exact" },
      )
      .eq("org_id", orgId)
      .is("first_reply_at", null)
      .lt("due_at", replyBefore)
      .is("applications.withdrawn_at", null)
      .in("applications.pipeline_stages.kind", ACTIVE_KINDS)
      .order("due_at")
      .limit(5),
  ]);

  const row = check(stats)?.[0];
  const events = check(activity) ?? [];
  const upcomingRows = check(upcoming) ?? [];
  const people = await namesFor([...events.map((e) => e.actor_id), ...upcomingRows.flatMap((i) => i.interviewer_ids)]);

  return {
    stats: {
      openJobs: Number(row?.open_jobs ?? 0),
      activeApplications: Number(row?.active_applications ?? 0),
      newThisWeek: Number(row?.new_this_week ?? 0),
      hiredThisMonth: Number(row?.hired_this_month ?? 0),
    },
    recent: check(recent) ?? [],
    insights: readInsights(check(insights)),
    upcoming: upcomingRows.map((i) => ({ ...i, interviewerNames: i.interviewer_ids.map((id) => people.get(id) ?? "Teammate") })),
    stale: check(stale) ?? [],
    replies: check(replies) ?? [],
    repliesTotal: replies.count ?? 0,
    activity: events.map((e) => ({ ...e, actorName: eventActor(e, people) })),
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
        "id, title, slug, status, department, location, remote_type, employment_type, salary_min, salary_max, salary_currency, description, reply_within_days, form_schema, published_at, updated_at",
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
      .select("id, stage_id, created_at, updated_at, source, ai_prefilled_fields, withdrawn_at, candidates(full_name, email), interviews(scheduled_at, scorecards(ratings, submitted_at)), application_replies(due_at, first_reply_at)")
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

/** Past finalists who asked to be considered again. The rules live in public.second_look(). */
export async function getSecondLook(jobId: string): Promise<SecondLookPerson[]> {
  const supabase = await createClient();
  return readSecondLook(check(await supabase.rpc("second_look", { p_job: jobId })));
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
        `id, job_id, candidate_id, stage_id, answers, ai_prefilled_fields, source, rejected_reason, rejection_category, rejection_visible_at, rejection_email, rejection_feedback, rejection_feedback_ai, withdrawn_at, withdrawn_reason, created_at, updated_at,
         candidates(id, full_name, email, phone, location, links, deletion_requested_at),
         jobs(id, title, form_schema),
         application_replies(due_at, first_reply_at),
         resumes(id, file_name, mime_type, size_bytes, parsed, parse_status)`,
      )
      .eq("org_id", orgId)
      .eq("id", applicationId)
      .maybeSingle(),
  );
  if (!app) return null;

  const [stages, notes, events, others, interviews, newer, older] = await Promise.all([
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
    supabase
      .from("interviews")
      .select(
        "id, title, scheduled_at, duration_minutes, meeting_url, interviewer_ids, candidate_response, candidate_note, candidate_responded_at, slot_options, scorecards(id, author_id, ratings, recommendation, notes, submitted_at)",
      )
      .eq("org_id", orgId)
      .eq("application_id", app.id)
      .order("scheduled_at", { ascending: true, nullsFirst: false })
      .limit(50),
    // Neighbours on the job's board (newest first), for previous / next.
    supabase
      .from("applications")
      .select("id, candidates(full_name)")
      .eq("org_id", orgId)
      .eq("job_id", app.job_id)
      .gt("created_at", app.created_at)
      .order("created_at", { ascending: true })
      .limit(1),
    supabase
      .from("applications")
      .select("id, candidates(full_name)")
      .eq("org_id", orgId)
      .eq("job_id", app.job_id)
      .lt("created_at", app.created_at)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  const noteRows = check(notes) ?? [];
  const eventRows = check(events) ?? [];
  const interviewRows = check(interviews) ?? [];
  const people = await namesFor([
    ...noteRows.map((n) => n.author_id),
    ...eventRows.map((e) => e.actor_id),
    ...interviewRows.flatMap((i) => [...i.interviewer_ids, ...i.scorecards.map((c) => c.author_id)]),
  ]);
  // Null: they deleted their account. Not found: they left the workspace.
  const name = (id: string | null) => (id && people.get(id)) || "Former teammate";

  const { jobs: job, ...rest } = app;
  return {
    ...rest,
    job: job ? { id: job.id, title: job.title, form: readFormSchema(job.form_schema) } : null,
    stages: (check(stages) ?? []) as { id: string; name: string; kind: StageKind; position: number }[],
    notes: noteRows.map((n) => ({ ...n, authorName: name(n.author_id) })),
    events: eventRows.map((e) => ({ ...e, actorName: eventActor(e, people) })),
    otherApplications: check(others) ?? [],
    interviews: interviewRows.map((i) => ({
      ...i,
      interviewers: i.interviewer_ids.map((id) => ({ id, name: name(id) })),
      scorecards: i.scorecards.map((c) => ({ ...c, authorName: name(c.author_id) })),
    })),
    previous: check(newer)?.[0] ?? null,
    next: check(older)?.[0] ?? null,
  };
}

/** Who did it: a teammate's name, or null for the candidate. */
function eventActor(e: { type: string; payload: unknown; actor_id: string | null }, people: Map<string, string>): string | null {
  if (!e.actor_id && isCandidateEvent(e.type, e.payload)) return null;
  return (e.actor_id && people.get(e.actor_id)) || "Former teammate";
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

export const CANDIDATE_STAGE_FILTERS: StageKind[] = ["applied", "screen", "interview", "offer", "hired", "rejected"];

export async function listCandidates(
  orgId: string,
  rawQuery: unknown,
  page: number,
  filters: { stage?: StageKind | null; jobId?: string | null } = {},
) {
  const supabase = await createClient();
  const term = searchTerm(rawQuery);
  const from = Math.max(0, page - 1) * CANDIDATES_PAGE_SIZE;

  // Inner joins so the stage / job filters select candidates (every candidate has an application).
  let query = supabase
    .from("candidates")
    .select("id, full_name, email, location, created_at, applications!inner(id, created_at, job_id, stage_id, jobs(title), pipeline_stages!inner(name, kind))")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false })
    // One extra row tells us whether there's a next page without a COUNT(*).
    .range(from, from + CANDIDATES_PAGE_SIZE);
  if (term) query = query.or(`full_name.ilike.*${term}*,email.ilike.*${term}*`);
  if (filters.stage) query = query.eq("applications.pipeline_stages.kind", filters.stage);
  if (filters.jobId) query = query.eq("applications.job_id", filters.jobId);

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

/** Your saved views and the ones teammates shared, yours first. */
export async function listSavedViews(orgId: string, userId: string) {
  const supabase = await createClient();
  const rows = check(
    await supabase
      .from("saved_views")
      .select("id, user_id, name, filters, shared, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: true })
      .limit(100),
  ) ?? [];
  const others = await namesFor(rows.filter((r) => r.user_id !== userId).map((r) => r.user_id));
  return rows
    .map((r) => ({
      id: r.id,
      name: r.name,
      shared: r.shared,
      mine: r.user_id === userId,
      ownerName: r.user_id === userId ? null : (others.get(r.user_id) ?? "Former teammate"),
      filters: readViewFilters(r.filters),
    }))
    .sort((a, b) => Number(b.mine) - Number(a.mine));
}

/** Job titles for filter menus. */
export async function listJobOptions(orgId: string) {
  const supabase = await createClient();
  return (
    check(
      await supabase
        .from("jobs")
        .select("id, title, status")
        .eq("org_id", orgId)
        .neq("status", "archived")
        .order("title")
        .limit(200),
    ) ?? []
  );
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

/** Teammates who can be put on an interview panel. */
export async function getTeamOptions(orgId: string) {
  const supabase = await createClient();
  const rows = check(await supabase.rpc("org_directory", { p_org: orgId })) ?? [];
  return rows.map((m) => ({ id: m.user_id, name: m.full_name || m.email, email: m.email, role: m.role }));
}

/** The workspace's plan, for showing or hiding paid features. Every member can read it (RLS). */
export const getOrgPlan = cache(async (orgId: string): Promise<PlanId> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("organizations").select("plan").eq("id", orgId).maybeSingle();
  if (error) console.error("plan lookup failed", error);
  return isPlanId(data?.plan) ? data.plan : "free";
});

export async function getOrgSettings(orgId: string) {
  const supabase = await createClient();
  const row = check(
    await supabase.from("organizations").select("id, name, slug, plan, created_at, branding, settings").eq("id", orgId).maybeSingle(),
  );
  if (!row) return null;
  const { branding, settings, ...rest } = row;
  return { ...rest, branding: readBranding(branding, rest.id), settings: readWorkspaceSettings(settings) };
}

/** The figures the careers page shows when the workspace turns them on. Read-only for everyone. */
export async function getResponseRecord(orgId: string): Promise<ResponseRecord> {
  const supabase = await createClient();
  return readResponseRecord(check(await supabase.rpc("org_response_record", { p_org: orgId }))?.[0]);
}

/** Billing state and plan usage. billing_accounts is readable by admins only (RLS). */
export async function getBilling(orgId: string) {
  const supabase = await createClient();
  const [account, usage] = await Promise.all([
    supabase
      .from("billing_accounts")
      .select("stripe_customer_id, status, price_id, billing_interval, current_period_end, cancel_at_period_end, trial_end, has_subscribed")
      .eq("org_id", orgId)
      .maybeSingle(),
    supabase.rpc("org_usage", { p_org: orgId }),
  ]);
  const u = check(usage)?.[0];
  return {
    account: check(account),
    usage: {
      openJobs: Number(u?.open_jobs ?? 0),
      seatsUsed: Number(u?.seats_used ?? 0),
      maxOpenJobs: u?.max_open_jobs ?? null,
      maxSeats: u?.max_seats ?? null,
    },
  };
}

// ---------------------------------------------------------------------------
// Interviews
// ---------------------------------------------------------------------------

/** Interviews from `since` onwards (recent and upcoming), soonest first. */
export async function listInterviews(orgId: string, userId: string, scope: "mine" | "all", since: Date) {
  const supabase = await createClient();
  let query = supabase
    .from("interviews")
    .select(
      `id, title, scheduled_at, duration_minutes, meeting_url, interviewer_ids,
       applications(id, candidates(full_name), jobs(title), pipeline_stages(name, kind)),
       scorecards(id, author_id, recommendation, submitted_at)`,
    )
    .eq("org_id", orgId)
    .gte("scheduled_at", since.toISOString())
    .order("scheduled_at", { ascending: true })
    .limit(300);
  if (scope === "mine") query = query.contains("interviewer_ids", [userId]);

  const rows = check(await query) ?? [];
  const people = await namesFor(rows.flatMap((i) => i.interviewer_ids));
  return rows.map((i) => ({
    ...i,
    interviewerNames: i.interviewer_ids.map((id) => people.get(id) ?? "Former teammate"),
    myScorecard: i.scorecards.find((c) => c.author_id === userId) ?? null,
  }));
}

// ---------------------------------------------------------------------------
// Command palette search
// ---------------------------------------------------------------------------

export async function searchDashboard(orgId: string, raw: unknown) {
  const term = searchTerm(raw);
  if (term.length < 2) return { candidates: [], jobs: [] };
  const supabase = await createClient();
  const [candidates, jobs] = await Promise.all([
    supabase
      .from("candidates")
      .select("id, full_name, email, applications(id, created_at, jobs(title))")
      .eq("org_id", orgId)
      .or(`full_name.ilike.*${term}*,email.ilike.*${term}*`)
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("jobs")
      .select("id, title, status, department")
      .eq("org_id", orgId)
      .ilike("title", `%${term}%`)
      .order("updated_at", { ascending: false })
      .limit(5),
  ]);
  return {
    candidates: (check(candidates) ?? []).flatMap((c) => {
      const latest = [...c.applications].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      return latest ? [{ id: latest.id, name: c.full_name, email: c.email, job: latest.jobs?.title ?? null }] : [];
    }),
    jobs: check(jobs) ?? [],
  };
}
