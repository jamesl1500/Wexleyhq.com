-- Database tests for abuse protection (20261221000100_abuse_protection) and plan
-- features (20261221000200_plan_features). Same harness as the other files: one
-- DO block that always raises, so everything rolls back.
-- Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_f uuid := gen_random_uuid();
  member_f uuid := gen_random_uuid();
  invitee_f uuid := gen_random_uuid();
  owner_p uuid := gen_random_uuid();
  iv_p uuid := gen_random_uuid();
  org_f uuid; org_p uuid;
  job_f uuid; job_p uuid; stage_f uuid; stage_p uuid;
  cand_f uuid; cand_p uuid; app_f uuid; app_p uuid; int_f uuid; int_p uuid;
  r_old uuid; r_new uuid; r_used uuid;
  paths text[];
  v int; n bigint;
  checks int := 0;
begin
  insert into auth.users (id, email, aud, role) values
    (owner_f, 'of-' || owner_f || '@test.invalid', 'authenticated', 'authenticated'),
    (member_f, 'mf-' || member_f || '@test.invalid', 'authenticated', 'authenticated'),
    (invitee_f, 'if-' || invitee_f || '@test.invalid', 'authenticated', 'authenticated'),
    (owner_p, 'op-' || owner_p || '@test.invalid', 'authenticated', 'authenticated'),
    (iv_p, 'ip-' || iv_p || '@test.invalid', 'authenticated', 'authenticated');
  insert into public.organizations (name, slug, plan) values ('Free', 'p1-f-' || left(replace(owner_f::text, '-', ''), 12), 'free') returning id into org_f;
  insert into public.organizations (name, slug, plan) values ('Paid', 'p1-p-' || left(replace(owner_p::text, '-', ''), 12), 'essentials') returning id into org_p;
  insert into public.org_members (org_id, user_id, role) values
    (org_f, owner_f, 'owner'), (org_f, member_f, 'recruiter'), (org_p, owner_p, 'owner');

  -- ---- Rate limits ------------------------------------------------------------------
  if public.rate_limit_hit('t-bucket', 'k1', 2, 600) <> 0 or public.rate_limit_hit('t-bucket', 'k1', 2, 600) <> 0 then
    raise exception 'FAILED: hits within the limit are allowed';
  end if;
  v := public.rate_limit_hit('t-bucket', 'k1', 2, 600);
  if v not between 1 and 600 then raise exception 'FAILED: over the limit returns seconds to wait, got %', v; end if;
  if public.rate_limit_hit('t-bucket', 'k2', 2, 600) <> 0 then raise exception 'FAILED: keys are counted separately'; end if;
  checks := checks + 1;

  begin
    perform public.rate_limit_hit('t-bucket', 'k1', 0, 600);
    raise exception 'FAILED: zero limit accepted';
  exception when sqlstate '22023' then checks := checks + 1;
  end;

  insert into private.rate_limit_hits (bucket, key, window_start, hits) values ('t-bucket', 'old', now() - interval '2 days', 3);
  perform public.purge_rate_limits();
  select count(*) into n from private.rate_limit_hits where bucket = 't-bucket' and key = 'old';
  if n <> 0 then raise exception 'FAILED: finished windows are purged'; end if;
  select count(*) into n from private.rate_limit_hits where bucket = 't-bucket' and key = 'k1';
  if n <> 1 then raise exception 'FAILED: the current window is kept'; end if;
  checks := checks + 1;

  -- ---- Abandoned resumes ---------------------------------------------------------------
  insert into public.candidates (org_id, email, full_name) values (org_f, 'used@test.invalid', 'Used') returning id into cand_f;
  insert into public.resumes (org_id, storage_path, file_name, mime_type, size_bytes, created_at)
    values (org_f, org_f || '/old.pdf', 'old.pdf', 'application/pdf', 10, now() - interval '2 days') returning id into r_old;
  insert into public.resumes (org_id, storage_path, file_name, mime_type, size_bytes)
    values (org_f, org_f || '/new.pdf', 'new.pdf', 'application/pdf', 10) returning id into r_new;
  insert into public.resumes (org_id, candidate_id, storage_path, file_name, mime_type, size_bytes, created_at)
    values (org_f, cand_f, org_f || '/used.pdf', 'used.pdf', 'application/pdf', 10, now() - interval '2 days') returning id into r_used;
  select array_agg(p) into paths from public.claim_abandoned_resumes(interval '24 hours', 100) p;
  if not (org_f || '/old.pdf') = any(paths) then raise exception 'FAILED: old unsubmitted resume claimed, got %', paths; end if;
  if (org_f || '/new.pdf') = any(paths) or (org_f || '/used.pdf') = any(paths) then raise exception 'FAILED: recent or submitted resume claimed'; end if;
  select count(*) into n from public.resumes where id in (r_new, r_used);
  if n <> 2 or exists (select 1 from public.resumes where id = r_old) then raise exception 'FAILED: only the abandoned row is deleted'; end if;
  checks := checks + 1;

  -- ---- Plan features: interviewer role -------------------------------------------------
  begin
    insert into public.org_invitations (org_id, email, role, invited_by) values (org_f, 'iv@test.invalid', 'interviewer', owner_f);
    raise exception 'FAILED: Starter invited an interviewer';
  exception when sqlstate '53400' then checks := checks + 1;
  end;

  begin
    update public.org_members set role = 'interviewer' where org_id = org_f and user_id = member_f;
    raise exception 'FAILED: Starter made someone an interviewer';
  exception when sqlstate '53400' then checks := checks + 1;
  end;

  -- Other roles are fine on Starter, and an existing interviewer survives a downgrade.
  insert into public.org_invitations (org_id, email, role, invited_by) values (org_f, 'rec@test.invalid', 'recruiter', owner_f);
  delete from public.org_invitations where org_id = org_f and email = 'rec@test.invalid'; -- frees the seat (Starter has 3)
  insert into public.org_invitations (org_id, email, role, invited_by) values (org_p, 'iv@test.invalid', 'interviewer', owner_p);
  insert into public.org_members (org_id, user_id, role) values (org_p, iv_p, 'interviewer');
  update public.organizations set plan = 'free' where id = org_p;
  update public.org_members set role = 'interviewer' where org_id = org_p and user_id = iv_p;
  update public.organizations set plan = 'essentials' where id = org_p;
  checks := checks + 1;

  -- An interviewer invitation sent while the plan included the role can still be accepted.
  update public.organizations set plan = 'essentials' where id = org_f;
  insert into public.org_invitations (org_id, email, role, invited_by) values (org_f, 'if-' || invitee_f || '@test.invalid', 'interviewer', owner_f);
  update public.organizations set plan = 'free' where id = org_f;
  insert into public.org_members (org_id, user_id, role) values (org_f, invitee_f, 'interviewer');
  checks := checks + 1;

  -- ---- Plan features: scorecards ---------------------------------------------------------
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_f, 'Eng', 'eng', 'draft', owner_f) returning id into job_f;
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_p, 'Eng', 'eng', 'draft', owner_p) returning id into job_p;
  select id into stage_f from public.pipeline_stages where job_id = job_f and kind = 'applied';
  select id into stage_p from public.pipeline_stages where job_id = job_p and kind = 'applied';
  insert into public.candidates (org_id, email, full_name) values (org_p, 'c@test.invalid', 'C') returning id into cand_p;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_f, job_f, cand_f, stage_f) returning id into app_f;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_p, job_p, cand_p, stage_p) returning id into app_p;
  insert into public.interviews (org_id, application_id, interviewer_ids, created_by) values (org_f, app_f, array[owner_f], owner_f) returning id into int_f;
  insert into public.interviews (org_id, application_id, interviewer_ids, created_by) values (org_p, app_p, array[owner_p], owner_p) returning id into int_p;

  begin
    insert into public.scorecards (org_id, interview_id, author_id, recommendation) values (org_f, int_f, owner_f, 'yes');
    raise exception 'FAILED: Starter wrote a scorecard';
  exception when sqlstate '53400' then checks := checks + 1;
  end;
  insert into public.scorecards (org_id, interview_id, author_id, recommendation) values (org_p, int_p, owner_p, 'yes');
  checks := checks + 1;

  -- ---- The errors carry the hint the app keys on ------------------------------------------
  begin
    insert into public.scorecards (org_id, interview_id, author_id) values (org_f, int_f, owner_f);
  exception when sqlstate '53400' then
    declare h text;
    begin
      get stacked diagnostics h = pg_exception_hint;
      if h <> 'plan_feature' then raise exception 'FAILED: hint is %', h; end if;
    end;
  end;
  checks := checks + 1;

  -- ---- Grants ------------------------------------------------------------------------------
  if has_function_privilege('anon', 'public.rate_limit_hit(text, text, integer, integer)', 'execute')
     or has_function_privilege('authenticated', 'public.rate_limit_hit(text, text, integer, integer)', 'execute')
     or has_function_privilege('authenticated', 'public.claim_abandoned_resumes(interval, integer)', 'execute')
     or has_function_privilege('authenticated', 'public.purge_rate_limits()', 'execute')
     or has_table_privilege('authenticated', 'private.rate_limit_hits', 'select')
     or not has_function_privilege('service_role', 'public.rate_limit_hit(text, text, integer, integer)', 'execute')
     or not has_function_privilege('service_role', 'public.claim_abandoned_resumes(interval, integer)', 'execute') then
    raise exception 'FAILED: grants';
  end if;
  checks := checks + 1;

  raise exception 'ALL PASSED (% checks)', checks;
end $$;
