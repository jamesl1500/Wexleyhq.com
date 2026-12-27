-- Feedback with a rejection, and a second look at past finalists.
--
-- 1. applications.rejection_feedback: an optional note to the candidate about
--    their interviews, sent inside the rejection email. A person always writes
--    or approves it; rejection_feedback_ai records that AI drafted it, and the
--    candidate is told so.
-- 2. future_role_consents: candidates who asked to be considered for other roles
--    at a company. Only the candidate can give or withdraw it (portal functions,
--    matched on their verified email). Staff can read it and nothing else.
-- 3. second_look(): for an open job, past candidates who opted in and whose
--    interviewers leaned yes, with every scorecard behind that. Fixed rules, no score.
-- 4. invite_second_look(): records an invitation to apply. The candidate decides;
--    nobody is added to a pipeline without applying.

-- ---------------------------------------------------------------------------
-- 1. Feedback
-- ---------------------------------------------------------------------------
-- Keep the length in step with MAX_FEEDBACK in src/lib/dashboard/rejection.ts.
alter table public.applications
  add column rejection_feedback text check (char_length(rejection_feedback) <= 1200),
  add column rejection_feedback_ai boolean not null default false;

drop function public.move_application(uuid, uuid, text, text, timestamptz, boolean);

-- As before, plus p_feedback / p_feedback_ai. Feedback is only kept when a
-- rejection email is going out, since that's what carries it.
create function public.move_application(
  p_application uuid,
  p_stage uuid,
  p_reason text default null,
  p_category text default null,
  p_visible_at timestamptz default null,
  p_email boolean default false,
  p_feedback text default null,
  p_feedback_ai boolean default false
)
returns jsonb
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
  v_feedback text;
  v_visible timestamptz;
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
    return jsonb_build_object('to_kind', v_to.kind, 'changed', false);
  end if;

  select s.name, s.kind into v_from from public.pipeline_stages s where s.id = v_app.stage_id;

  if v_to.kind = 'rejected' then
    -- At most 7 days out, never in the past.
    v_visible := greatest(now(), least(coalesce(p_visible_at, now()), now() + interval '7 days'));
    if coalesce(p_email, false) then
      v_feedback := nullif(btrim(coalesce(p_feedback, '')), '');
    end if;
  end if;

  update public.applications
  set stage_id = p_stage,
      rejected_reason = case when v_to.kind = 'rejected' then v_reason end,
      rejection_category = case when v_to.kind = 'rejected' then p_category end,
      rejected_from_kind = case when v_to.kind = 'rejected' then v_from.kind end,
      rejection_visible_at = v_visible,
      rejection_email = (v_to.kind = 'rejected' and coalesce(p_email, false)),
      rejection_feedback = v_feedback,
      rejection_feedback_ai = (v_feedback is not null and coalesce(p_feedback_ai, false))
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
      'reason', case when v_to.kind = 'rejected' then v_reason end,
      'category', case when v_to.kind = 'rejected' then p_category end,
      'email_at', case when v_to.kind = 'rejected' and coalesce(p_email, false) then v_visible end,
      'feedback', case when v_feedback is not null then case when p_feedback_ai then 'ai_drafted' else 'written' end end
    ))
  );

  return jsonb_strip_nulls(jsonb_build_object('to_kind', v_to.kind, 'changed', true, 'visible_at', v_visible));
end;
$$;

revoke all on function public.move_application(uuid, uuid, text, text, timestamptz, boolean, text, boolean) from public, anon;
grant execute on function public.move_application(uuid, uuid, text, text, timestamptz, boolean, text, boolean) to authenticated;

-- The candidate's copy, once the rejection itself is visible to them.
create function public.portal_rejection_feedback(p_application uuid)
returns table (feedback text, ai_drafted boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select a.rejection_feedback, a.rejection_feedback_ai
  from public.applications a
  join public.candidates c on c.id = a.candidate_id and c.org_id = a.org_id
  join public.pipeline_stages s on s.id = a.stage_id
  where a.id = p_application
    and c.email = private.portal_email()
    and s.kind = 'rejected'
    and a.rejection_visible_at <= now()
    and a.rejection_feedback is not null;
$$;

revoke all on function public.portal_rejection_feedback(uuid) from public, anon;
grant execute on function public.portal_rejection_feedback(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Consent to be considered for future roles
-- ---------------------------------------------------------------------------
create table public.future_role_consents (
  candidate_id uuid primary key references public.candidates (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  given_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index future_role_consents_org_idx on public.future_role_consents (org_id, expires_at);

alter table public.future_role_consents enable row level security;
revoke all on public.future_role_consents from public, anon, authenticated;
grant select on public.future_role_consents to authenticated;
grant select, insert, update, delete on public.future_role_consents to service_role;

create policy "staff read future role consents" on public.future_role_consents
  for select to authenticated
  using (org_id in (select private.staff_org_ids()));

-- Whether an application is over, as far as the candidate has been told.
create function private.application_ended(p_kind public.stage_kind, p_visible_at timestamptz, p_withdrawn_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_withdrawn_at is not null or (p_kind = 'rejected' and coalesce(p_visible_at, '-infinity') <= now());
$$;
revoke all on function private.application_ended(public.stage_kind, timestamptz, timestamptz) from public, anon, authenticated;

-- offered: the portal shows the choice to anyone who was interviewed and whose
-- application is over. It must not depend on scorecards, or it would leak them.
create function public.portal_future_roles(p_application uuid)
returns table (offered boolean, open_until timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.application_ended(s.kind, a.rejection_visible_at, a.withdrawn_at)
      and c.deletion_requested_at is null
      and exists (select 1 from public.interviews i where i.application_id = a.id and i.scheduled_at < now()),
    (select f.expires_at from public.future_role_consents f where f.candidate_id = c.id and f.expires_at > now())
  from public.applications a
  join public.candidates c on c.id = a.candidate_id and c.org_id = a.org_id
  join public.pipeline_stages s on s.id = a.stage_id
  where a.id = p_application and c.email = private.portal_email();
$$;

-- Lasts 12 months, so nobody is contacted years later on an old yes.
create function public.portal_set_future_roles(p_application uuid, p_open boolean)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_until timestamptz := now() + interval '12 months';
begin
  if private.portal_email() is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  select c.id, c.org_id, f.offered into v_row
  from public.applications a
  join public.candidates c on c.id = a.candidate_id and c.org_id = a.org_id
  cross join lateral public.portal_future_roles(a.id) f
  where a.id = p_application and c.email = private.portal_email();
  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;

  -- Turning it off always works.
  if not coalesce(p_open, false) then
    delete from public.future_role_consents f where f.candidate_id = v_row.id;
    return null;
  end if;
  if not v_row.offered then
    raise exception 'Not available for this application' using errcode = '55000', hint = 'not_offered';
  end if;
  insert into public.future_role_consents (candidate_id, org_id, given_at, expires_at)
  values (v_row.id, v_row.org_id, now(), v_until)
  on conflict (candidate_id) do update set given_at = excluded.given_at, expires_at = excluded.expires_at;
  return v_until;
end;
$$;

revoke all on function public.portal_future_roles(uuid) from public, anon;
revoke all on function public.portal_set_future_roles(uuid, boolean) from public, anon;
grant execute on function public.portal_future_roles(uuid) to authenticated;
grant execute on function public.portal_set_future_roles(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Who to look at again
-- ---------------------------------------------------------------------------
create table public.second_look_invites (
  job_id uuid not null references public.jobs (id) on delete cascade,
  candidate_id uuid not null references public.candidates (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (job_id, candidate_id)
);
create index second_look_invites_candidate_idx on public.second_look_invites (candidate_id);
create index second_look_invites_org_idx on public.second_look_invites (org_id);
create index second_look_invites_invited_by_idx on public.second_look_invites (invited_by);

alter table public.second_look_invites enable row level security;
revoke all on public.second_look_invites from public, anon, authenticated;
grant select on public.second_look_invites to authenticated;
grant select, insert, update, delete on public.second_look_invites to service_role;

create policy "staff read second look invites" on public.second_look_invites
  for select to authenticated
  using (org_id in (select private.staff_org_ids()));

-- The rules, all of them:
--   * they opted in, it hasn't expired, and they haven't asked to be deleted;
--   * an earlier application is over, and on it at least one interviewer said yes
--     and no fewer said yes than no (the most recent such application is shown);
--   * they haven't applied to this job, and nothing else of theirs is in progress
--     (that includes having been hired).
-- Same department first, then most recent. Every scorecard is returned, the
-- unfavourable ones too.
create function public.second_look(p_job uuid)
returns table (
  candidate_id uuid,
  full_name text,
  application_id uuid,
  job_title text,
  department text,
  same_department boolean,
  ended_at timestamptz,
  withdrew boolean,
  rejection_category text,
  invited_at timestamptz,
  scorecards jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with target as (
    select j.id, j.org_id, nullif(lower(btrim(j.department)), '') as department
    from public.jobs j
    where j.id = p_job and j.status = 'open' and j.org_id in (select private.staff_org_ids())
  ),
  past as (
    select distinct on (c.id)
      c.id as candidate_id, c.full_name, a.id as application_id, j.title, j.department,
      coalesce(nullif(lower(btrim(j.department)), '') = t.department, false) as same_department,
      coalesce(a.withdrawn_at, a.rejection_visible_at, a.updated_at) as ended_at,
      a.withdrawn_at is not null as withdrew,
      a.rejection_category
    from target t
    join public.future_role_consents f on f.org_id = t.org_id and f.expires_at > now()
    join public.candidates c on c.id = f.candidate_id and c.org_id = t.org_id and c.deletion_requested_at is null
    join public.applications a on a.candidate_id = c.id and a.org_id = t.org_id
    join public.pipeline_stages s on s.id = a.stage_id
    join public.jobs j on j.id = a.job_id
    join lateral (
      select
        count(*) filter (where sc.recommendation in ('yes', 'strong_yes')) as yes,
        count(*) filter (where sc.recommendation in ('no', 'strong_no')) as no
      from public.interviews i
      join public.scorecards sc on sc.interview_id = i.id and sc.submitted_at is not null
      where i.application_id = a.id
    ) votes on votes.yes > 0 and votes.yes >= votes.no
    where private.application_ended(s.kind, a.rejection_visible_at, a.withdrawn_at)
      and not exists (
        select 1
        from public.applications other
        join public.pipeline_stages os on os.id = other.stage_id
        where other.candidate_id = c.id
          and (other.job_id = t.id or not private.application_ended(os.kind, other.rejection_visible_at, other.withdrawn_at))
      )
    order by c.id, coalesce(a.withdrawn_at, a.rejection_visible_at, a.updated_at) desc
  )
  select
    p.candidate_id, p.full_name, p.application_id, p.title, p.department, p.same_department, p.ended_at, p.withdrew,
    p.rejection_category,
    (select v.created_at from public.second_look_invites v where v.job_id = p_job and v.candidate_id = p.candidate_id),
    (
      select jsonb_agg(jsonb_build_object(
        'id', sc.id, 'interview', i.title, 'author', pr.full_name,
        'recommendation', sc.recommendation, 'ratings', sc.ratings, 'notes', sc.notes
      ) order by i.scheduled_at, sc.submitted_at)
      from public.interviews i
      join public.scorecards sc on sc.interview_id = i.id and sc.submitted_at is not null
      left join public.profiles pr on pr.id = sc.author_id
      where i.application_id = p.application_id
    )
  from past p
  order by p.same_department desc, p.ended_at desc
  limit 50;
$$;

revoke all on function public.second_look(uuid) from public, anon;
grant execute on function public.second_look(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Invite them to apply
-- ---------------------------------------------------------------------------
-- Returns false if someone already did. One invitation per person per job.
create function public.invite_second_look(p_job uuid, p_candidate uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  -- second_look() checks the caller, the job and the candidate's consent.
  if not exists (select 1 from public.second_look(p_job) s where s.candidate_id = p_candidate) then
    raise exception 'Not available for a second look' using errcode = 'P0002';
  end if;
  insert into public.second_look_invites (job_id, candidate_id, org_id, invited_by)
  select j.id, p_candidate, j.org_id, (select auth.uid()) from public.jobs j where j.id = p_job
  on conflict do nothing;
  return found;
end;
$$;

revoke all on function public.invite_second_look(uuid, uuid) from public, anon;
grant execute on function public.invite_second_look(uuid, uuid) to authenticated;
