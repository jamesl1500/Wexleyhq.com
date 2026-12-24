-- Database tests for saved views and bulk moves (20261225000100_saved_views_bulk_move).
-- Same harness as the other files: one DO block that always raises, so
-- everything rolls back.
-- Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_a uuid := gen_random_uuid();
  recruiter_a uuid := gen_random_uuid();
  iv_a uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  org_a uuid; org_b uuid; job_a uuid; job_a2 uuid; job_b uuid;
  applied_a uuid; screen_a uuid; rejected_a uuid; applied_a2 uuid; applied_b uuid;
  int1 uuid;
  cand uuid; app1 uuid; app2 uuid; app3 uuid; app_b uuid;
  v_mine uuid; v_shared uuid; v_private uuid;
  ids uuid[]; n bigint; i int;
  checks int := 0;
begin
  insert into auth.users (id, email, aud, role) values
    (owner_a, 'o-' || owner_a || '@test.invalid', 'authenticated', 'authenticated'),
    (recruiter_a, 'r-' || recruiter_a || '@test.invalid', 'authenticated', 'authenticated'),
    (iv_a, 'i-' || iv_a || '@test.invalid', 'authenticated', 'authenticated'),
    (owner_b, 'ob-' || owner_b || '@test.invalid', 'authenticated', 'authenticated');
  insert into public.organizations (name, slug, plan) values ('Acme', 'sv-a-' || left(replace(owner_a::text, '-', ''), 12), 'growth') returning id into org_a;
  insert into public.organizations (name, slug, plan) values ('Beta', 'sv-b-' || left(replace(owner_b::text, '-', ''), 12), 'growth') returning id into org_b;
  insert into public.org_members (org_id, user_id, role) values
    (org_a, owner_a, 'owner'), (org_a, recruiter_a, 'recruiter'), (org_a, iv_a, 'interviewer'), (org_b, owner_b, 'owner');

  insert into public.jobs (org_id, title, slug, status, created_by) values (org_a, 'Eng', 'eng', 'open', owner_a) returning id into job_a;
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_a, 'Design', 'design', 'open', owner_a) returning id into job_a2;
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_b, 'Ops', 'ops', 'open', owner_b) returning id into job_b;
  select id into applied_a from public.pipeline_stages where job_id = job_a and kind = 'applied';
  select id into screen_a from public.pipeline_stages where job_id = job_a and kind = 'screen' order by position limit 1;
  select id into rejected_a from public.pipeline_stages where job_id = job_a and kind = 'rejected';
  select id into applied_a2 from public.pipeline_stages where job_id = job_a2 and kind = 'applied';
  select id into applied_b from public.pipeline_stages where job_id = job_b and kind = 'applied';
  select id into int1 from public.pipeline_stages where job_id = job_a and kind = 'interview' order by position limit 1;

  insert into public.candidates (org_id, email, full_name) values (org_a, 'c@test.invalid', 'C') returning id into cand;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand, applied_a) returning id into app1;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a2, cand, applied_a2) returning id into app2;
  -- Someone else: a candidate can only apply to a job once.
  insert into public.candidates (org_id, email, full_name) values (org_a, 'c3@test.invalid', 'C3') returning id into cand;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand, int1) returning id into app3;
  insert into public.candidates (org_id, email, full_name) values (org_b, 'b@test.invalid', 'B') returning id into cand;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_b, job_b, cand, applied_b) returning id into app_b;

  -- ---- Saved views --------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', recruiter_a, 'role', 'authenticated')::text, true);
  insert into public.saved_views (org_id, user_id, name, filters) values (org_a, recruiter_a, 'Mine', '{"stage":"screen"}') returning id into v_mine;
  insert into public.saved_views (org_id, user_id, name, filters, shared) values (org_a, recruiter_a, 'Team', '{"stage":"offer"}', true) returning id into v_shared;
  begin
    insert into public.saved_views (org_id, user_id, name) values (org_a, owner_a, 'Forged');
    raise exception 'FAILED: saved a view as someone else';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  begin
    insert into public.saved_views (org_id, user_id, name) values (org_b, recruiter_a, 'Elsewhere');
    raise exception 'FAILED: saved a view in another workspace';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  insert into public.saved_views (org_id, user_id, name) values (org_a, owner_a, 'Owner only') returning id into v_private;
  select count(*) into n from public.saved_views where org_id = org_a;
  if n <> 2 then raise exception 'FAILED: owner sees own and shared views only (saw %)', n; end if;
  checks := checks + 1;

  -- Admins can delete shared views, not private ones.
  delete from public.saved_views where id = v_mine;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: admin deleted a private view'; end if;
  delete from public.saved_views where id = v_shared;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAILED: admin can delete a shared view'; end if;
  checks := checks + 1;

  perform set_config('request.jwt.claims', json_build_object('sub', iv_a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.saved_views;
  if n <> 0 then raise exception 'FAILED: interviewers see views'; end if;
  begin
    insert into public.saved_views (org_id, user_id, name) values (org_a, iv_a, 'Nope');
    raise exception 'FAILED: interviewer saved a view';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', recruiter_a, 'role', 'authenticated')::text, true);
  for i in 1..29 loop
    insert into public.saved_views (org_id, user_id, name) values (org_a, recruiter_a, 'v' || i);
  end loop;
  begin
    insert into public.saved_views (org_id, user_id, name) values (org_a, recruiter_a, 'one too many');
    raise exception 'FAILED: more than 30 views';
  exception when sqlstate '54000' then checks := checks + 1;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  begin
    insert into public.saved_views (org_id, user_id, name, filters) values (org_a, owner_a, 'bad', '[1]');
    raise exception 'FAILED: non-object filters accepted';
  exception when check_violation then checks := checks + 1;
  end;

  -- ---- Bulk move (as the owner) ---------------------------------------------------------------
  -- By kind: app1 and app2 go to their own job's first interview stage; app3 is
  -- is already in the interview stage and stays; app_b is another workspace's.
  select array_agg(x) into ids from public.bulk_move_applications(array[app1, app2, app3, app_b], null, 'interview') x;
  if cardinality(ids) <> 2 or not (ids @> array[app1, app2]) then raise exception 'FAILED: bulk move by kind, got %', ids; end if;
  select count(*) into n from public.applications a join public.pipeline_stages s on s.id = a.stage_id
  where a.id in (app1, app2) and s.kind = 'interview' and s.job_id = a.job_id;
  if n <> 2 then raise exception 'FAILED: moved to each job''s interview stage'; end if;
  select count(*) into n from public.application_events where application_id in (app1, app2) and type = 'stage_changed';
  if n <> 2 then raise exception 'FAILED: each move is audited'; end if;
  checks := checks + 1;

  -- By exact stage: only applications on that stage's job move.
  select array_agg(x) into ids from public.bulk_move_applications(array[app1, app2], screen_a) x;
  if cardinality(ids) <> 1 or ids[1] <> app1 then raise exception 'FAILED: exact stage moves its own job only, got %', ids; end if;
  checks := checks + 1;

  begin
    perform public.bulk_move_applications(array[app1], rejected_a);
    raise exception 'FAILED: bulk move into Rejected';
  exception when sqlstate '22023' then checks := checks + 1;
  end;
  begin
    perform public.bulk_move_applications(array[app1], screen_a, 'offer');
    raise exception 'FAILED: both a stage and a kind accepted';
  exception when sqlstate '22023' then checks := checks + 1;
  end;

  -- Interviewers can't move anyone.
  perform set_config('request.jwt.claims', json_build_object('sub', iv_a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.bulk_move_applications(array[app1], null, 'offer');
  if n <> 0 then raise exception 'FAILED: interviewer moved a candidate'; end if;
  checks := checks + 1;
  reset role;

  raise exception 'ALL PASSED (% checks)', checks;
end;
$$;
