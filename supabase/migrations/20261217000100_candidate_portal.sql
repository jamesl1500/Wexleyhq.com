-- Candidate portal.
--
-- Candidates sign in with a magic link (Supabase Auth). They have no org
-- membership, so every staff RLS policy already hides everything from them.
-- What they *can* see is decided here: applications whose candidate email
-- matches their verified sign-in email. All access goes through the
-- SECURITY DEFINER functions below, which return only candidate-safe fields
-- (never notes, scorecards, rejection reasons or internal stage names).
--
-- 1. Candidate-owned columns: withdrawal, interview responses.
-- 2. Guard: staff can't write those columns.
-- 3. private.portal_email(): the caller's verified email.
-- 4. portal_applications / portal_application: read.
-- 5. portal_respond_interview / portal_withdraw: write.

-- ---------------------------------------------------------------------------
-- 1. Columns
-- ---------------------------------------------------------------------------
alter table public.applications
  add column withdrawn_at timestamptz,
  add column withdrawn_reason text check (char_length(withdrawn_reason) <= 1000);

alter table public.interviews
  add column candidate_response text check (candidate_response in ('confirmed', 'reschedule_requested')),
  add column candidate_note text check (char_length(candidate_note) <= 1000),
  add column candidate_responded_at timestamptz,
  -- The scheduler's IANA zone, so later emails about this interview use the same clock.
  add column time_zone text check (char_length(time_zone) <= 64);

-- ---------------------------------------------------------------------------
-- 2. Only the candidate (through the functions below) sets these columns.
--    Staff update applications and interviews directly under RLS as
--    `authenticated`; the portal functions run as their owner.
-- ---------------------------------------------------------------------------
create function private.guard_candidate_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_table_name = 'applications'
       and (new.withdrawn_at is distinct from old.withdrawn_at
            or new.withdrawn_reason is distinct from old.withdrawn_reason) then
      raise exception 'Only the candidate can withdraw an application' using errcode = '42501';
    end if;
    if tg_table_name = 'interviews'
       and (new.candidate_response is distinct from old.candidate_response
            or new.candidate_note is distinct from old.candidate_note
            or new.candidate_responded_at is distinct from old.candidate_responded_at) then
      raise exception 'Only the candidate can respond to an interview' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger applications_guard_candidate_columns
before update on public.applications
for each row execute function private.guard_candidate_columns();

create trigger interviews_guard_candidate_columns
before update on public.interviews
for each row execute function private.guard_candidate_columns();

-- ---------------------------------------------------------------------------
-- 3. The caller's email, only once they've proven they own it.
-- ---------------------------------------------------------------------------
create function private.portal_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lower(u.email)
  from auth.users u
  where u.id = (select auth.uid())
    and u.email_confirmed_at is not null
    and u.email is not null;
$$;

revoke all on function private.portal_email() from public, anon, authenticated;

-- Candidate-facing status: the stage *kind*, or withdrawn. Internal stage names
-- ("Hiring manager screen", "Panel – round 2") stay internal.
create function private.portal_status(p_kind public.stage_kind, p_withdrawn_at timestamptz)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_withdrawn_at is not null then 'withdrawn' else p_kind::text end;
$$;

-- First names of an interview panel, for "With Grace and Alan".
create function private.portal_panel(p_ids uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(coalesce(nullif(split_part(trim(p.full_name), ' ', 1), ''), 'A team member') order by p.full_name), '[]'::jsonb)
  from public.profiles p
  where p.id = any (p_ids);
$$;

revoke all on function private.portal_panel(uuid[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Read
-- ---------------------------------------------------------------------------
create function public.portal_applications()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(t.item order by t.applied_at desc), '[]'::jsonb)
  from (
    select
      a.created_at as applied_at,
      jsonb_build_object(
        'id', a.id,
        'applied_at', a.created_at,
        'status', private.portal_status(s.kind, a.withdrawn_at),
        'withdrawn_at', a.withdrawn_at,
        'job', jsonb_build_object(
          'title', j.title, 'slug', j.slug, 'location', j.location,
          'remote_type', j.remote_type, 'open', j.status = 'open'
        ),
        'org', jsonb_build_object('name', o.name, 'slug', o.slug, 'accent', o.branding ->> 'accent'),
        'next_interview', (
          select jsonb_build_object(
            'id', i.id, 'title', i.title, 'scheduled_at', i.scheduled_at,
            'duration_minutes', i.duration_minutes, 'candidate_response', i.candidate_response
          )
          from public.interviews i
          where i.application_id = a.id and i.scheduled_at > now() - make_interval(mins => i.duration_minutes)
          order by i.scheduled_at
          limit 1
        )
      ) as item
    from public.candidates c
    join public.applications a on a.candidate_id = c.id and a.org_id = c.org_id
    join public.jobs j on j.id = a.job_id
    join public.organizations o on o.id = a.org_id
    join public.pipeline_stages s on s.id = a.stage_id
    where c.email = private.portal_email()
    order by a.created_at desc
    limit 200
  ) t;
$$;

create function public.portal_application(p_application uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id,
    'applied_at', a.created_at,
    'status', private.portal_status(s.kind, a.withdrawn_at),
    'withdrawn_at', a.withdrawn_at,
    'job', jsonb_build_object(
      'title', j.title, 'slug', j.slug, 'location', j.location,
      'remote_type', j.remote_type, 'employment_type', j.employment_type,
      'open', j.status = 'open', 'questions', coalesce(j.form_schema -> 'questions', '[]'::jsonb)
    ),
    'org', jsonb_build_object('name', o.name, 'slug', o.slug, 'accent', o.branding ->> 'accent'),
    -- What they sent: their own details and answers.
    'submitted', jsonb_build_object(
      'full_name', c.full_name, 'email', c.email, 'phone', c.phone, 'location', c.location,
      'links', c.links, 'answers', a.answers,
      'resume_file_name', (select r.file_name from public.resumes r where r.id = a.resume_id)
    ),
    'interviews', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'title', i.title, 'scheduled_at', i.scheduled_at,
        'duration_minutes', i.duration_minutes, 'meeting_url', i.meeting_url,
        'panel', private.portal_panel(i.interviewer_ids),
        'candidate_response', i.candidate_response, 'candidate_note', i.candidate_note,
        'candidate_responded_at', i.candidate_responded_at
      ) order by i.scheduled_at)
      from public.interviews i
      where i.application_id = a.id and i.scheduled_at is not null
    ), '[]'::jsonb),
    -- Candidate-safe history: no actors, no reasons, no stage names.
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'type', e.type,
        'at', e.created_at,
        'kind', e.payload ->> 'to_kind',
        'title', case when e.type like 'interview.%' then e.payload ->> 'title' end
      ) order by e.created_at)
      from public.application_events e
      where e.application_id = a.id
        and e.type in ('application.submitted', 'stage_changed', 'interview.scheduled', 'interview.cancelled', 'application.withdrawn')
    ), '[]'::jsonb)
  )
  from public.applications a
  join public.candidates c on c.id = a.candidate_id and c.org_id = a.org_id
  join public.jobs j on j.id = a.job_id
  join public.organizations o on o.id = a.org_id
  join public.pipeline_stages s on s.id = a.stage_id
  where a.id = p_application
    and c.email = private.portal_email();
$$;

-- ---------------------------------------------------------------------------
-- 5. Write
-- ---------------------------------------------------------------------------

-- Confirm an upcoming interview, or ask for another time (with a note).
create function public.portal_respond_interview(p_interview uuid, p_response text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := private.portal_email();
  v_row record;
  v_note text := nullif(left(trim(coalesce(p_note, '')), 1000), '');
begin
  if v_email is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if p_response not in ('confirmed', 'reschedule_requested') then
    raise exception 'Unknown response' using errcode = '22023';
  end if;
  if p_response = 'reschedule_requested' and v_note is null then
    raise exception 'Say which times work for you' using errcode = '22023';
  end if;

  select i.id, i.org_id, i.application_id, i.title, i.scheduled_at, a.withdrawn_at
  into v_row
  from public.interviews i
  join public.applications a on a.id = i.application_id
  join public.candidates c on c.id = a.candidate_id and c.org_id = a.org_id
  where i.id = p_interview and c.email = v_email
  for update of i;

  if not found then
    raise exception 'Interview not found' using errcode = 'P0002';
  end if;
  if v_row.withdrawn_at is not null then
    raise exception 'Application withdrawn' using errcode = '55000';
  end if;
  if v_row.scheduled_at is null or v_row.scheduled_at <= now() then
    raise exception 'Interview already started' using errcode = '55000';
  end if;

  update public.interviews
  set candidate_response = p_response,
      candidate_note = v_note,
      candidate_responded_at = now()
  where id = p_interview;

  insert into public.application_events (org_id, application_id, actor_id, type, payload)
  values (
    v_row.org_id, v_row.application_id, null, 'interview.response',
    jsonb_strip_nulls(jsonb_build_object('interview_id', p_interview, 'title', v_row.title, 'response', p_response, 'note', v_note))
  );
end;
$$;

-- Withdraw an application that's still in progress.
create function public.portal_withdraw(p_application uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := private.portal_email();
  v_row record;
  v_reason text := nullif(left(trim(coalesce(p_reason, '')), 1000), '');
begin
  if v_email is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select a.id, a.org_id, a.withdrawn_at, s.kind
  into v_row
  from public.applications a
  join public.candidates c on c.id = a.candidate_id and c.org_id = a.org_id
  join public.pipeline_stages s on s.id = a.stage_id
  where a.id = p_application and c.email = v_email
  for update of a;

  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
  if v_row.withdrawn_at is not null then
    return; -- already withdrawn: nothing to do
  end if;
  if v_row.kind in ('hired', 'rejected') then
    raise exception 'Application already closed' using errcode = '55000';
  end if;

  update public.applications
  set withdrawn_at = now(), withdrawn_reason = v_reason
  where id = p_application;

  insert into public.application_events (org_id, application_id, actor_id, type, payload)
  values (v_row.org_id, p_application, null, 'application.withdrawn', jsonb_strip_nulls(jsonb_build_object('reason', v_reason)));
end;
$$;

revoke all on function public.portal_applications() from public, anon;
revoke all on function public.portal_application(uuid) from public, anon;
revoke all on function public.portal_respond_interview(uuid, text, text) from public, anon;
revoke all on function public.portal_withdraw(uuid, text) from public, anon;
grant execute on function public.portal_applications() to authenticated;
grant execute on function public.portal_application(uuid) to authenticated;
grant execute on function public.portal_respond_interview(uuid, text, text) to authenticated;
grant execute on function public.portal_withdraw(uuid, text) to authenticated;
