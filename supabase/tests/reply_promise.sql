-- Database tests for reply promises and the response record
-- (20261228000100_reply_promise). Same harness as the other files: one DO block
-- that always raises, so everything rolls back.
-- Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_a uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  cand_user uuid := gen_random_uuid();
  cand_email text := 'rp-' || cand_user || '@test.invalid';
  org_a uuid; org_b uuid; job_7 uuid; job_none uuid; stage_7 uuid; stage_none uuid; screen_7 uuid;
  cand uuid; app uuid; app_none uuid; mail uuid; c uuid; a uuid;
  r record; n bigint; blocked boolean;
  checks int := 0;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (owner_a, 'o-' || owner_a || '@test.invalid', 'authenticated', 'authenticated', now()),
    (owner_b, 'ob-' || owner_b || '@test.invalid', 'authenticated', 'authenticated', now()),
    (cand_user, cand_email, 'authenticated', 'authenticated', now());
  insert into public.organizations (name, slug, plan) values ('Acme', 'rp-a-' || left(replace(owner_a::text, '-', ''), 12), 'growth') returning id into org_a;
  insert into public.organizations (name, slug, plan) values ('Beta', 'rp-b-' || left(replace(owner_b::text, '-', ''), 12), 'growth') returning id into org_b;
  insert into public.org_members (org_id, user_id, role) values (org_a, owner_a, 'owner'), (org_b, owner_b, 'owner');
  insert into public.jobs (org_id, title, slug, status, reply_within_days) values (org_a, 'Eng', 'eng', 'open', 7) returning id into job_7;
  insert into public.jobs (org_id, title, slug, status) values (org_a, 'Ops', 'ops', 'open') returning id into job_none;
  select id into stage_7 from public.pipeline_stages where job_id = job_7 and kind = 'applied';
  select id into screen_7 from public.pipeline_stages where job_id = job_7 and kind = 'screen' order by position limit 1;
  select id into stage_none from public.pipeline_stages where job_id = job_none and kind = 'applied';
  insert into public.candidates (org_id, email, full_name) values (org_a, cand_email, 'Ada') returning id into cand;

  -- ---- The clock starts when they apply -------------------------------------------------
  insert into public.applications (org_id, job_id, candidate_id, stage_id, created_at)
    values (org_a, job_7, cand, stage_7, '2026-01-02 01:30:00+00') returning id into app;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_none, cand, stage_none) returning id into app_none;
  select * into r from public.application_replies where application_id = app;
  if r.due_at <> '2026-01-09 23:59:59+00' or r.first_reply_at is not null or r.org_id <> org_a then raise exception 'FAILED: due date, got %', r; end if;
  checks := checks + 1;

  select * into r from public.application_replies where application_id = app_none;
  if not found or r.due_at is not null then raise exception 'FAILED: a job without a promise is tracked with no due date'; end if;
  checks := checks + 1;

  update public.jobs set reply_within_days = 3 where id = job_7;
  select * into r from public.application_replies where application_id = app;
  if r.due_at <> '2026-01-09 23:59:59+00' then raise exception 'FAILED: editing the job moved an existing promise'; end if;
  checks := checks + 1;

  begin
    update public.jobs set reply_within_days = 30 where id = job_7;
    raise exception 'FAILED: a 30-day promise was accepted';
  exception when check_violation then checks := checks + 1;
  end;

  -- ---- Staff can read it but never write it ----------------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.application_replies where org_id = org_a;
  if n <> 2 then raise exception 'FAILED: staff should read 2 rows, got %', n; end if;
  checks := checks + 1;

  blocked := false;
  begin update public.application_replies set first_reply_at = now() where application_id = app;
  exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'FAILED: an owner could forge a reply'; end if;
  blocked := false;
  begin delete from public.application_replies where application_id = app;
  exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'FAILED: an owner could delete a missed reply'; end if;
  checks := checks + 1;

  -- Moving a card isn't a reply.
  perform public.move_application(app, screen_7);
  select * into r from public.application_replies where application_id = app;
  if r.first_reply_at is not null then raise exception 'FAILED: moving a card counted as a reply'; end if;
  checks := checks + 1;

  -- Another workspace sees none of it.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.application_replies;
  if n <> 0 then raise exception 'FAILED: other workspace read % rows', n; end if;
  select * into r from public.org_response_record(org_a);
  if r.applicants <> 0 then raise exception 'FAILED: other workspace read the record'; end if;
  checks := checks + 1;

  -- ---- The candidate's side --------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', cand_user, 'role', 'authenticated')::text, true);
  select count(*) into n from public.application_replies;
  if n <> 0 then raise exception 'FAILED: a candidate read the table'; end if;
  select count(*) into n from public.portal_reply_promises();
  if n <> 1 then raise exception 'FAILED: the candidate should see 1 promise, got %', n; end if;
  checks := checks + 1;
  reset role;

  set local role anon;
  blocked := false;
  begin perform public.org_response_record(org_a);
  exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'FAILED: anon could call org_response_record'; end if;
  checks := checks + 1;
  reset role;

  -- ---- Only a sent email about them is a reply -------------------------------------------
  insert into public.email_outbox (org_id, template, to_email, subject, html, text, idempotency_key, application_id)
    values (org_a, 'application_update', cand_email, 's', 'h', 't', 'rp1:' || app, app) returning id into mail;
  update public.email_outbox set status = 'failed' where id = mail;
  if (select first_reply_at from public.application_replies where application_id = app) is not null then raise exception 'FAILED: an unsent email counted'; end if;
  checks := checks + 1;

  insert into public.email_outbox (org_id, template, to_email, subject, html, text, idempotency_key, application_id)
    values (org_a, 'interview_cancelled_candidate', cand_email, 's', 'h', 't', 'rp2:' || app, app);
  update public.email_outbox set status = 'sent', sent_at = now() where idempotency_key = 'rp2:' || app;
  if (select first_reply_at from public.application_replies where application_id = app) is not null then raise exception 'FAILED: the wrong template counted'; end if;
  checks := checks + 1;

  update public.email_outbox set status = 'sent', sent_at = '2026-01-05 10:00:00+00' where id = mail;
  if (select first_reply_at from public.application_replies where application_id = app) is distinct from '2026-01-05 10:00:00+00'::timestamptz then raise exception 'FAILED: the sent email did not count'; end if;
  checks := checks + 1;

  insert into public.email_outbox (org_id, template, to_email, subject, html, text, idempotency_key, application_id)
    values (org_a, 'application_rejected', cand_email, 's', 'h', 't', 'rp3:' || app, app);
  update public.email_outbox set status = 'sent', sent_at = now() where idempotency_key = 'rp3:' || app;
  if (select first_reply_at from public.application_replies where application_id = app) <> '2026-01-05 10:00:00+00' then raise exception 'FAILED: a later email replaced the first reply'; end if;
  checks := checks + 1;

  -- ---- The record ------------------------------------------------------------------------
  delete from public.applications where org_id = org_a;
  if exists (select 1 from public.application_replies where org_id = org_a) then raise exception 'FAILED: rows outlived their applications'; end if;
  checks := checks + 1;

  -- Days since applying, days to first reply (null: never), withdrew?
  for r in select * from (values
      (20, 2, false), (20, 4, false), (30, 6, false),  -- in time
      (40, 20, false),                                  -- replied too late
      (40, null, false),                                -- never
      (40, null, true),                                 -- withdrew first: left out
      (40, 3, true),                                    -- replied, then withdrew: in time
      (5, 1, false), (5, null, false),                  -- too recent
      (120, null, false)                                -- too old
    ) as v(age, took, withdrew)
  loop
    insert into public.candidates (org_id, email, full_name) values (org_a, gen_random_uuid() || '@test.invalid', 'X') returning id into c;
    insert into public.applications (org_id, job_id, candidate_id, stage_id, created_at, withdrawn_at)
      values (org_a, job_none, c, stage_none, now() - make_interval(days => r.age), case when r.withdrew then now() end) returning id into a;
    update public.application_replies set first_reply_at = applied_at + make_interval(days => r.took) where application_id = a and r.took is not null;
  end loop;

  set local role service_role;
  select * into r from public.org_response_record(org_a);
  if r.applicants <> 6 or r.replied <> 4 or abs(r.median_days - 3.5) > 0.01 then raise exception 'FAILED: record %, wanted 6, 4, 3.5', r; end if;
  checks := checks + 1;
  select * into r from public.org_response_record(org_b);
  if r.applicants <> 0 or r.replied <> 0 or r.median_days is not null then raise exception 'FAILED: empty record %', r; end if;
  checks := checks + 1;
  reset role;

  raise exception 'ALL PASSED (% checks)', checks;
end;
$$;
