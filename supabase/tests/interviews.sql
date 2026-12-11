-- Database tests for interviews, scorecards and insights
-- (migration 20261212000100_interviews_insights). Same harness as the other
-- files: one DO block that always raises, so everything rolls back.
-- Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_a uuid := gen_random_uuid();
  recruiter_a uuid := gen_random_uuid();
  int_a uuid := gen_random_uuid();
  int_a2 uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  org_a uuid; org_b uuid; job_a uuid; applied_a uuid; cand uuid; app uuid; app2 uuid; cand2 uuid;
  v_interview uuid; v_interview2 uuid; v_card uuid;
  n bigint; v_ins jsonb;
  checks int := 0;
begin
  insert into auth.users (id, email, aud, role) values
    (owner_a, 'o-' || owner_a || '@test.invalid', 'authenticated', 'authenticated'),
    (recruiter_a, 'r-' || recruiter_a || '@test.invalid', 'authenticated', 'authenticated'),
    (int_a, 'i-' || int_a || '@test.invalid', 'authenticated', 'authenticated'),
    (int_a2, 'i2-' || int_a2 || '@test.invalid', 'authenticated', 'authenticated'),
    (owner_b, 'ob-' || owner_b || '@test.invalid', 'authenticated', 'authenticated');

  insert into public.organizations (name, slug, plan) values ('A', 'int-a-' || left(replace(owner_a::text, '-', ''), 12), 'growth') returning id into org_a;
  insert into public.organizations (name, slug, plan) values ('B', 'int-b-' || left(replace(owner_b::text, '-', ''), 12), 'growth') returning id into org_b;
  insert into public.org_members (org_id, user_id, role) values
    (org_a, owner_a, 'owner'), (org_a, recruiter_a, 'recruiter'), (org_a, int_a, 'interviewer'),
    (org_a, int_a2, 'interviewer'), (org_b, owner_b, 'owner');
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_a, 'Eng', 'eng', 'open', owner_a) returning id into job_a;
  select id into applied_a from public.pipeline_stages where job_id = job_a and kind = 'applied';
  insert into public.candidates (org_id, email, full_name) values (org_a, 'c@test.invalid', 'C') returning id into cand;
  insert into public.candidates (org_id, email, full_name) values (org_a, 'c2@test.invalid', 'C2') returning id into cand2;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand, applied_a) returning id into app;
  insert into public.applications (org_id, job_id, candidate_id, stage_id, updated_at)
    values (org_a, job_a, cand2, applied_a, now() - interval '10 days') returning id into app2;
  -- The updated_at trigger only fires on UPDATE, so the backdated row stays stale.

  set local role authenticated;

  -- ---- Scheduling -------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', recruiter_a, 'role', 'authenticated')::text, true);
  v_interview := public.schedule_interview(app, '  Technical  ', now() + interval '1 day', 60, array[int_a, int_a], 'https://meet.test/x');
  select count(*) into n from public.interviews where id = v_interview and title = 'Technical' and interviewer_ids = array[int_a];
  if n <> 1 then raise exception 'FAILED: recruiter schedules (trimmed title, deduped interviewers)'; end if;
  select count(*) into n from public.application_events where application_id = app and type = 'interview.scheduled' and actor_id = recruiter_a;
  if n <> 1 then raise exception 'FAILED: scheduling logs an event'; end if;
  checks := checks + 1;

  begin
    perform public.schedule_interview(app, 'X', now(), 30, array[owner_b], null);
    raise exception 'FAILED: outsider added as interviewer';
  exception when check_violation then checks := checks + 1;
  end;

  -- ---- Interviewer visibility -------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', int_a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.interviews;
  if n <> 1 then raise exception 'FAILED: assigned interviewer sees their interview (saw %)', n; end if;
  begin
    perform public.schedule_interview(app, 'Sneaky', now(), 30, array[int_a], null);
    raise exception 'FAILED: interviewer scheduled an interview';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', int_a2, 'role', 'authenticated')::text, true);
  select count(*) into n from public.interviews;
  if n <> 0 then raise exception 'FAILED: unassigned interviewer sees interviews (saw %)', n; end if;
  checks := checks + 1;

  -- ---- Scorecards ---------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', int_a, 'role', 'authenticated')::text, true);
  insert into public.scorecards (org_id, interview_id, author_id, ratings, recommendation, notes, submitted_at)
  values (org_a, v_interview, int_a, '{"technical":4}', 'yes', 'Solid', now()) returning id into v_card;
  checks := checks + 1;

  perform set_config('request.jwt.claims', json_build_object('sub', int_a2, 'role', 'authenticated')::text, true);
  begin
    insert into public.scorecards (org_id, interview_id, author_id, recommendation) values (org_a, v_interview, int_a2, 'no');
    raise exception 'FAILED: unassigned interviewer wrote a scorecard';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  select count(*) into n from public.scorecards;
  if n <> 0 then raise exception 'FAILED: interviewer sees someone else''s scorecard'; end if;
  checks := checks + 1;

  -- A second interview int_a isn't on; int_a can't move their scorecard there.
  perform set_config('request.jwt.claims', json_build_object('sub', recruiter_a, 'role', 'authenticated')::text, true);
  v_interview2 := public.schedule_interview(app, 'Onsite', now() + interval '2 days', 45, array[int_a2], null);
  perform set_config('request.jwt.claims', json_build_object('sub', int_a, 'role', 'authenticated')::text, true);
  begin
    update public.scorecards set interview_id = v_interview2 where id = v_card;
    raise exception 'FAILED: scorecard re-pointed to an unassigned interview';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', recruiter_a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.scorecards where interview_id = v_interview;
  if n <> 1 then raise exception 'FAILED: staff read scorecards'; end if;
  checks := checks + 1;

  -- ---- Cancelling ---------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', int_a2, 'role', 'authenticated')::text, true);
  begin
    perform public.cancel_interview(v_interview2);
    raise exception 'FAILED: interviewer cancelled an interview';
  exception when no_data_found then checks := checks + 1;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', recruiter_a, 'role', 'authenticated')::text, true);
  perform public.cancel_interview(v_interview2);
  select count(*) into n from public.interviews where id = v_interview2;
  if n <> 0 then raise exception 'FAILED: staff cancels'; end if;
  select count(*) into n from public.application_events where application_id = app and type = 'interview.cancelled';
  if n <> 1 then raise exception 'FAILED: cancelling logs an event'; end if;
  checks := checks + 1;

  -- ---- Removed members lose sight of their interviews ---------------------------
  reset role;
  delete from public.org_members where org_id = org_a and user_id = int_a;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', int_a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.interviews;
  if n <> 0 then raise exception 'FAILED: removed member still sees interviews'; end if;
  checks := checks + 1;

  -- ---- Insights -------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', recruiter_a, 'role', 'authenticated')::text, true);
  v_ins := public.org_insights(org_a);
  if jsonb_array_length(v_ins -> 'daily') <> 14 then raise exception 'FAILED: 14 days of history'; end if;
  if (v_ins -> 'funnel' ->> 'applied')::int <> 2 then raise exception 'FAILED: funnel counts (got %)', v_ins -> 'funnel'; end if;
  if (v_ins ->> 'stale')::int <> 1 then raise exception 'FAILED: stale count (got %)', v_ins ->> 'stale'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_b, 'role', 'authenticated')::text, true);
  v_ins := public.org_insights(org_a);
  if v_ins -> 'funnel' <> '{}'::jsonb or (v_ins ->> 'stale')::int <> 0 then raise exception 'FAILED: insights leak to another org'; end if;
  checks := checks + 1;

  reset role;

  if has_function_privilege('anon', 'public.schedule_interview(uuid, text, timestamptz, integer, uuid[], text)', 'execute')
     or has_function_privilege('anon', 'public.cancel_interview(uuid)', 'execute')
     or has_function_privilege('anon', 'public.org_insights(uuid)', 'execute')
     or has_function_privilege('authenticated', 'private.check_interviewers()', 'execute') then
    raise exception 'FAILED: function grants';
  end if;
  checks := checks + 1;

  raise exception 'ALL PASSED (% checks)', checks;
end $$;
