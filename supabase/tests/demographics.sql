-- Database tests for voluntary self-identification
-- (migration 20261220000100_application_demographics). Same harness as the other
-- files: one DO block that always raises, so everything rolls back.
-- Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_a uuid := gen_random_uuid();
  admin_a uuid := gen_random_uuid();
  rec_a uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  org_a uuid; org_b uuid; job_a uuid; job_a2 uuid; applied uuid; applied2 uuid;
  app1 uuid; app2 uuid; app3 uuid;
  v jsonb; n bigint;
  checks int := 0;
begin
  insert into auth.users (id, email, aud, role) values
    (owner_a, 'o-' || owner_a || '@test.invalid', 'authenticated', 'authenticated'),
    (admin_a, 'a-' || admin_a || '@test.invalid', 'authenticated', 'authenticated'),
    (rec_a, 'r-' || rec_a || '@test.invalid', 'authenticated', 'authenticated'),
    (owner_b, 'ob-' || owner_b || '@test.invalid', 'authenticated', 'authenticated');
  insert into public.organizations (name, slug, plan) values ('A', 'eeo-a-' || left(replace(owner_a::text, '-', ''), 12), 'growth') returning id into org_a;
  insert into public.organizations (name, slug, plan) values ('B', 'eeo-b-' || left(replace(owner_b::text, '-', ''), 12), 'growth') returning id into org_b;
  insert into public.org_members (org_id, user_id, role) values
    (org_a, owner_a, 'owner'), (org_a, admin_a, 'admin'), (org_a, rec_a, 'recruiter'), (org_b, owner_b, 'owner');
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_a, 'Eng', 'eng', 'open', owner_a) returning id into job_a;
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_a, 'Ops', 'ops', 'open', owner_a) returning id into job_a2;
  select id into applied from public.pipeline_stages where job_id = job_a and kind = 'applied';
  select id into applied2 from public.pipeline_stages where job_id = job_a2 and kind = 'applied';

  with c as (
    insert into public.candidates (org_id, email, full_name) values
      (org_a, 'c1@test.invalid', 'One'), (org_a, 'c2@test.invalid', 'Two'), (org_a, 'c3@test.invalid', 'Three')
    returning id, email
  )
  select
    (select id from c where email = 'c1@test.invalid'),
    (select id from c where email = 'c2@test.invalid'),
    (select id from c where email = 'c3@test.invalid')
  into app1, app2, app3; -- candidate ids for now

  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, app1, applied) returning id into app1;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, app2, applied) returning id into app2;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a2, app3, applied2) returning id into app3;

  -- ---- Writing (service role path) ---------------------------------------------
  perform public.record_application_demographics(app1, '{"gender":"female","race_ethnicity":"declined","disability_status":"no"}');
  perform public.record_application_demographics(app2, '{"gender":"declined"}');
  perform public.record_application_demographics(app3, '{"gender":"male"}');
  perform public.record_application_demographics(app1, '{"gender":"male"}'); -- once per application
  select count(*) into n from public.application_demographics where application_id = app1 and gender = 'female' and org_id = org_a and job_id = job_a;
  if n <> 1 then raise exception 'FAILED: stored once with org and job from the application'; end if;
  checks := checks + 1;

  begin
    update public.application_demographics set gender = 'robot' where application_id = app3;
    raise exception 'FAILED: unknown value stored';
  exception when check_violation then checks := checks + 1;
  end;

  begin
    perform public.record_application_demographics(gen_random_uuid(), '{}');
    raise exception 'FAILED: unknown application accepted';
  exception when sqlstate 'P0002' then checks := checks + 1;
  end;

  set local role authenticated;

  -- ---- No staff role reads rows ---------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  begin
    select count(*) into n from public.application_demographics;
    raise exception 'FAILED: owner read rows';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  -- ---- Totals: owners and admins only, scoped to org and job ---------------------
  v := public.demographics_summary(org_a, job_a);
  if (v ->> 'responses')::int <> 2 or (v -> 'gender' ->> 'female')::int <> 1 or (v -> 'gender' ->> 'declined')::int <> 1
     or (v -> 'gender' ? 'male') or (v -> 'disability_status' ->> 'no')::int <> 1 then
    raise exception 'FAILED: job totals %', v;
  end if;
  v := public.demographics_summary(org_a);
  if (v ->> 'responses')::int <> 3 or (v -> 'gender' ->> 'male')::int <> 1 then raise exception 'FAILED: workspace totals %', v; end if;
  checks := checks + 1;

  perform set_config('request.jwt.claims', json_build_object('sub', admin_a, 'role', 'authenticated')::text, true);
  if public.demographics_summary(org_a, job_a) is null then raise exception 'FAILED: admin sees totals'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', rec_a, 'role', 'authenticated')::text, true);
  if public.demographics_summary(org_a, job_a) is not null then raise exception 'FAILED: recruiter sees totals'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_b, 'role', 'authenticated')::text, true);
  if public.demographics_summary(org_a) is not null then raise exception 'FAILED: another workspace sees totals'; end if;
  checks := checks + 1;

  begin
    perform public.record_application_demographics(app2, '{"gender":"male"}');
    raise exception 'FAILED: signed-in user wrote demographics';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  reset role;

  -- ---- Deleted with the application -------------------------------------------------
  delete from public.applications where id = app1;
  select count(*) into n from public.application_demographics where application_id = app1;
  if n <> 0 then raise exception 'FAILED: answers outlived the application'; end if;
  checks := checks + 1;

  -- ---- Grants -------------------------------------------------------------------------
  if has_table_privilege('authenticated', 'public.application_demographics', 'select')
     or has_table_privilege('anon', 'public.application_demographics', 'select')
     or has_function_privilege('anon', 'public.demographics_summary(uuid, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.record_application_demographics(uuid, jsonb)', 'execute')
     or not has_function_privilege('service_role', 'public.record_application_demographics(uuid, jsonb)', 'execute') then
    raise exception 'FAILED: grants';
  end if;
  checks := checks + 1;

  raise exception 'ALL PASSED (% checks)', checks;
end $$;
