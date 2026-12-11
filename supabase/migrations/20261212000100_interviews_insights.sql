-- Interviews, scorecards and overview insights for the staff dashboard.
--
-- 1. Interviewers must be members of the interview's workspace (trigger), and
--    only current members see interviews they're assigned to.
-- 2. Scorecard edits can't be re-pointed at an interview you aren't assigned to.
-- 3. schedule_interview / cancel_interview: write the interview and its audit
--    event in one transaction, under RLS (SECURITY INVOKER).
-- 4. org_insights: overview numbers in one round trip.

-- ---------------------------------------------------------------------------
-- 1. Interviewer membership
-- ---------------------------------------------------------------------------
create function private.check_interviewers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Deduplicate, then require every interviewer to belong to the workspace.
  new.interviewer_ids := coalesce(array(select distinct unnest(new.interviewer_ids)), '{}');
  if exists (
    select 1
    from unnest(new.interviewer_ids) as i(user_id)
    where not exists (
      select 1 from public.org_members m where m.org_id = new.org_id and m.user_id = i.user_id
    )
  ) then
    raise exception 'Interviewers must be members of this workspace' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.check_interviewers() from public, anon, authenticated;

create trigger check_interviewers
before insert or update of interviewer_ids, org_id on public.interviews
for each row execute function private.check_interviewers();

drop policy "Staff and assigned interviewers can view interviews" on public.interviews;
create policy "Staff and assigned interviewers can view interviews"
on public.interviews for select to authenticated
using (
  org_id in (select private.staff_org_ids())
  or (org_id in (select private.member_org_ids()) and (select auth.uid()) = any (interviewer_ids))
);

-- ---------------------------------------------------------------------------
-- 2. Scorecards stay attached to an interview the author is assigned to
-- ---------------------------------------------------------------------------
drop policy "Authors can edit their scorecard" on public.scorecards;
create policy "Authors can edit their scorecard"
on public.scorecards for update to authenticated
using (author_id = (select auth.uid()))
with check (
  author_id = (select auth.uid())
  and exists (
    select 1 from public.interviews i
    where i.id = scorecards.interview_id
      and i.org_id = scorecards.org_id
      and (select auth.uid()) = any (i.interviewer_ids)
  )
);

-- ---------------------------------------------------------------------------
-- 3. Scheduling
-- ---------------------------------------------------------------------------
create function public.schedule_interview(
  p_application uuid,
  p_title text,
  p_scheduled_at timestamptz,
  p_duration integer,
  p_interviewers uuid[],
  p_meeting_url text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_org uuid;
  v_id uuid;
  v_title text := coalesce(nullif(left(btrim(coalesce(p_title, '')), 120), ''), 'Interview');
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select a.org_id into v_org from public.applications a where a.id = p_application;
  if v_org is null then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;

  -- RLS on interviews only lets staff insert, as themselves.
  insert into public.interviews (org_id, application_id, title, scheduled_at, duration_minutes, interviewer_ids, meeting_url, created_by)
  values (v_org, p_application, v_title, p_scheduled_at, p_duration, coalesce(p_interviewers, '{}'),
          nullif(btrim(coalesce(p_meeting_url, '')), ''), v_user)
  returning id into v_id;

  insert into public.application_events (org_id, application_id, actor_id, type, payload)
  values (v_org, p_application, v_user, 'interview.scheduled',
          jsonb_strip_nulls(jsonb_build_object('interview_id', v_id, 'title', v_title, 'scheduled_at', p_scheduled_at)));

  return v_id;
end;
$$;

create function public.cancel_interview(p_interview uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row record;
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  -- RLS on delete: staff only. Interviewers see the row but delete nothing.
  delete from public.interviews i
  where i.id = p_interview
  returning i.org_id, i.application_id, i.title into v_row;

  if not found then
    raise exception 'Interview not found' using errcode = 'P0002';
  end if;

  insert into public.application_events (org_id, application_id, actor_id, type, payload)
  values (v_row.org_id, v_row.application_id, v_user, 'interview.cancelled', jsonb_build_object('title', v_row.title));
end;
$$;

revoke all on function public.schedule_interview(uuid, text, timestamptz, integer, uuid[], text) from public, anon;
revoke all on function public.cancel_interview(uuid) from public, anon;
grant execute on function public.schedule_interview(uuid, text, timestamptz, integer, uuid[], text) to authenticated;
grant execute on function public.cancel_interview(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Overview insights (SECURITY INVOKER: RLS scopes every row)
-- ---------------------------------------------------------------------------
create function public.org_insights(p_org uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with days as (
    select d::date as day
    from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d
  ),
  daily as (
    select date_trunc('day', a.created_at)::date as day, count(*) as n
    from public.applications a
    where a.org_id = p_org and a.created_at >= date_trunc('day', now()) - interval '13 days'
    group by 1
  ),
  open_apps as (
    select s.kind, a.updated_at
    from public.applications a
    join public.pipeline_stages s on s.id = a.stage_id
    join public.jobs j on j.id = a.job_id
    where a.org_id = p_org and j.org_id = p_org and j.status = 'open'
  ),
  sources as (
    select coalesce(nullif(a.source, ''), 'unknown') as source, count(*) as n
    from public.applications a
    where a.org_id = p_org and a.created_at >= now() - interval '30 days'
    group by 1
  )
  select jsonb_build_object(
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'count', coalesce(x.n, 0)) order by d.day), '[]'::jsonb)
              from days d left join daily x on x.day = d.day),
    'funnel', (select coalesce(jsonb_object_agg(kind, n), '{}'::jsonb)
               from (select kind::text, count(*) as n from open_apps group by kind) f),
    'stale', (select count(*) from open_apps
              where kind in ('applied', 'screen', 'interview', 'offer') and updated_at < now() - interval '7 days'),
    'sources', (select coalesce(jsonb_object_agg(source, n), '{}'::jsonb) from sources)
  );
$$;

revoke all on function public.org_insights(uuid) from public, anon;
grant execute on function public.org_insights(uuid) to authenticated;

-- Upcoming interviews are listed by time.
create index if not exists interviews_org_scheduled_idx on public.interviews (org_id, scheduled_at);
