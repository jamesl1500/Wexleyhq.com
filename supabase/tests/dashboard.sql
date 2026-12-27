-- Database tests for the staff dashboard (migration 20261211000100_staff_dashboard).
-- Same harness as invitations.sql: one DO block that always raises at the end,
-- so everything rolls back. Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_a uuid := gen_random_uuid();
  recruiter_a uuid := gen_random_uuid();
  manager_a uuid := gen_random_uuid();
  interviewer_a uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  org_a uuid; org_b uuid;
  job_a uuid; job_b uuid;
  applied_a uuid; screen_a uuid; rejected_a uuid; applied_b uuid;
  cand1 uuid; cand2 uuid; cand_b uuid;
  app1 uuid; app2 uuid; app_b uuid;
  n bigint; v_text text; v_msg text; v_payload jsonb;
  checks int := 0;
begin
  insert into auth.users (id, email, aud, role) values
    (owner_a, 'owner-a-' || owner_a || '@test.invalid', 'authenticated', 'authenticated'),
    (recruiter_a, 'rec-a-' || recruiter_a || '@test.invalid', 'authenticated', 'authenticated'),
    (manager_a, 'hm-a-' || manager_a || '@test.invalid', 'authenticated', 'authenticated'),
    (interviewer_a, 'int-a-' || interviewer_a || '@test.invalid', 'authenticated', 'authenticated'),
    (owner_b, 'owner-b-' || owner_b || '@test.invalid', 'authenticated', 'authenticated');

  -- Fixture data, written as postgres (RLS bypassed).
  insert into public.organizations (name, slug, plan) values ('A', 'dash-a-' || left(replace(owner_a::text, '-', ''), 12), 'growth') returning id into org_a;
  insert into public.organizations (name, slug, plan) values ('B', 'dash-b-' || left(replace(owner_b::text, '-', ''), 12), 'growth') returning id into org_b;
  insert into public.org_members (org_id, user_id, role) values
    (org_a, owner_a, 'owner'), (org_a, recruiter_a, 'recruiter'), (org_a, manager_a, 'hiring_manager'),
    (org_a, interviewer_a, 'interviewer'), (org_b, owner_b, 'owner');
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_a, 'Eng', 'eng', 'open', owner_a) returning id into job_a;
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_b, 'Eng', 'eng', 'open', owner_b) returning id into job_b;
  select id into applied_a from public.pipeline_stages where job_id = job_a and kind = 'applied';
  select id into screen_a from public.pipeline_stages where job_id = job_a and kind = 'screen';
  select id into rejected_a from public.pipeline_stages where job_id = job_a and kind = 'rejected';
  select id into applied_b from public.pipeline_stages where job_id = job_b and kind = 'applied';
  insert into public.candidates (org_id, email, full_name) values (org_a, 'c1@test.invalid', 'One') returning id into cand1;
  insert into public.candidates (org_id, email, full_name) values (org_a, 'c2@test.invalid', 'Two') returning id into cand2;
  insert into public.candidates (org_id, email, full_name) values (org_b, 'cb@test.invalid', 'B One') returning id into cand_b;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand1, applied_a) returning id into app1;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand2, applied_a) returning id into app2;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_b, job_b, cand_b, applied_b) returning id into app_b;
  insert into public.interviews (org_id, application_id, interviewer_ids, created_by) values (org_a, app1, array[interviewer_a], owner_a);

  set local role authenticated;

  -- ---- Tenant isolation -------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', recruiter_a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.applications;
  if n <> 2 then raise exception 'FAILED: recruiter A sees only org A applications (saw %)', n; end if;
  select count(*) into n from public.candidates where org_id = org_b;
  if n <> 0 then raise exception 'FAILED: recruiter A sees org B candidates (saw %)', n; end if;
  select count(*) into n from public.jobs where org_id = org_b;
  if n <> 0 then raise exception 'FAILED: recruiter A sees org B jobs'; end if;
  checks := checks + 1;

  -- ---- Interviewer sees only their assigned application -----------------------
  perform set_config('request.jwt.claims', json_build_object('sub', interviewer_a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.applications;
  if n <> 1 then raise exception 'FAILED: interviewer sees only assigned application (saw %)', n; end if;
  select count(*) into n from public.candidates;
  if n <> 1 then raise exception 'FAILED: interviewer sees only assigned candidate (saw %)', n; end if;
  checks := checks + 1;

  -- Interviewers can't move anyone.
  begin
    perform public.move_application(app1, screen_a);
    raise exception 'FAILED: interviewer moved a candidate';
  exception when no_data_found then checks := checks + 1;
  end;

  -- ---- move_application -------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', recruiter_a, 'role', 'authenticated')::text, true);
  perform public.move_application(app1, screen_a);
  select s.kind::text into v_text from public.applications a join public.pipeline_stages s on s.id = a.stage_id where a.id = app1;
  if v_text <> 'screen' then raise exception 'FAILED: recruiter moved to screen (got %)', v_text; end if;
  select payload into v_payload from public.application_events where application_id = app1 and type = 'stage_changed' order by id desc limit 1;
  if v_payload ->> 'from' <> 'Applied' or v_payload ->> 'to' <> 'Screen' then
    raise exception 'FAILED: stage event payload (got %)', v_payload;
  end if;
  select count(*) into n from public.application_events where application_id = app1 and actor_id = recruiter_a;
  if n <> 1 then raise exception 'FAILED: event attributed to the mover'; end if;
  checks := checks + 1;

  -- Moving to the same stage is a no-op (no duplicate event).
  perform public.move_application(app1, screen_a);
  select count(*) into n from public.application_events where application_id = app1;
  if n <> 1 then raise exception 'FAILED: same-stage move is a no-op (events %)', n; end if;
  checks := checks + 1;

  -- Rejection keeps a trimmed reason; moving back out clears it.
  perform set_config('request.jwt.claims', json_build_object('sub', manager_a, 'role', 'authenticated')::text, true);
  perform public.move_application(app2, rejected_a, '  Not enough experience  ');
  select rejected_reason into v_text from public.applications where id = app2;
  if v_text is distinct from 'Not enough experience' then raise exception 'FAILED: hiring manager rejects with reason (got %)', v_text; end if;
  perform public.move_application(app2, applied_a, 'ignored');
  select rejected_reason into v_text from public.applications where id = app2;
  if v_text is not null then raise exception 'FAILED: reason cleared when un-rejected'; end if;
  checks := checks + 1;

  -- A stage from another job (another org) is refused.
  begin
    perform public.move_application(app1, applied_b);
    raise exception 'FAILED: cross-job stage accepted';
  exception when no_data_found then checks := checks + 1;
  end;

  -- Another org's owner can't move org A's candidates, or see them.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_b, 'role', 'authenticated')::text, true);
  begin
    perform public.move_application(app1, applied_a);
    raise exception 'FAILED: other org moved a candidate';
  exception when no_data_found then checks := checks + 1;
  end;

  -- Direct writes around the RPC are still blocked by RLS.
  update public.applications set stage_id = applied_a where id = app1;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: other org updated an application directly'; end if;
  checks := checks + 1;

  -- ---- org_directory ------------------------------------------------------------
  select count(*) into n from public.org_directory(org_a);
  if n <> 0 then raise exception 'FAILED: non-member reads directory (got % rows)', n; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', interviewer_a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.org_directory(org_a) where email like '%@test.invalid';
  if n <> 4 then raise exception 'FAILED: member reads directory with emails (got %)', n; end if;
  checks := checks + 1;

  -- ---- Summaries ------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', recruiter_a, 'role', 'authenticated')::text, true);
  select total + active * 10 + new_this_week * 100 into n from public.job_summaries(org_a) where id = job_a;
  if n <> 222 then raise exception 'FAILED: job_summaries counts (encoded %)', n; end if;
  select open_jobs * 1000 + active_applications * 100 + new_this_week * 10 + hired_this_month into n from public.org_overview(org_a);
  if n <> 1220 then raise exception 'FAILED: org_overview counts (encoded %)', n; end if;
  select count(*) into n from public.job_summaries(org_b);
  if n <> 0 then raise exception 'FAILED: job_summaries leaks another org'; end if;
  checks := checks + 1;

  reset role;

  -- ---- Grants -----------------------------------------------------------------------
  if has_function_privilege('anon', 'public.move_application(uuid, uuid, text, text, timestamptz, boolean, text, boolean)', 'execute')
     or has_function_privilege('anon', 'public.org_directory(uuid)', 'execute')
     or has_function_privilege('anon', 'public.job_summaries(uuid)', 'execute')
     or has_function_privilege('anon', 'public.org_overview(uuid)', 'execute')
     or has_function_privilege('anon', 'private.staff_org_ids()', 'execute') then
    raise exception 'FAILED: anon can execute a dashboard function';
  end if;
  checks := checks + 1;

  raise exception 'ALL PASSED (% checks)', checks;
end $$;
