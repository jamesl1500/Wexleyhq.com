-- Database tests for deleting candidates, workspaces and accounts
-- (20261227000100_data_deletion). Same harness as the other files: one DO
-- block that always raises, so everything rolls back.
-- Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_a uuid := gen_random_uuid();
  admin_a uuid := gen_random_uuid();
  recruiter_a uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  person uuid := gen_random_uuid();
  stranger uuid := gen_random_uuid();
  org_a uuid; org_b uuid; job_a uuid; job_b uuid; stage_a uuid; stage_b uuid;
  cand_a uuid; cand_a2 uuid; cand_b uuid; app_a uuid; app_a2 uuid; app_b uuid; iv uuid; iv_gone uuid := gen_random_uuid();
  mail text;
  n bigint; v_bool boolean;
  checks int := 0;
begin
  mail := 'p-' || person || '@test.invalid';
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (owner_a, 'oa-' || owner_a || '@test.invalid', 'authenticated', 'authenticated', now()),
    (admin_a, 'aa-' || admin_a || '@test.invalid', 'authenticated', 'authenticated', now()),
    (recruiter_a, 'ra-' || recruiter_a || '@test.invalid', 'authenticated', 'authenticated', now()),
    (owner_b, 'ob-' || owner_b || '@test.invalid', 'authenticated', 'authenticated', now()),
    (person, mail, 'authenticated', 'authenticated', now()),
    (stranger, 's-' || stranger || '@test.invalid', 'authenticated', 'authenticated', now());
  insert into public.organizations (name, slug, plan) values ('Acme', 'dd-a-' || left(replace(owner_a::text, '-', ''), 12), 'growth') returning id into org_a;
  insert into public.organizations (name, slug, plan) values ('Beta', 'dd-b-' || left(replace(owner_b::text, '-', ''), 12), 'growth') returning id into org_b;
  -- A logo in its own folder is queued; a path pointing anywhere else is not.
  update public.organizations set branding = jsonb_build_object('logo_path', org_a || '/logo-x.png', 'cover_path', org_b || '/cover-x.png') where id = org_a;
  insert into public.org_members (org_id, user_id, role) values
    (org_a, owner_a, 'owner'), (org_a, admin_a, 'admin'), (org_a, recruiter_a, 'recruiter'), (org_b, owner_b, 'owner');
  insert into public.org_invitations (org_id, email, role, invited_by, accepted_at, accepted_by)
  values (org_a, 'ra-' || recruiter_a || '@test.invalid', 'recruiter', owner_a, now(), recruiter_a);

  insert into public.jobs (org_id, title, slug, status, created_by) values (org_a, 'Eng', 'eng', 'open', recruiter_a) returning id into job_a;
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_b, 'Ops', 'ops', 'open', owner_b) returning id into job_b;
  select id into stage_a from public.pipeline_stages where job_id = job_a and kind = 'applied';
  select id into stage_b from public.pipeline_stages where job_id = job_b and kind = 'applied';

  -- The same person applied to both companies; someone else applied to A.
  insert into public.candidates (org_id, email, full_name) values (org_a, mail, 'Pat') returning id into cand_a;
  insert into public.candidates (org_id, email, full_name) values (org_b, mail, 'Pat') returning id into cand_b;
  insert into public.candidates (org_id, email, full_name) values (org_a, 'other@test.invalid', 'Other') returning id into cand_a2;
  insert into public.resumes (org_id, candidate_id, storage_path, file_name, mime_type, size_bytes) values
    (org_a, cand_a, org_a || '/r1.pdf', 'r.pdf', 'application/pdf', 10),
    (org_b, cand_b, org_b || '/r2.pdf', 'r.pdf', 'application/pdf', 10),
    (org_a, cand_a2, org_a || '/r3.pdf', 'r.pdf', 'application/pdf', 10);
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand_a, stage_a) returning id into app_a;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand_a2, stage_a) returning id into app_a2;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_b, job_b, cand_b, stage_b) returning id into app_b;
  insert into public.application_demographics (application_id, org_id, job_id, gender) values (app_a, org_a, job_a, 'declined');
  insert into public.interviews (org_id, application_id, interviewer_ids, created_by) values (org_a, app_a2, array[recruiter_a], recruiter_a) returning id into iv;
  insert into public.scorecards (org_id, interview_id, author_id, recommendation) values (org_a, iv, recruiter_a, 'yes');
  insert into public.notes (org_id, application_id, author_id, body) values (org_a, app_a, recruiter_a, 'On Pat'), (org_a, app_a2, recruiter_a, 'On Other');
  insert into public.application_events (org_id, application_id, type, payload)
  values (org_a, app_a, 'interview.cancelled', jsonb_build_object('interview_id', iv_gone));
  insert into public.email_outbox (org_id, template, to_email, subject, html, text, idempotency_key) values
    (org_a, 't', mail, 's', 'h', 't', 'application.received:' || app_a),
    (org_a, 't', 'staff@test.invalid', 's', 'h', 't', 'application.new:' || app_a || ':x'),
    (org_a, 't', 'staff@test.invalid', 's', 'h', 't', 'interview.cancelled:' || iv_gone || ':x'),
    (org_a, 't', 'staff@test.invalid', 's', 'h', 't', 'application.new:' || app_a2 || ':x'),
    (org_b, 't', mail, 's', 'h', 't', 'application.received:' || app_b);

  -- ---- Candidates ask ------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', stranger, 'role', 'authenticated')::text, true);
  begin
    perform public.portal_request_deletion(app_a);
    raise exception 'FAILED: a stranger asked for someone else''s deletion';
  exception when no_data_found then checks := checks + 1;
  end;
  if public.portal_deletion_requested_at(app_a) is not null then raise exception 'FAILED: stranger reads a request'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  select public.portal_request_deletion(app_a) into v_bool;
  if not v_bool then raise exception 'FAILED: first request is new'; end if;
  select public.portal_request_deletion(app_a) into v_bool;
  if v_bool then raise exception 'FAILED: second request isn''t new'; end if;
  if public.portal_deletion_requested_at(app_a) is null or public.portal_deletion_requested_at(app_b) is not null then
    raise exception 'FAILED: a request covers one company only';
  end if;
  checks := checks + 1;

  -- ---- Deleting a candidate -------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', recruiter_a, 'role', 'authenticated')::text, true);
  begin
    perform public.delete_candidate(org_a, cand_a);
    raise exception 'FAILED: a recruiter deleted a candidate';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_b, 'role', 'authenticated')::text, true);
  begin
    perform public.delete_candidate(org_b, cand_a);
    raise exception 'FAILED: deleted another workspace''s candidate';
  exception when no_data_found then checks := checks + 1;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', admin_a, 'role', 'authenticated')::text, true);
  perform public.delete_candidate(org_a, cand_a);
  reset role;
  select (select count(*) from public.candidates where id = cand_a) + (select count(*) from public.applications where id = app_a)
       + (select count(*) from public.resumes where candidate_id = cand_a) + (select count(*) from public.application_demographics where application_id = app_a)
       + (select count(*) from public.notes where application_id = app_a) + (select count(*) from public.application_events where application_id = app_a)
  into n;
  if n <> 0 then raise exception 'FAILED: % rows about the candidate are left', n; end if;
  checks := checks + 1;
  select count(*) into n from public.email_outbox where org_id = org_a;
  if n <> 1 then raise exception 'FAILED: only the other candidate''s email should be left (found %)', n; end if;
  checks := checks + 1;
  if not exists (select 1 from private.file_deletions where bucket = 'resumes' and path = org_a || '/r1.pdf')
     or exists (select 1 from private.file_deletions where path in (org_a || '/r3.pdf', org_b || '/r2.pdf')) then
    raise exception 'FAILED: exactly their resume file is queued';
  end if;
  checks := checks + 1;
  if not exists (select 1 from public.applications where id = app_b) or not exists (select 1 from public.email_outbox where org_id = org_b)
     or not exists (select 1 from public.applications where id = app_a2) then
    raise exception 'FAILED: other people and companies are untouched';
  end if;
  checks := checks + 1;

  -- ---- Deleting an account --------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  begin
    perform public.delete_account();
    raise exception 'FAILED: an owner deleted their account';
  exception when object_not_in_prerequisite_state then checks := checks + 1;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', recruiter_a, 'role', 'authenticated')::text, true);
  perform public.delete_account();
  reset role;
  if exists (select 1 from auth.users where id = recruiter_a) or exists (select 1 from public.profiles where id = recruiter_a)
     or exists (select 1 from public.org_members where user_id = recruiter_a) or exists (select 1 from public.org_invitations where org_id = org_a) then
    raise exception 'FAILED: account data is left';
  end if;
  checks := checks + 1;
  if not exists (select 1 from public.notes where application_id = app_a2 and author_id is null)
     or not exists (select 1 from public.scorecards where interview_id = iv and author_id is null)
     or not exists (select 1 from public.jobs where id = job_a and created_by is null) then
    raise exception 'FAILED: the company keeps its notes, scorecards and jobs';
  end if;
  checks := checks + 1;

  -- A candidate's portal account goes; what they sent the company stays.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  perform public.delete_account();
  reset role;
  if exists (select 1 from auth.users where id = person) or not exists (select 1 from public.candidates where id = cand_b) then
    raise exception 'FAILED: portal account deletion';
  end if;
  checks := checks + 1;

  -- ---- Deleting a workspace -------------------------------------------------------------------
  begin
    perform public.delete_organization(org_a, admin_a);
    raise exception 'FAILED: an admin deleted the workspace';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  perform public.delete_organization(org_a, owner_a);
  if exists (select 1 from public.organizations where id = org_a) or exists (select 1 from public.jobs where org_id = org_a)
     or exists (select 1 from public.candidates where org_id = org_a) or exists (select 1 from public.email_outbox where org_id = org_a) then
    raise exception 'FAILED: workspace data is left';
  end if;
  checks := checks + 1;
  if not exists (select 1 from private.file_deletions where path = org_a || '/r3.pdf')
     or not exists (select 1 from private.file_deletions where bucket = 'org-branding' and path = org_a || '/logo-x.png')
     or exists (select 1 from private.file_deletions where path = org_b || '/cover-x.png') then
    raise exception 'FAILED: the workspace''s own files are queued, nobody else''s';
  end if;
  checks := checks + 1;
  if not exists (select 1 from public.organizations where id = org_b) or not exists (select 1 from auth.users where id = owner_a) then
    raise exception 'FAILED: other workspaces and the owner''s account stay';
  end if;
  checks := checks + 1;

  -- ---- Grants -----------------------------------------------------------------------------------
  if has_function_privilege('authenticated', 'public.delete_organization(uuid, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.pending_file_deletions(integer)', 'execute')
     or has_function_privilege('authenticated', 'public.finish_file_deletions(bigint[])', 'execute')
     or has_function_privilege('anon', 'public.delete_candidate(uuid, uuid)', 'execute')
     or has_function_privilege('anon', 'public.delete_account()', 'execute')
     or has_function_privilege('anon', 'public.portal_request_deletion(uuid)', 'execute')
     or has_table_privilege('authenticated', 'private.file_deletions', 'select') then
    raise exception 'FAILED: grants';
  end if;
  checks := checks + 1;

  raise exception 'ALL PASSED (% checks)', checks;
end $$;
