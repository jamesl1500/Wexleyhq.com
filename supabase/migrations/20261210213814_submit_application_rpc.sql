-- Atomic candidate submission: find-or-create candidate, link resume, create the
-- application in the job's first stage, and write the audit event, all in one
-- transaction. Callable only with the secret key (service_role) from the apply API.

create function public.submit_application(
  p_job_id uuid,
  p_resume_id uuid,
  p_email text,
  p_full_name text,
  p_phone text,
  p_location text,
  p_links jsonb,
  p_answers jsonb,
  p_ai_prefilled_fields text[],
  p_source text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org_id uuid;
  v_email text := lower(trim(p_email));
  v_candidate_id uuid;
  v_stage_id uuid;
  v_application_id uuid;
begin
  select j.org_id into v_org_id
  from public.jobs j
  where j.id = p_job_id and j.status = 'open';

  if v_org_id is null then
    raise exception 'job_not_open' using errcode = 'P0002';
  end if;

  -- Never overwrite an existing candidate's details from a public form.
  insert into public.candidates (org_id, email, full_name, phone, location, links)
  values (v_org_id, v_email, p_full_name, p_phone, p_location, coalesce(p_links, '{}'::jsonb))
  on conflict (org_id, email) do nothing
  returning id into v_candidate_id;

  if v_candidate_id is null then
    select c.id into v_candidate_id
    from public.candidates c
    where c.org_id = v_org_id and c.email = v_email;
  end if;

  select s.id into v_stage_id
  from public.pipeline_stages s
  where s.job_id = p_job_id
  order by (s.kind = 'applied') desc, s.position
  limit 1;

  if v_stage_id is null then
    raise exception 'job_has_no_stages' using errcode = 'P0002';
  end if;

  if p_resume_id is not null then
    update public.resumes r
    set candidate_id = v_candidate_id
    where r.id = p_resume_id
      and r.org_id = v_org_id
      and r.candidate_id is null;

    if not found then
      raise exception 'resume_unavailable' using errcode = 'P0002';
    end if;
  end if;

  -- unique (job_id, candidate_id) raises 23505 if they already applied.
  insert into public.applications (
    org_id, job_id, candidate_id, resume_id, stage_id, answers, ai_prefilled_fields, source
  )
  values (
    v_org_id, p_job_id, v_candidate_id, p_resume_id, v_stage_id,
    coalesce(p_answers, '{}'::jsonb), coalesce(p_ai_prefilled_fields, '{}'), p_source
  )
  returning id into v_application_id;

  insert into public.application_events (org_id, application_id, type, payload)
  values (
    v_org_id,
    v_application_id,
    'application.submitted',
    jsonb_build_object(
      'source', p_source,
      'resume_id', p_resume_id,
      'ai_prefilled_fields', to_jsonb(coalesce(p_ai_prefilled_fields, '{}'::text[]))
    )
  );

  return v_application_id;
end;
$$;

revoke all on function public.submit_application(uuid, uuid, text, text, text, text, jsonb, jsonb, text[], text)
  from public, anon, authenticated;
grant execute on function public.submit_application(uuid, uuid, text, text, text, text, jsonb, jsonb, text[], text)
  to service_role;
