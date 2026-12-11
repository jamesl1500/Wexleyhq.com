-- Staff dashboard: faster RLS, atomic stage moves, team directory and summaries.

-- ---------------------------------------------------------------------------
-- 1. RLS performance
--
-- The original policies call private.is_org_staff(org_id) per row. Each call
-- looks up org_members again, so a 10k-row pipeline costs 10k lookups. These
-- set-returning helpers let a policy say `org_id in (select ...)`, which Postgres
-- runs once per statement as a hashed subplan.
-- ---------------------------------------------------------------------------
create function private.member_org_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.org_id from public.org_members m where m.user_id = (select auth.uid());
$$;

create function private.staff_org_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.org_id
  from public.org_members m
  where m.user_id = (select auth.uid())
    and m.role in ('owner', 'admin', 'recruiter', 'hiring_manager');
$$;

revoke all on function private.member_org_ids() from public, anon;
revoke all on function private.staff_org_ids() from public, anon;
grant execute on function private.member_org_ids() to authenticated;
grant execute on function private.staff_org_ids() to authenticated;

-- Same rules as before, expressed with the set helpers. Staff are matched by the
-- cheap set check first; the per-row interviewer check only runs for everyone else.

alter policy "Members can view jobs" on public.jobs
  using (org_id in (select private.member_org_ids()));

alter policy "Members can view stages" on public.pipeline_stages
  using (org_id in (select private.member_org_ids()));

alter policy "Members can view org membership" on public.org_members
  using (org_id in (select private.member_org_ids()));

alter policy "Staff and assigned interviewers can view applications" on public.applications
  using (
    org_id in (select private.staff_org_ids())
    or (org_id in (select private.member_org_ids()) and private.is_assigned_interviewer(id))
  );

alter policy "Staff can update applications" on public.applications
  using (org_id in (select private.staff_org_ids()))
  with check (org_id in (select private.staff_org_ids()));

alter policy "Staff and assigned interviewers can view candidates" on public.candidates
  using (
    org_id in (select private.staff_org_ids())
    or private.can_view_candidate(org_id, id)
  );

alter policy "Viewers can read application events" on public.application_events
  using (
    org_id in (select private.staff_org_ids())
    or (org_id in (select private.member_org_ids()) and private.is_assigned_interviewer(application_id))
  );

alter policy "Viewers can read notes" on public.notes
  using (
    org_id in (select private.staff_org_ids())
    or (org_id in (select private.member_org_ids()) and private.is_assigned_interviewer(application_id))
  );

alter policy "Staff and assigned interviewers can view interviews" on public.interviews
  using (
    org_id in (select private.staff_org_ids())
    or (select auth.uid()) = any (interviewer_ids)
  );

alter policy "Staff see all scorecards, interviewers see their own" on public.scorecards
  using (
    org_id in (select private.staff_org_ids())
    or author_id = (select auth.uid())
  );

-- Measured on 20k applications for one recruiter (rolled-back benchmark):
--   select count(*) from applications            2277 ms -> 4.7 ms
--   applications join candidates for one job      5573 ms -> 15 ms

-- Indexes for the dashboard's hottest reads. The composite replaces the
-- single-column org index on applications.
create index applications_org_created_idx on public.applications (org_id, created_at desc);
drop index if exists public.applications_org_id_idx;
create index candidates_org_created_idx on public.candidates (org_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. move_application: change stage and write the audit event atomically.
-- SECURITY INVOKER, so RLS still decides what the caller may touch.
-- ---------------------------------------------------------------------------
create function public.move_application(p_application uuid, p_stage uuid, p_reason text default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_app record;
  v_from record;
  v_to record;
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 500), '');
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  -- FOR UPDATE needs the UPDATE policy too, so only staff get a row back.
  select a.id, a.org_id, a.job_id, a.stage_id
  into v_app
  from public.applications a
  where a.id = p_application
  for update;

  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;

  select s.id, s.name, s.kind into v_to
  from public.pipeline_stages s
  where s.id = p_stage and s.job_id = v_app.job_id;

  if not found then
    raise exception 'Stage not found' using errcode = 'P0002';
  end if;

  if v_app.stage_id = p_stage then
    return;
  end if;

  select s.name, s.kind into v_from from public.pipeline_stages s where s.id = v_app.stage_id;

  update public.applications
  set stage_id = p_stage,
      rejected_reason = case when v_to.kind = 'rejected' then v_reason else null end
  where id = p_application;

  insert into public.application_events (org_id, application_id, actor_id, type, payload)
  values (
    v_app.org_id,
    p_application,
    v_user,
    'stage_changed',
    jsonb_strip_nulls(jsonb_build_object(
      'from', v_from.name,
      'to', v_to.name,
      'to_kind', v_to.kind,
      'reason', case when v_to.kind = 'rejected' then v_reason end
    ))
  );
end;
$$;

revoke all on function public.move_application(uuid, uuid, text) from public, anon;
grant execute on function public.move_application(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. org_directory: teammates with their emails (auth.users isn't readable
-- through the API). Members only see their own org.
-- ---------------------------------------------------------------------------
create function public.org_directory(p_org uuid)
returns table (user_id uuid, full_name text, email text, role public.org_role, joined_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, p.full_name, u.email::text, m.role, m.created_at
  from public.org_members m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.id = m.user_id
  where m.org_id = p_org
    and p_org in (select private.member_org_ids())
  order by m.created_at;
$$;

revoke all on function public.org_directory(uuid) from public, anon;
grant execute on function public.org_directory(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Summaries: one round trip each instead of N count queries.
-- SECURITY INVOKER: counts only include rows the caller can see.
-- ---------------------------------------------------------------------------
create function public.job_summaries(p_org uuid)
returns table (
  id uuid,
  title text,
  slug text,
  status public.job_status,
  department text,
  location text,
  published_at timestamptz,
  updated_at timestamptz,
  total bigint,
  active bigint,
  new_this_week bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    j.id, j.title, j.slug, j.status, j.department, j.location, j.published_at, j.updated_at,
    count(a.id),
    count(a.id) filter (where s.kind not in ('hired', 'rejected')),
    count(a.id) filter (where a.created_at > now() - interval '7 days')
  from public.jobs j
  left join public.applications a on a.job_id = j.id and a.org_id = j.org_id
  left join public.pipeline_stages s on s.id = a.stage_id
  where j.org_id = p_org
  group by j.id
  order by (j.status = 'open') desc, j.updated_at desc;
$$;

create function public.org_overview(p_org uuid)
returns table (open_jobs bigint, active_applications bigint, new_this_week bigint, hired_this_month bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    (select count(*) from public.jobs j where j.org_id = p_org and j.status = 'open'),
    count(a.id) filter (where s.kind not in ('hired', 'rejected')),
    count(a.id) filter (where a.created_at > now() - interval '7 days'),
    count(a.id) filter (where s.kind = 'hired' and a.updated_at > date_trunc('month', now()))
  from public.applications a
  join public.pipeline_stages s on s.id = a.stage_id
  where a.org_id = p_org;
$$;

revoke all on function public.job_summaries(uuid) from public, anon;
revoke all on function public.org_overview(uuid) from public, anon;
grant execute on function public.job_summaries(uuid) to authenticated;
grant execute on function public.org_overview(uuid) to authenticated;
