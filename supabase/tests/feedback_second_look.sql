-- Database tests for rejection feedback and the second look
-- (20261229000100_feedback_second_look). Same harness as the other files: one DO
-- block that always raises, so everything rolls back.
-- Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_a uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  viewer uuid := gen_random_uuid();
  cand_user uuid := gen_random_uuid();
  cand_email text := 'sl-' || cand_user || '@test.invalid';
  org_a uuid; org_b uuid; job_old uuid; job_new uuid; job_draft uuid;
  applied_old uuid; rejected_old uuid; interview_old uuid;
  cand uuid; app uuid; iv uuid; other_app uuid;
  r record; n bigint; blocked boolean; res jsonb; t timestamptz;
  checks int := 0;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (owner_a, 'o-' || owner_a || '@test.invalid', 'authenticated', 'authenticated', now()),
    (owner_b, 'ob-' || owner_b || '@test.invalid', 'authenticated', 'authenticated', now()),
    (viewer, 'v-' || viewer || '@test.invalid', 'authenticated', 'authenticated', now()),
    (cand_user, cand_email, 'authenticated', 'authenticated', now());
  insert into public.organizations (name, slug, plan) values ('Acme', 'sl-a-' || left(replace(owner_a::text, '-', ''), 12), 'growth') returning id into org_a;
  insert into public.organizations (name, slug, plan) values ('Beta', 'sl-b-' || left(replace(owner_b::text, '-', ''), 12), 'growth') returning id into org_b;
  insert into public.org_members (org_id, user_id, role) values (org_a, owner_a, 'owner'), (org_b, owner_b, 'owner'), (org_a, viewer, 'interviewer');
  insert into public.jobs (org_id, title, slug, status, department) values (org_a, 'Old role', 'old', 'open', 'Engineering') returning id into job_old;
  insert into public.jobs (org_id, title, slug, status, department) values (org_a, 'New role', 'new', 'open', ' engineering ') returning id into job_new;
  insert into public.jobs (org_id, title, slug, status) values (org_a, 'Draft role', 'draft', 'draft') returning id into job_draft;
  select id into applied_old from public.pipeline_stages where job_id = job_old and kind = 'applied';
  select id into rejected_old from public.pipeline_stages where job_id = job_old and kind = 'rejected';
  select id into interview_old from public.pipeline_stages where job_id = job_old and kind = 'interview' order by position limit 1;
  insert into public.candidates (org_id, email, full_name) values (org_a, cand_email, 'Ada') returning id into cand;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_old, cand, interview_old) returning id into app;

  -- ---- Feedback ---------------------------------------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);

  res := public.move_application(app, rejected_old, 'internal', 'skills', null, false, 'Not kept', true);
  select * into r from public.applications where id = app;
  if r.rejection_feedback is not null or r.rejection_feedback_ai then raise exception 'FAILED: feedback kept without an email'; end if;
  checks := checks + 1;

  -- The older, shorter call still works (the version deployed before this one uses it).
  res := public.move_application(p_application => app, p_stage => interview_old, p_reason => null, p_category => null, p_visible_at => null, p_email => false);
  if res ->> 'to_kind' <> 'interview' then raise exception 'FAILED: the previous call shape broke'; end if;
  checks := checks + 1;

  res := public.move_application(app, rejected_old, 'internal', 'skills', now() + interval '1 day', true, '  Good work.  ', true);
  select * into r from public.applications where id = app;
  if r.rejection_feedback <> 'Good work.' or not r.rejection_feedback_ai then raise exception 'FAILED: feedback not stored'; end if;
  select payload ->> 'feedback' into r from public.application_events where application_id = app and payload ? 'feedback';
  if not found then raise exception 'FAILED: the log should say feedback was sent'; end if;
  checks := checks + 1;

  -- The candidate can't read it before the rejection is due.
  perform set_config('request.jwt.claims', json_build_object('sub', cand_user, 'role', 'authenticated')::text, true);
  select count(*) into n from public.portal_rejection_feedback(app);
  if n <> 0 then raise exception 'FAILED: feedback leaked before the rejection'; end if;
  select * into r from public.portal_future_roles(app);
  if r.offered then raise exception 'FAILED: the offer gave away a rejection that is not due'; end if;
  checks := checks + 1;
  reset role;

  update public.applications set rejection_visible_at = now() - interval '1 minute' where id = app;
  set local role authenticated;
  select * into r from public.portal_rejection_feedback(app);
  if r.feedback <> 'Good work.' or not r.ai_drafted then raise exception 'FAILED: the candidate should read their feedback'; end if;
  checks := checks + 1;

  perform set_config('request.jwt.claims', json_build_object('sub', owner_b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.portal_rejection_feedback(app);
  if n <> 0 then raise exception 'FAILED: someone else read the feedback'; end if;
  checks := checks + 1;

  -- Moving them back clears it.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  perform public.move_application(app, interview_old);
  select * into r from public.applications where id = app;
  if r.rejection_feedback is not null or r.rejection_feedback_ai then raise exception 'FAILED: undo kept the feedback'; end if;
  checks := checks + 1;
  perform public.move_application(app, rejected_old, null, 'other_candidate', null, true);

  -- ---- Consent ----------------------------------------------------------------------------
  -- Never interviewed: not offered.
  perform set_config('request.jwt.claims', json_build_object('sub', cand_user, 'role', 'authenticated')::text, true);
  select * into r from public.portal_future_roles(app);
  if r.offered then raise exception 'FAILED: offered to someone never interviewed'; end if;
  blocked := false;
  begin perform public.portal_set_future_roles(app, true);
  exception when object_not_in_prerequisite_state then blocked := true; end;
  if not blocked then raise exception 'FAILED: opted in without an offer'; end if;
  checks := checks + 1;
  reset role;

  insert into public.interviews (org_id, application_id, title, scheduled_at, duration_minutes, interviewer_ids)
    values (org_a, app, 'Technical', now() - interval '3 days', 60, array[owner_a, viewer]) returning id into iv;

  -- Offered whatever the scorecards say: there are none yet.
  set local role authenticated;
  select * into r from public.portal_future_roles(app);
  if not r.offered or r.open_until is not null then raise exception 'FAILED: should be offered, not yet on: %', r; end if;
  t := public.portal_set_future_roles(app, true);
  if t < now() + interval '364 days' then raise exception 'FAILED: consent should last a year'; end if;
  select * into r from public.portal_future_roles(app);
  if r.open_until is distinct from t then raise exception 'FAILED: consent not shown back'; end if;
  checks := checks + 1;

  -- Someone else can't set it for them.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_b, 'role', 'authenticated')::text, true);
  blocked := false;
  begin perform public.portal_set_future_roles(app, false);
  exception when no_data_found then blocked := true; end;
  if not blocked then raise exception 'FAILED: another account changed the consent'; end if;
  checks := checks + 1;

  -- Staff read it, and can't write it.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.future_role_consents;
  if n <> 1 then raise exception 'FAILED: staff should read 1 consent, got %', n; end if;
  blocked := false;
  begin update public.future_role_consents set expires_at = now() + interval '9 years';
  exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'FAILED: staff could extend a consent'; end if;
  blocked := false;
  begin insert into public.second_look_invites (job_id, candidate_id, org_id) values (job_new, cand, org_a);
  exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'FAILED: staff could write invites directly'; end if;
  checks := checks + 1;

  -- ---- Who shows up -------------------------------------------------------------------------
  select count(*) into n from public.second_look(job_new);
  if n <> 0 then raise exception 'FAILED: listed without a scorecard'; end if;
  checks := checks + 1;
  reset role;

  insert into public.scorecards (org_id, interview_id, author_id, recommendation, ratings, submitted_at)
    values (org_a, iv, owner_a, 'no', '{"skills":2}', now());
  if exists (select 1 from public.scorecards where interview_id = iv and submitted_at is null) then raise exception 'FAILED: setup'; end if;
  set local role authenticated;
  select count(*) into n from public.second_look(job_new);
  if n <> 0 then raise exception 'FAILED: listed on a no'; end if;
  reset role;
  insert into public.scorecards (org_id, interview_id, author_id, recommendation, ratings, submitted_at)
    values (org_a, iv, viewer, 'yes', '{"skills":3}', now());
  set local role authenticated;
  select * into r from public.second_look(job_new);
  if r.candidate_id is distinct from cand or r.job_title <> 'Old role' or not r.same_department or r.rejection_category <> 'other_candidate' then
    raise exception 'FAILED: should be listed, got %', r;
  end if;
  if jsonb_array_length(r.scorecards) <> 2 then raise exception 'FAILED: the unfavourable scorecard must be shown too'; end if;
  checks := checks + 1;

  -- Not on the job they applied to, or one that isn't open.
  select count(*) into n from public.second_look(job_old);
  if n <> 0 then raise exception 'FAILED: listed on the job they applied to'; end if;
  select count(*) into n from public.second_look(job_draft);
  if n <> 0 then raise exception 'FAILED: listed on a draft'; end if;
  checks := checks + 1;

  -- Interviewers and other workspaces see nothing.
  perform set_config('request.jwt.claims', json_build_object('sub', viewer, 'role', 'authenticated')::text, true);
  select count(*) into n from public.second_look(job_new);
  if n <> 0 then raise exception 'FAILED: an interviewer saw the list'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.second_look(job_new);
  if n <> 0 then raise exception 'FAILED: another workspace saw the list'; end if;
  blocked := false;
  begin perform public.invite_second_look(job_new, cand);
  exception when no_data_found then blocked := true; end;
  if not blocked then raise exception 'FAILED: another workspace invited them'; end if;
  checks := checks + 1;

  -- ---- Inviting -------------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  if not public.invite_second_look(job_new, cand) then raise exception 'FAILED: first invite'; end if;
  if public.invite_second_look(job_new, cand) then raise exception 'FAILED: invited twice'; end if;
  select * into r from public.second_look(job_new);
  if r.invited_at is null then raise exception 'FAILED: the invite should show'; end if;
  checks := checks + 1;
  reset role;

  -- Expired, deletion requested, busy elsewhere, or applied: gone.
  update public.future_role_consents set expires_at = now() - interval '1 second' where candidate_id = cand;
  set local role authenticated;
  select count(*) into n from public.second_look(job_new);
  if n <> 0 then raise exception 'FAILED: listed on an expired consent'; end if;
  reset role;
  update public.future_role_consents set expires_at = now() + interval '1 day' where candidate_id = cand;
  update public.candidates set deletion_requested_at = now() where id = cand;
  set local role authenticated;
  select count(*) into n from public.second_look(job_new);
  if n <> 0 then raise exception 'FAILED: listed after asking to be deleted'; end if;
  reset role;
  update public.candidates set deletion_requested_at = null where id = cand;
  insert into public.applications (org_id, job_id, candidate_id, stage_id)
    select org_a, job_draft, cand, s.id from public.pipeline_stages s where s.job_id = job_draft and s.kind = 'applied' returning id into other_app;
  set local role authenticated;
  select count(*) into n from public.second_look(job_new);
  if n <> 0 then raise exception 'FAILED: listed while in progress elsewhere'; end if;
  reset role;
  delete from public.applications where id = other_app;
  checks := checks + 1;

  -- Turning it off removes them at once.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', cand_user, 'role', 'authenticated')::text, true);
  if public.portal_set_future_roles(app, false) is not null then raise exception 'FAILED: opting out returned a date'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.second_look(job_new);
  if n <> 0 then raise exception 'FAILED: listed after opting out'; end if;
  checks := checks + 1;
  reset role;

  set local role anon;
  blocked := false;
  begin perform public.second_look(job_new);
  exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'FAILED: anon could call second_look'; end if;
  checks := checks + 1;
  reset role;

  raise exception 'ALL PASSED (% checks)', checks;
end;
$$;
