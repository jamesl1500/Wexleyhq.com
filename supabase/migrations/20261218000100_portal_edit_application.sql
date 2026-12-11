-- Candidate portal: candidates can edit an application while it's still open.
--
--   1. public.portal_update_application(): update your own contact details, links and
--      answers. Email stays fixed: it's how the portal finds your applications.
--   2. public.portal_application(): recreated so the candidate's history shows edits.
--
-- Depends on 20261217000100_candidate_portal (and its fix, 20261217000200).

-- ---------------------------------------------------------------------------
-- 1. Edit
-- ---------------------------------------------------------------------------

-- Returns { "changed": [...] }: the standard field names ("phone", "linkedin_url", ...)
-- and "q:<question id>" for each answer that changed. Nothing changed, nothing written.
--
-- Contact details live on the candidate row, which is per organization: editing them
-- here updates them for every application to this organization, as resubmitting would.
--
-- The app validates answers fully (options, numbers) before calling. These checks
-- are the floor for anyone calling the function directly: only the job's questions,
-- plain strings, bounded lengths, required questions answered.
create function public.portal_update_application(
  p_application uuid,
  p_full_name text,
  p_phone text,
  p_location text,
  p_links jsonb,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := private.portal_email();
  v_row record;
  v_name text := trim(coalesce(p_full_name, ''));
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_location text := nullif(trim(coalesce(p_location, '')), '');
  v_links jsonb;
  v_questions jsonb;
  v_answers jsonb;
  v_changed text[] := '{}';
  v_changed_answers text[];
  v_previous jsonb := '{}';
  k text;
begin
  if v_email is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  -- ---- Shape --------------------------------------------------------------
  if v_name = '' or length(v_name) > 200 then
    raise exception 'Enter your name (200 characters or fewer)' using errcode = '22023';
  end if;
  if length(v_phone) > 50 or length(v_location) > 200 then
    raise exception 'Phone or location is too long' using errcode = '22023';
  end if;
  if p_links is null or jsonb_typeof(p_links) <> 'object'
     or p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'Links and answers must be objects' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_each(p_links) e
    where e.key not in ('linkedin', 'github', 'portfolio')
       or jsonb_typeof(e.value) <> 'string'
       or (trim(e.value #>> '{}') <> '' and (trim(e.value #>> '{}') !~* '^https?://[^\s]+$' or length(e.value #>> '{}') > 500))
  ) then
    raise exception 'Links must be http(s) addresses' using errcode = '22023';
  end if;
  select coalesce(jsonb_object_agg(e.key, trim(e.value #>> '{}')), '{}'::jsonb)
  into v_links
  from jsonb_each(p_links) e
  where trim(e.value #>> '{}') <> '';

  -- ---- The application: yours, and still open --------------------------------
  select a.id, a.org_id, a.candidate_id, a.withdrawn_at, a.answers, a.ai_prefilled_fields,
         s.kind, c.full_name, c.phone, c.location, c.links, j.form_schema
  into v_row
  from public.applications a
  join public.candidates c on c.id = a.candidate_id and c.org_id = a.org_id
  join public.jobs j on j.id = a.job_id
  join public.pipeline_stages s on s.id = a.stage_id
  where a.id = p_application and c.email = v_email
  for update of a, c;

  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
  if v_row.withdrawn_at is not null then
    raise exception 'Application withdrawn' using errcode = '55000';
  end if;
  if v_row.kind in ('hired', 'rejected') then
    raise exception 'Application already closed' using errcode = '55000';
  end if;

  -- ---- Answers: only the job's current questions ------------------------------
  v_questions := case
    when jsonb_typeof(v_row.form_schema -> 'questions') = 'array' then v_row.form_schema -> 'questions'
    else '[]'::jsonb
  end;
  if exists (
    select 1 from jsonb_each(p_answers) e
    where jsonb_typeof(e.value) <> 'string'
       or length(e.value #>> '{}') > 5000
       or not exists (select 1 from jsonb_array_elements(v_questions) q where q ->> 'id' = e.key)
  ) then
    raise exception 'Unknown or invalid answer' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_questions) q
    where coalesce((q ->> 'required')::boolean, false)
      and trim(coalesce(p_answers ->> (q ->> 'id'), '')) = ''
  ) then
    raise exception 'Answer the required questions' using errcode = '22023';
  end if;

  -- Answers to questions the job no longer asks are kept as they were.
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
  into v_answers
  from jsonb_each(coalesce(v_row.answers, '{}'::jsonb)) e
  where not exists (select 1 from jsonb_array_elements(v_questions) q where q ->> 'id' = e.key);
  v_answers := v_answers || coalesce((
    select jsonb_object_agg(e.key, trim(e.value #>> '{}'))
    from jsonb_each(p_answers) e
    where trim(e.value #>> '{}') <> ''
  ), '{}'::jsonb);

  -- ---- What changed ----------------------------------------------------------
  if v_name is distinct from v_row.full_name then
    v_changed := v_changed || 'full_name'::text;
    v_previous := v_previous || jsonb_build_object('full_name', v_row.full_name);
  end if;
  if v_phone is distinct from v_row.phone then
    v_changed := v_changed || 'phone'::text;
    v_previous := v_previous || jsonb_build_object('phone', v_row.phone);
  end if;
  if v_location is distinct from v_row.location then
    v_changed := v_changed || 'location'::text;
    v_previous := v_previous || jsonb_build_object('location', v_row.location);
  end if;
  foreach k in array array['linkedin', 'github', 'portfolio'] loop
    if v_links -> k is distinct from v_row.links -> k then
      v_changed := v_changed || (k || '_url');
      v_previous := v_previous || jsonb_build_object(k || '_url', v_row.links ->> k);
    end if;
  end loop;

  select coalesce(array_agg(x.key order by x.key), '{}')
  into v_changed_answers
  from (
    select e.key from jsonb_each(v_answers) e
    union
    select e.key from jsonb_each(coalesce(v_row.answers, '{}'::jsonb)) e
  ) x
  where v_answers -> x.key is distinct from v_row.answers -> x.key;

  if cardinality(v_changed) = 0 and cardinality(v_changed_answers) = 0 then
    return jsonb_build_object('changed', '[]'::jsonb);
  end if;

  foreach k in array v_changed_answers loop
    v_previous := v_previous || jsonb_build_object('q:' || k, v_row.answers ->> k);
  end loop;

  -- ---- Write -----------------------------------------------------------------
  update public.candidates
  set full_name = v_name, phone = v_phone, location = v_location, links = v_links
  where id = v_row.candidate_id;

  -- A field the candidate rewrote is no longer "filled from the resume".
  update public.applications
  set answers = v_answers,
      ai_prefilled_fields = array(
        select f from unnest(v_row.ai_prefilled_fields) f
        where not (f = any (v_changed))
          and not (f = any (array(select 'q:' || x from unnest(v_changed_answers) x)))
      )
  where id = p_application;

  -- Staff-only event: the portal's history shows that an edit happened, never the values.
  insert into public.application_events (org_id, application_id, actor_id, type, payload)
  values (
    v_row.org_id, p_application, null, 'application.updated',
    jsonb_build_object('fields', to_jsonb(v_changed), 'answers', to_jsonb(v_changed_answers), 'previous', v_previous)
  );

  return jsonb_build_object(
    'changed',
    to_jsonb(v_changed || array(select 'q:' || x from unnest(v_changed_answers) x))
  );
end;
$$;

revoke all on function public.portal_update_application(uuid, text, text, text, jsonb, jsonb) from public, anon;
grant execute on function public.portal_update_application(uuid, text, text, text, jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Detail: same as 20261217000100, plus application.updated in the history
--    (type and time only).
-- ---------------------------------------------------------------------------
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
    'status', private.portal_status(s.kind, a.withdrawn_at),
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
