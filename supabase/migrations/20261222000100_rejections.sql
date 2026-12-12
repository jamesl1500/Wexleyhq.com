-- Rejecting candidates properly.
--
-- 1. Structured reasons: applications.rejection_category (fixed list, for
--    reporting), alongside the existing internal note (rejected_reason).
-- 2. A kind rejection email, optionally delayed. Until it goes out, the
--    candidate portal keeps showing the status they had before
--    (rejected_from_kind until rejection_visible_at), so the portal never
--    breaks the news ahead of the email.
-- 3. Moving someone out of Rejected cancels a rejection email that hasn't been
--    sent yet (trigger below), so the board's Undo also undoes the email.
-- 4. reject_applications(): reject many at once, under the caller's RLS.
-- Keep the categories in step with REJECTION_CATEGORIES in src/lib/dashboard/schemas.ts.

-- ---------------------------------------------------------------------------
-- 1. Columns
-- ---------------------------------------------------------------------------
alter table public.applications
  add column rejection_category text check (rejection_category in (
    'requirements', 'experience', 'skills', 'other_candidate', 'position_filled',
    'compensation', 'location', 'unresponsive', 'other'
  )),
  add column rejected_from_kind public.stage_kind,
  add column rejection_visible_at timestamptz,
  add column rejection_email boolean not null default false;

-- Rejection emails are linked to their application so they can be cancelled.
alter table public.email_outbox
  add column application_id uuid references public.applications (id) on delete cascade;
create index email_outbox_application_idx on public.email_outbox (application_id) where application_id is not null;

alter table public.email_outbox drop constraint email_outbox_status_check;
alter table public.email_outbox
  add constraint email_outbox_status_check check (status in ('pending', 'sending', 'sent', 'failed', 'cancelled'));

-- ---------------------------------------------------------------------------
-- 2. move_application: category, email timing, and what it moved to
-- ---------------------------------------------------------------------------
drop function public.move_application(uuid, uuid, text);

-- p_visible_at: when the candidate may learn of a rejection (the email's send
-- time); null means now. p_email: whether a rejection email is being sent.
-- Returns the new stage kind and, for a rejection, when it becomes visible.
create function public.move_application(
  p_application uuid,
  p_stage uuid,
  p_reason text default null,
  p_category text default null,
  p_visible_at timestamptz default null,
  p_email boolean default false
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
  end if;

  update public.applications
  set stage_id = p_stage,
      rejected_reason = case when v_to.kind = 'rejected' then v_reason end,
      rejection_category = case when v_to.kind = 'rejected' then p_category end,
      rejected_from_kind = case when v_to.kind = 'rejected' then v_from.kind end,
      rejection_visible_at = v_visible,
      rejection_email = (v_to.kind = 'rejected' and coalesce(p_email, false))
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
      'email_at', case when v_to.kind = 'rejected' and coalesce(p_email, false) then v_visible end
    ))
  );

  return jsonb_strip_nulls(jsonb_build_object('to_kind', v_to.kind, 'changed', true, 'visible_at', v_visible));
end;
$$;

revoke all on function public.move_application(uuid, uuid, text, text, timestamptz, boolean) from public, anon;
grant execute on function public.move_application(uuid, uuid, text, text, timestamptz, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Bulk reject
-- ---------------------------------------------------------------------------
-- Moves each application to its own job's Rejected stage. Runs as the caller,
-- so RLS decides; anything already rejected, missing or not visible is
-- skipped. Returns the ids that were rejected.
create function public.reject_applications(
  p_applications uuid[],
  p_reason text default null,
  p_category text default null,
  p_visible_at timestamptz default null,
  p_email boolean default false
)
returns setof uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row record;
begin
  if coalesce(array_length(p_applications, 1), 0) > 200 then
    raise exception 'Reject at most 200 at a time' using errcode = '22023';
  end if;

  for v_row in
    select a.id, rs.id as rejected_stage
    from public.applications a
    join public.pipeline_stages cur on cur.id = a.stage_id
    join lateral (
      select s.id from public.pipeline_stages s
      where s.job_id = a.job_id and s.kind = 'rejected'
      order by s.position
      limit 1
    ) rs on true
    where a.id = any (p_applications) and cur.kind <> 'rejected'
  loop
    perform public.move_application(v_row.id, v_row.rejected_stage, p_reason, p_category, p_visible_at, p_email);
    return next v_row.id;
  end loop;
end;
$$;

revoke all on function public.reject_applications(uuid[], text, text, timestamptz, boolean) from public, anon;
grant execute on function public.reject_applications(uuid[], text, text, timestamptz, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Undoing a rejection cancels its unsent email
-- ---------------------------------------------------------------------------
create function private.cancel_rejection_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.pipeline_stages s where s.id = old.stage_id and s.kind = 'rejected')
     and not exists (select 1 from public.pipeline_stages s where s.id = new.stage_id and s.kind = 'rejected') then
    update public.email_outbox
    set status = 'cancelled', last_error = 'Candidate moved out of Rejected before sending'
    where application_id = new.id and template = 'application_rejected' and status = 'pending';
  end if;
  return new;
end;
$$;

revoke all on function private.cancel_rejection_email() from public, anon, authenticated;

create trigger cancel_rejection_email after update of stage_id on public.applications
  for each row when (old.stage_id is distinct from new.stage_id)
  execute function private.cancel_rejection_email();

-- ---------------------------------------------------------------------------
-- 5. Candidate portal: a pending rejection shows as the previous status
-- ---------------------------------------------------------------------------
create function private.portal_visible_kind(p_kind public.stage_kind, p_visible_at timestamptz, p_from_kind public.stage_kind)
returns public.stage_kind
language sql
stable
set search_path = ''
as $$
  select case
    when p_kind = 'rejected' and p_visible_at > now() then coalesce(nullif(p_from_kind, 'rejected'), 'screen'::public.stage_kind)
    else p_kind
  end;
$$;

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
        -- A rejection the candidate hasn't been told about yet stays off their timeline.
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
