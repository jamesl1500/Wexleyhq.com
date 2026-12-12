-- Candidate self-scheduling: staff offer a few times, the candidate picks one
-- in the portal.
--
-- 1. interviews.slot_options: the offered start times. An interview with
--    offered times and no scheduled_at is waiting for the candidate.
-- 2. private.panel_busy / private.open_slots: which offered times are still
--    free for the whole panel (and at least an hour away).
-- 3. offer_interview_slots: staff create the interview (SECURITY INVOKER, RLS).
-- 4. portal_pick_slot: the candidate takes a time (SECURITY DEFINER, verified
--    email), re-checked under a per-interviewer lock so two candidates can't
--    take the same panel's time.
-- 5. portal_respond_interview: also lets a candidate ask for other times when
--    none of the offered ones work.
-- 6. portal_applications / portal_application: the offers, with only open times.

-- ---------------------------------------------------------------------------
-- 1. Offered times
-- ---------------------------------------------------------------------------
alter table public.interviews
  add column slot_options timestamptz[] not null default '{}'
    check (cardinality(slot_options) <= 10);

-- ---------------------------------------------------------------------------
-- 2. Availability
-- ---------------------------------------------------------------------------
-- True if anyone in p_panel has another scheduled interview overlapping
-- [p_start, p_start + p_minutes). Looks across workspaces: a person can be on
-- several teams, and their time is their time.
create function private.panel_busy(p_panel uuid[], p_start timestamptz, p_minutes integer, p_except uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.interviews i
    where i.id <> p_except
      and i.scheduled_at is not null
      and i.interviewer_ids && p_panel
      and tstzrange(i.scheduled_at, i.scheduled_at + make_interval(mins => i.duration_minutes))
          && tstzrange(p_start, p_start + make_interval(mins => p_minutes))
  );
$$;

revoke all on function private.panel_busy(uuid[], timestamptz, integer, uuid) from public, anon, authenticated;

-- The offered times a candidate can still pick, earliest first.
create function private.open_slots(p_interview uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(s.slot order by s.slot), '[]'::jsonb)
  from public.interviews i
  cross join lateral unnest(i.slot_options) as s(slot)
  where i.id = p_interview
    and i.scheduled_at is null
    and s.slot > now() + interval '1 hour'
    and not private.panel_busy(i.interviewer_ids, s.slot, i.duration_minutes, i.id);
$$;

revoke all on function private.open_slots(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Staff offer times
-- ---------------------------------------------------------------------------
create function public.offer_interview_slots(
  p_application uuid,
  p_title text,
  p_slots timestamptz[],
  p_duration integer,
  p_interviewers uuid[],
  p_meeting_url text default null,
  p_time_zone text default null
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
  v_slots timestamptz[] := array(select distinct s from unnest(coalesce(p_slots, '{}')) s where s is not null order by s);
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if cardinality(v_slots) not between 1 and 10 then
    raise exception 'Offer between 1 and 10 times' using errcode = '22023';
  end if;
  if v_slots[1] <= now() + interval '1 hour' then
    raise exception 'Offer times at least an hour from now' using errcode = '22023';
  end if;

  select a.org_id into v_org from public.applications a where a.id = p_application;
  if v_org is null then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;

  -- RLS on interviews only lets staff insert, as themselves.
  insert into public.interviews (org_id, application_id, title, scheduled_at, duration_minutes, interviewer_ids,
                                 meeting_url, created_by, slot_options, time_zone)
  values (v_org, p_application, v_title, null, p_duration, coalesce(p_interviewers, '{}'),
          nullif(btrim(coalesce(p_meeting_url, '')), ''), v_user, v_slots, nullif(left(p_time_zone, 64), ''))
  returning id into v_id;

  insert into public.application_events (org_id, application_id, actor_id, type, payload)
  values (v_org, p_application, v_user, 'interview.slots_offered',
          jsonb_build_object('interview_id', v_id, 'title', v_title, 'count', cardinality(v_slots)));

  return v_id;
end;
$$;

revoke all on function public.offer_interview_slots(uuid, text, timestamptz[], integer, uuid[], text, text) from public, anon;
grant execute on function public.offer_interview_slots(uuid, text, timestamptz[], integer, uuid[], text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. The candidate picks a time
-- ---------------------------------------------------------------------------
create function public.portal_pick_slot(p_interview uuid, p_slot timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := private.portal_email();
  v_row record;
  v_person uuid;
begin
  if v_email is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select i.id, i.org_id, i.application_id, i.title, i.scheduled_at, i.slot_options, i.duration_minutes, i.interviewer_ids,
         a.withdrawn_at,
         private.portal_visible_kind(s.kind, a.rejection_visible_at, a.rejected_from_kind) as kind
  into v_row
  from public.interviews i
  join public.applications a on a.id = i.application_id
  join public.candidates c on c.id = a.candidate_id and c.org_id = a.org_id
  join public.pipeline_stages s on s.id = a.stage_id
  where i.id = p_interview and c.email = v_email
  for update of i;

  if not found then
    raise exception 'Interview not found' using errcode = 'P0002';
  end if;
  if v_row.withdrawn_at is not null or v_row.kind in ('hired', 'rejected') then
    raise exception 'Application closed' using errcode = '55000';
  end if;
  if v_row.scheduled_at is not null then
    raise exception 'A time is already set' using errcode = '55000', hint = 'already_scheduled';
  end if;
  if not (p_slot = any (v_row.slot_options)) or p_slot <= now() + interval '1 hour' then
    raise exception 'That time is no longer available' using errcode = '55000', hint = 'slot_taken';
  end if;

  -- One picker at a time per interviewer, in a fixed order (no deadlocks).
  for v_person in select distinct u from unnest(v_row.interviewer_ids) u order by u loop
    perform pg_advisory_xact_lock(hashtextextended('interviewer:' || v_person::text, 0));
  end loop;
  if private.panel_busy(v_row.interviewer_ids, p_slot, v_row.duration_minutes, v_row.id) then
    raise exception 'That time is no longer available' using errcode = '55000', hint = 'slot_taken';
  end if;

  update public.interviews
  set scheduled_at = p_slot,
      slot_options = '{}',
      candidate_response = 'confirmed',
      candidate_note = null,
      candidate_responded_at = now()
  where id = p_interview;

  insert into public.application_events (org_id, application_id, actor_id, type, payload)
  values (v_row.org_id, v_row.application_id, null, 'interview.scheduled',
          jsonb_build_object('interview_id', p_interview, 'title', v_row.title, 'scheduled_at', p_slot, 'picked_by', 'candidate'));
end;
$$;

revoke all on function public.portal_pick_slot(uuid, timestamptz) from public, anon;
grant execute on function public.portal_pick_slot(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Responses: "none of these work" on an offer
-- ---------------------------------------------------------------------------
-- Same as 20261217000100, except an interview still waiting for the candidate
-- to pick a time accepts reschedule_requested (and can't be "confirmed").
create or replace function public.portal_respond_interview(p_interview uuid, p_response text, p_note text default null)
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

  select i.id, i.org_id, i.application_id, i.title, i.scheduled_at, cardinality(i.slot_options) as offered, a.withdrawn_at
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
  if v_row.scheduled_at is null then
    if v_row.offered = 0 or p_response <> 'reschedule_requested' then
      raise exception 'Pick one of the offered times' using errcode = '55000';
    end if;
  elsif v_row.scheduled_at <= now() then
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

-- ---------------------------------------------------------------------------
-- 6. Portal reads: same as 20261222000100, plus the offers
-- ---------------------------------------------------------------------------
create or replace function public.portal_applications()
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
        'status', private.portal_status(private.portal_visible_kind(s.kind, a.rejection_visible_at, a.rejected_from_kind), a.withdrawn_at),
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
        ),
        'times_to_pick', (
          select count(*)
          from public.interviews i
          where i.application_id = a.id and i.scheduled_at is null and cardinality(i.slot_options) > 0
            and i.candidate_response is distinct from 'reschedule_requested'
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

create or replace function public.portal_application(p_application uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id,
    'applied_at', a.created_at,
    'status', private.portal_status(private.portal_visible_kind(s.kind, a.rejection_visible_at, a.rejected_from_kind), a.withdrawn_at),
    'withdrawn_at', a.withdrawn_at,
    'job', jsonb_build_object(
      'title', j.title, 'slug', j.slug, 'location', j.location,
      'remote_type', j.remote_type, 'employment_type', j.employment_type,
      'open', j.status = 'open', 'questions', coalesce(j.form_schema -> 'questions', '[]'::jsonb)
    ),
    'org', jsonb_build_object('name', o.name, 'slug', o.slug, 'accent', o.branding ->> 'accent'),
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
    'slot_offers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'title', i.title, 'duration_minutes', i.duration_minutes,
        'panel', private.portal_panel(i.interviewer_ids),
        'slots', private.open_slots(i.id),
        'candidate_response', i.candidate_response, 'candidate_note', i.candidate_note
      ) order by i.created_at)
      from public.interviews i
      where i.application_id = a.id and i.scheduled_at is null and cardinality(i.slot_options) > 0
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'type', e.type,
        'at', e.created_at,
        'kind', e.payload ->> 'to_kind',
        'title', case when e.type like 'interview.%' then e.payload ->> 'title' end
      ) order by e.created_at)
      from public.application_events e
      where e.application_id = a.id
        and e.type in ('application.submitted', 'stage_changed', 'interview.scheduled', 'interview.cancelled',
                       'application.withdrawn', 'application.updated')
        and not (e.type = 'stage_changed' and e.payload ->> 'to_kind' = 'rejected' and a.rejection_visible_at > now())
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
