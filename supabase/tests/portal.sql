-- Database tests for the candidate portal (migrations 20261217000100_candidate_portal,
-- 20261217000200_fix_candidate_guard and 20261218000100_portal_edit_application).
-- Same harness as the other files: one DO block that always raises, so
-- everything rolls back.
-- Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_a uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  cand_user uuid := gen_random_uuid();     -- verified, email matches candidates in A and B
  unverified uuid := gen_random_uuid();    -- email matches a candidate, never confirmed
  stranger uuid := gen_random_uuid();      -- verified, no applications
  cand_email text := 'cand-' || cand_user || '@test.invalid';
  unv_email text := 'unv-' || unverified || '@test.invalid';
  org_a uuid; org_b uuid; job_a uuid; job_b uuid;
  applied_a uuid; screen_a uuid; rejected_a uuid; applied_b uuid;
  cand_a uuid; cand_b uuid; cand_other uuid; cand_unv uuid;
  app_a uuid; app_b uuid; app_other uuid; app_unv uuid;
  iv_future uuid; iv_past uuid; iv_other uuid;
  v jsonb; n bigint;
  checks int := 0;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (owner_a, 'o-' || owner_a || '@test.invalid', 'authenticated', 'authenticated', now()),
    (owner_b, 'ob-' || owner_b || '@test.invalid', 'authenticated', 'authenticated', now()),
    (cand_user, upper(cand_email), 'authenticated', 'authenticated', now()),
    (unverified, unv_email, 'authenticated', 'authenticated', null),
    (stranger, 's-' || stranger || '@test.invalid', 'authenticated', 'authenticated', now());

  insert into public.organizations (name, slug, plan) values ('Acme', 'por-a-' || left(replace(owner_a::text, '-', ''), 12), 'growth') returning id into org_a;
  insert into public.organizations (name, slug, plan) values ('Beta', 'por-b-' || left(replace(owner_b::text, '-', ''), 12), 'growth') returning id into org_b;
  insert into public.org_members (org_id, user_id, role) values (org_a, owner_a, 'owner'), (org_b, owner_b, 'owner');
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_a, 'Eng', 'eng', 'open', owner_a) returning id into job_a;
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_b, 'Design', 'design', 'open', owner_b) returning id into job_b;
  select id into applied_a from public.pipeline_stages where job_id = job_a and kind = 'applied';
  select id into screen_a from public.pipeline_stages where job_id = job_a and kind = 'screen' limit 1;
  select id into rejected_a from public.pipeline_stages where job_id = job_a and kind = 'rejected';
  select id into applied_b from public.pipeline_stages where job_id = job_b and kind = 'applied';

  insert into public.candidates (org_id, email, full_name) values (org_a, cand_email, 'Ada') returning id into cand_a;
  insert into public.candidates (org_id, email, full_name) values (org_b, cand_email, 'Ada') returning id into cand_b;
  insert into public.candidates (org_id, email, full_name) values (org_a, 'other@test.invalid', 'Other') returning id into cand_other;
  insert into public.candidates (org_id, email, full_name) values (org_a, unv_email, 'Unv') returning id into cand_unv;
  update public.jobs set form_schema = '{"questions":[{"id":"why","label":"Why us?","type":"long_text","required":true},{"id":"visa","label":"Need a visa?","type":"yes_no"}]}'
  where id = job_a;
  insert into public.applications (org_id, job_id, candidate_id, stage_id, answers, ai_prefilled_fields)
    values (org_a, job_a, cand_a, screen_a, '{"why":"Because","old_q":"kept"}', '{phone,location,q:why}') returning id into app_a;
  insert into public.applications (org_id, job_id, candidate_id, stage_id, rejected_reason)
    values (org_b, job_b, cand_b, applied_b, null) returning id into app_b;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand_other, applied_a) returning id into app_other;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand_unv, applied_a) returning id into app_unv;

  insert into public.interviews (org_id, application_id, title, scheduled_at, interviewer_ids, created_by)
    values (org_a, app_a, 'Tech', now() + interval '2 days', array[owner_a], owner_a) returning id into iv_future;
  insert into public.interviews (org_id, application_id, title, scheduled_at, created_by)
    values (org_a, app_a, 'Intro', now() - interval '2 days', owner_a) returning id into iv_past;
  insert into public.interviews (org_id, application_id, title, scheduled_at, created_by)
    values (org_a, app_other, 'Tech', now() + interval '2 days', owner_a) returning id into iv_other;
  insert into public.notes (org_id, application_id, author_id, body) values (org_a, app_a, owner_a, 'secret note');
  insert into public.application_events (org_id, application_id, actor_id, type, payload) values
    (org_a, app_a, owner_a, 'stage_changed', '{"from":"Applied","to":"Hiring manager screen","to_kind":"screen"}'),
    (org_a, app_a, owner_a, 'scorecard.submitted', '{"recommendation":"no"}');

  set local role authenticated;

  -- ---- Reading -----------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', cand_user, 'role', 'authenticated')::text, true);
  v := public.portal_applications();
  if jsonb_array_length(v) <> 2 then raise exception 'FAILED: candidate sees both orgs (saw %)', jsonb_array_length(v); end if;
  checks := checks + 1;

  select count(*) into n from jsonb_array_elements(v) e
  where e -> 'next_interview' ->> 'id' = iv_future::text and e ->> 'status' = 'screen';
  if n <> 1 then raise exception 'FAILED: summary has status and next interview'; end if;
  checks := checks + 1;

  v := public.portal_application(app_a);
  if v is null or v ->> 'status' <> 'screen' or jsonb_array_length(v -> 'interviews') <> 2 then
    raise exception 'FAILED: detail %', v;
  end if;
  -- Candidate-safe: no internal stage names, notes, reasons, scorecards.
  if v::text like '%Hiring manager screen%' or v::text like '%secret note%' or v::text like '%rejected_reason%'
     or v::text like '%scorecard%' then
    raise exception 'FAILED: detail leaks internal data';
  end if;
  checks := checks + 1;

  if public.portal_application(app_other) is not null then raise exception 'FAILED: another candidate''s application visible'; end if;
  checks := checks + 1;

  -- No direct table access for candidates.
  select count(*) into n from public.applications;
  if n <> 0 then raise exception 'FAILED: candidate reads applications directly (%)', n; end if;
  select count(*) into n from public.interviews;
  if n <> 0 then raise exception 'FAILED: candidate reads interviews directly (%)', n; end if;
  checks := checks + 1;

  -- ---- Unverified and unrelated users see nothing -----------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', unverified, 'role', 'authenticated')::text, true);
  if jsonb_array_length(public.portal_applications()) <> 0 or public.portal_application(app_unv) is not null then
    raise exception 'FAILED: unverified email sees applications';
  end if;
  begin
    perform public.portal_withdraw(app_unv, null);
    raise exception 'FAILED: unverified user withdrew';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', stranger, 'role', 'authenticated')::text, true);
  if jsonb_array_length(public.portal_applications()) <> 0 then raise exception 'FAILED: stranger sees applications'; end if;
  checks := checks + 1;

  -- ---- Interview responses -------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', cand_user, 'role', 'authenticated')::text, true);
  perform public.portal_respond_interview(iv_future, 'confirmed', null);
  reset role;
  select count(*) into n from public.interviews where id = iv_future and candidate_response = 'confirmed' and candidate_responded_at is not null;
  if n <> 1 then raise exception 'FAILED: confirm saved'; end if;
  select count(*) into n from public.application_events where application_id = app_a and type = 'interview.response' and actor_id is null;
  if n <> 1 then raise exception 'FAILED: response logged'; end if;
  set local role authenticated;
  checks := checks + 1;

  begin
    perform public.portal_respond_interview(iv_future, 'reschedule_requested', '   ');
    raise exception 'FAILED: reschedule without a note';
  exception when sqlstate '22023' then checks := checks + 1;
  end;
  begin
    perform public.portal_respond_interview(iv_past, 'confirmed', null);
    raise exception 'FAILED: responded to a past interview';
  exception when sqlstate '55000' then checks := checks + 1;
  end;
  begin
    perform public.portal_respond_interview(iv_other, 'confirmed', null);
    raise exception 'FAILED: responded to someone else''s interview';
  exception when sqlstate 'P0002' then checks := checks + 1;
  end;

  -- ---- Staff can't forge candidate actions -------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  begin
    update public.interviews set candidate_response = 'reschedule_requested' where id = iv_future;
    raise exception 'FAILED: staff forged an interview response';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  begin
    update public.applications set withdrawn_at = now() where id = app_other;
    raise exception 'FAILED: staff forged a withdrawal';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  update public.interviews set title = 'Tech round' where id = iv_future;
  select count(*) into n from public.interviews where id = iv_future and title = 'Tech round';
  if n <> 1 then raise exception 'FAILED: staff edits still work'; end if;
  checks := checks + 1;

  -- ---- Editing an application -------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', cand_user, 'role', 'authenticated')::text, true);
  v := public.portal_update_application(app_a, '  Ada L  ', '555 0100', null,
    '{"linkedin":"https://linkedin.com/in/ada","github":"  "}', '{"why":"Because I care","visa":"no"}');
  if v -> 'changed' <> '["full_name","phone","linkedin_url","q:visa","q:why"]'::jsonb then
    raise exception 'FAILED: changed list %', v;
  end if;
  reset role;
  select count(*) into n from public.candidates
  where id = cand_a and full_name = 'Ada L' and phone = '555 0100' and location is null
    and links = '{"linkedin":"https://linkedin.com/in/ada"}'::jsonb;
  if n <> 1 then raise exception 'FAILED: contact details saved'; end if;
  select count(*) into n from public.candidates where id = cand_b and full_name = 'Ada';
  if n <> 1 then raise exception 'FAILED: edit leaked into another organization''s candidate'; end if;
  select count(*) into n from public.applications
  where id = app_a and answers = '{"why":"Because I care","visa":"no","old_q":"kept"}'::jsonb
    and ai_prefilled_fields = '{location}';
  if n <> 1 then raise exception 'FAILED: answers saved, removed question kept, AI markers cleared'; end if;
  select count(*) into n from public.application_events
  where application_id = app_a and type = 'application.updated' and actor_id is null
    and payload -> 'previous' ->> 'q:why' = 'Because' and payload -> 'previous' ? 'phone';
  if n <> 1 then raise exception 'FAILED: edit logged with previous values'; end if;
  set local role authenticated;
  checks := checks + 1;

  -- Saving again with nothing changed writes nothing.
  v := public.portal_update_application(app_a, 'Ada L', '555 0100', null,
    '{"linkedin":"https://linkedin.com/in/ada"}', '{"why":"Because I care","visa":"no"}');
  if v -> 'changed' <> '[]'::jsonb then raise exception 'FAILED: no-op edit reported %', v; end if;
  reset role;
  select count(*) into n from public.application_events where application_id = app_a and type = 'application.updated';
  if n <> 1 then raise exception 'FAILED: no-op edit logged (%)', n; end if;
  set local role authenticated;
  checks := checks + 1;

  -- The candidate sees that they edited, never the old values.
  v := public.portal_application(app_a);
  select count(*) into n from jsonb_array_elements(v -> 'events') e where e ->> 'type' = 'application.updated';
  if n <> 1 or v::text like '%previous%' then raise exception 'FAILED: edit in candidate history'; end if;
  checks := checks + 1;

  begin
    perform public.portal_update_application(app_a, 'Ada', null, null, '{}', '{"visa":"yes"}');
    raise exception 'FAILED: required answer removed';
  exception when sqlstate '22023' then checks := checks + 1;
  end;
  begin
    perform public.portal_update_application(app_a, 'Ada', null, null, '{}', '{"why":"x","salary":"1"}');
    raise exception 'FAILED: answer to a question the job doesn''t ask';
  exception when sqlstate '22023' then checks := checks + 1;
  end;
  begin
    perform public.portal_update_application(app_a, 'Ada', null, null, '{"portfolio":"javascript:alert(1)"}', '{"why":"x"}');
    raise exception 'FAILED: non-http link accepted';
  exception when sqlstate '22023' then checks := checks + 1;
  end;
  begin
    perform public.portal_update_application(app_a, '   ', null, null, '{}', '{"why":"x"}');
    raise exception 'FAILED: blank name accepted';
  exception when sqlstate '22023' then checks := checks + 1;
  end;
  begin
    perform public.portal_update_application(app_other, 'Ada', null, null, '{}', '{"why":"x"}');
    raise exception 'FAILED: edited someone else''s application';
  exception when sqlstate 'P0002' then checks := checks + 1;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', unverified, 'role', 'authenticated')::text, true);
  begin
    perform public.portal_update_application(app_unv, 'Unv', null, null, '{}', '{"why":"x"}');
    raise exception 'FAILED: unverified user edited';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  -- ---- Withdrawing ----------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', cand_user, 'role', 'authenticated')::text, true);
  perform public.portal_withdraw(app_a, '  Took another offer  ');
  perform public.portal_withdraw(app_a, 'again'); -- no-op
  v := public.portal_application(app_a);
  if v ->> 'status' <> 'withdrawn' then raise exception 'FAILED: status after withdraw is %', v ->> 'status'; end if;
  reset role;
  select count(*) into n from public.applications where id = app_a and withdrawn_reason = 'Took another offer';
  if n <> 1 then raise exception 'FAILED: withdrawal saved once with trimmed reason'; end if;
  select count(*) into n from public.application_events where application_id = app_a and type = 'application.withdrawn';
  if n <> 1 then raise exception 'FAILED: withdrawal logged once (%)', n; end if;
  set local role authenticated;
  checks := checks + 1;

  begin
    perform public.portal_respond_interview(iv_future, 'confirmed', null);
    raise exception 'FAILED: responded after withdrawing';
  exception when sqlstate '55000' then checks := checks + 1;
  end;
  begin
    perform public.portal_update_application(app_a, 'Ada', null, null, '{}', '{"why":"x"}');
    raise exception 'FAILED: edited after withdrawing';
  exception when sqlstate '55000' then checks := checks + 1;
  end;

  -- A rejected application can't be withdrawn.
  reset role;
  update public.applications
  set stage_id = (select id from public.pipeline_stages where job_id = job_b and kind = 'rejected')
  where id = app_b;
  set local role authenticated;
  begin
    perform public.portal_withdraw(app_b, null);
    raise exception 'FAILED: withdrew a rejected application';
  exception when sqlstate '55000' then checks := checks + 1;
  end;
  reset role;

  -- ---- Grants ------------------------------------------------------------------------
  if has_function_privilege('anon', 'public.portal_applications()', 'execute')
     or has_function_privilege('anon', 'public.portal_application(uuid)', 'execute')
     or has_function_privilege('anon', 'public.portal_respond_interview(uuid, text, text)', 'execute')
     or has_function_privilege('anon', 'public.portal_withdraw(uuid, text)', 'execute')
     or has_function_privilege('anon', 'public.portal_update_application(uuid, text, text, text, jsonb, jsonb)', 'execute')
     or not has_function_privilege('authenticated', 'public.portal_update_application(uuid, text, text, text, jsonb, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'private.portal_email()', 'execute') then
    raise exception 'FAILED: grants';
  end if;
  checks := checks + 1;

  raise exception 'ALL PASSED (% checks)', checks;
end $$;
