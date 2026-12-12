-- Database tests for candidate self-scheduling (20261224000100_self_scheduling).
-- Same harness as the other files: one DO block that always raises, so
-- everything rolls back.
-- Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_a uuid := gen_random_uuid();
  panelist uuid := gen_random_uuid();
  cand_user uuid := gen_random_uuid();
  stranger uuid := gen_random_uuid();
  cand_email text := 'ss-' || cand_user || '@test.invalid';
  org_a uuid; job_a uuid; screen_a uuid;
  cand_a uuid; cand_o uuid; app_a uuid; app_o uuid;
  iv uuid; iv2 uuid; busy uuid;
  t1 timestamptz := date_trunc('hour', now()) + interval '2 days';
  t2 timestamptz := date_trunc('hour', now()) + interval '3 days';
  t3 timestamptz := date_trunc('hour', now()) + interval '4 days';
  v jsonb; n bigint; hint text; r record;
  checks int := 0;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (owner_a, 'o-' || owner_a || '@test.invalid', 'authenticated', 'authenticated', now()),
    (panelist, 'p-' || panelist || '@test.invalid', 'authenticated', 'authenticated', now()),
    (cand_user, cand_email, 'authenticated', 'authenticated', now()),
    (stranger, 's-' || stranger || '@test.invalid', 'authenticated', 'authenticated', now());
  insert into public.organizations (name, slug, plan) values ('Acme', 'ss-a-' || left(replace(owner_a::text, '-', ''), 12), 'growth') returning id into org_a;
  insert into public.org_members (org_id, user_id, role) values (org_a, owner_a, 'owner'), (org_a, panelist, 'recruiter');
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_a, 'Eng', 'eng', 'open', owner_a) returning id into job_a;
  select id into screen_a from public.pipeline_stages where job_id = job_a and kind = 'screen' order by position limit 1;
  insert into public.candidates (org_id, email, full_name) values (org_a, cand_email, 'Ada') returning id into cand_a;
  insert into public.candidates (org_id, email, full_name) values (org_a, 'other@test.invalid', 'Other') returning id into cand_o;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand_a, screen_a) returning id into app_a;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand_o, screen_a) returning id into app_o;

  -- ---- Staff offer times ------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  iv := public.offer_interview_slots(app_a, ' Intro call ', array[t3, t1, t2, t1], 30, array[panelist], null, 'America/New_York');
  select scheduled_at, slot_options, time_zone, title into r from public.interviews where id = iv;
  if r.scheduled_at is not null or r.slot_options <> array[t1, t2, t3] or r.time_zone <> 'America/New_York' or r.title <> 'Intro call' then
    raise exception 'FAILED: offer stored sorted, unique times with no time set, got %', row_to_json(r);
  end if;
  select count(*) into n from public.application_events where application_id = app_a and type = 'interview.slots_offered' and (payload ->> 'count')::int = 3;
  if n <> 1 then raise exception 'FAILED: offer writes an audit event'; end if;
  checks := checks + 1;

  begin
    perform public.offer_interview_slots(app_a, 'x', array[now() + interval '10 minutes'], 30, array[panelist]);
    raise exception 'FAILED: a time within the hour accepted';
  exception when sqlstate '22023' then checks := checks + 1;
  end;
  begin
    perform public.offer_interview_slots(app_a, 'x', '{}', 30, array[panelist]);
    raise exception 'FAILED: an empty offer accepted';
  exception when sqlstate '22023' then checks := checks + 1;
  end;

  -- The panelist gets booked elsewhere over t2.
  reset role;
  insert into public.interviews (org_id, application_id, title, scheduled_at, duration_minutes, interviewer_ids, created_by)
    values (org_a, app_o, 'Other', t2 + interval '15 minutes', 45, array[panelist], owner_a) returning id into busy;

  -- ---- The candidate sees only open times -------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', cand_user, 'role', 'authenticated')::text, true);
  v := public.portal_application(app_a);
  if jsonb_array_length(v -> 'slot_offers') <> 1
     or (v -> 'slot_offers' -> 0 -> 'slots') <> to_jsonb(array[t1, t3]) then
    raise exception 'FAILED: offer lists open times only, got %', v -> 'slot_offers';
  end if;
  select (e ->> 'times_to_pick')::int into n from jsonb_array_elements(public.portal_applications()) e where e ->> 'id' = app_a::text;
  if n <> 1 then raise exception 'FAILED: the list counts times to pick, got %', n; end if;
  checks := checks + 1;

  -- A busy time, and one never offered, are refused.
  begin
    perform public.portal_pick_slot(iv, t2);
    raise exception 'FAILED: picked a time the panel is busy for';
  exception when sqlstate '55000' then
    get stacked diagnostics hint = pg_exception_hint;
    if hint <> 'slot_taken' then raise exception 'FAILED: busy time hint %', hint; end if;
    checks := checks + 1;
  end;
  begin
    perform public.portal_pick_slot(iv, t1 + interval '5 minutes');
    raise exception 'FAILED: picked a time that was never offered';
  exception when sqlstate '55000' then checks := checks + 1;
  end;

  -- "Confirmed" makes no sense before a time is picked.
  begin
    perform public.portal_respond_interview(iv, 'confirmed');
    raise exception 'FAILED: confirmed an interview with no time';
  exception when sqlstate '55000' then checks := checks + 1;
  end;

  -- Someone else can't pick for this candidate.
  perform set_config('request.jwt.claims', json_build_object('sub', stranger, 'role', 'authenticated')::text, true);
  begin
    perform public.portal_pick_slot(iv, t1);
    raise exception 'FAILED: a stranger picked a time';
  exception when sqlstate 'P0002' then checks := checks + 1;
  end;

  -- ---- Picking ------------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', cand_user, 'role', 'authenticated')::text, true);
  perform public.portal_pick_slot(iv, t1);
  reset role;
  select scheduled_at, slot_options, candidate_response into r from public.interviews where id = iv;
  if r.scheduled_at <> t1 or cardinality(r.slot_options) <> 0 or r.candidate_response <> 'confirmed' then
    raise exception 'FAILED: pick sets the time and confirms, got %', row_to_json(r);
  end if;
  select count(*) into n from public.application_events
  where application_id = app_a and type = 'interview.scheduled' and payload ->> 'picked_by' = 'candidate';
  if n <> 1 then raise exception 'FAILED: pick writes an audit event'; end if;
  checks := checks + 1;

  set local role authenticated;
  v := public.portal_application(app_a);
  if jsonb_array_length(v -> 'slot_offers') <> 0 or jsonb_array_length(v -> 'interviews') <> 1 then
    raise exception 'FAILED: a picked interview moves from offers to interviews, got %', v;
  end if;
  checks := checks + 1;

  begin
    perform public.portal_pick_slot(iv, t3);
    raise exception 'FAILED: picked twice';
  exception when sqlstate '55000' then
    get stacked diagnostics hint = pg_exception_hint;
    if hint <> 'already_scheduled' then raise exception 'FAILED: second pick hint %', hint; end if;
    checks := checks + 1;
  end;

  -- ---- None of these work ---------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  iv2 := public.offer_interview_slots(app_a, 'Panel', array[t3], 60, array[owner_a]);
  perform set_config('request.jwt.claims', json_build_object('sub', cand_user, 'role', 'authenticated')::text, true);
  perform public.portal_respond_interview(iv2, 'reschedule_requested', 'Mornings please');
  reset role;
  select count(*) into n from public.interviews where id = iv2 and candidate_response = 'reschedule_requested' and scheduled_at is null;
  if n <> 1 then raise exception 'FAILED: candidate can ask for other times on an offer'; end if;
  checks := checks + 1;

  -- Staff can't fake the candidate's pick.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  begin
    update public.interviews set candidate_response = 'confirmed' where id = iv2;
    raise exception 'FAILED: staff set the candidate response';
  exception when sqlstate '42501' then checks := checks + 1;
  end;
  reset role;

  raise exception 'ALL PASSED (% checks)', checks;
end;
$$;
