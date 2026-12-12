-- Database tests for the rejection workflow (20261222000100_rejections). Same
-- harness as the other files: one DO block that always raises, so everything
-- rolls back.
-- Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_a uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  cand_user uuid := gen_random_uuid();
  cand_email text := 'rej-' || cand_user || '@test.invalid';
  org_a uuid; org_b uuid; job_a uuid; job_b uuid;
  applied_a uuid; screen_a uuid; rejected_a uuid; applied_b uuid;
  cand_a uuid; cand_2 uuid; cand_3 uuid; cand_b uuid;
  app_a uuid; app_2 uuid; app_3 uuid; app_b uuid;
  r jsonb; v jsonb; ids uuid[]; n bigint; a record;
  checks int := 0;
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values
    (owner_a, 'o-' || owner_a || '@test.invalid', 'authenticated', 'authenticated', now()),
    (owner_b, 'ob-' || owner_b || '@test.invalid', 'authenticated', 'authenticated', now()),
    (cand_user, cand_email, 'authenticated', 'authenticated', now());

  insert into public.organizations (name, slug, plan) values ('Acme', 'rej-a-' || left(replace(owner_a::text, '-', ''), 12), 'growth') returning id into org_a;
  insert into public.organizations (name, slug, plan) values ('Beta', 'rej-b-' || left(replace(owner_b::text, '-', ''), 12), 'growth') returning id into org_b;
  insert into public.org_members (org_id, user_id, role) values (org_a, owner_a, 'owner'), (org_b, owner_b, 'owner');
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_a, 'Eng', 'eng', 'open', owner_a) returning id into job_a;
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_b, 'Design', 'design', 'open', owner_b) returning id into job_b;
  select id into applied_a from public.pipeline_stages where job_id = job_a and kind = 'applied';
  select id into screen_a from public.pipeline_stages where job_id = job_a and kind = 'screen' order by position limit 1;
  select id into rejected_a from public.pipeline_stages where job_id = job_a and kind = 'rejected';
  select id into applied_b from public.pipeline_stages where job_id = job_b and kind = 'applied';

  insert into public.candidates (org_id, email, full_name) values (org_a, cand_email, 'Ada') returning id into cand_a;
  insert into public.candidates (org_id, email, full_name) values (org_a, 'two@test.invalid', 'Two') returning id into cand_2;
  insert into public.candidates (org_id, email, full_name) values (org_a, 'three@test.invalid', 'Three') returning id into cand_3;
  insert into public.candidates (org_id, email, full_name) values (org_b, 'b@test.invalid', 'Bee') returning id into cand_b;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand_a, screen_a) returning id into app_a;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand_2, applied_a) returning id into app_2;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_a, job_a, cand_3, rejected_a) returning id into app_3;
  insert into public.applications (org_id, job_id, candidate_id, stage_id) values (org_b, job_b, cand_b, applied_b) returning id into app_b;

  -- ---- Rejecting one candidate, emailed tomorrow --------------------------------------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  r := public.move_application(app_a, rejected_a, '  Too junior  ', 'experience', now() + interval '1 day', true);
  if r ->> 'to_kind' <> 'rejected' or (r ->> 'changed')::boolean is not true or (r ->> 'visible_at')::timestamptz <> now() + interval '1 day' then
    raise exception 'FAILED: move returns the new kind and visible time, got %', r;
  end if;
  checks := checks + 1;

  select rejected_reason, rejection_category, rejected_from_kind, rejection_visible_at, rejection_email into a
  from public.applications where id = app_a;
  if a.rejected_reason <> 'Too junior' or a.rejection_category <> 'experience' or a.rejected_from_kind <> 'screen'
     or a.rejection_visible_at <> now() + interval '1 day' or not a.rejection_email then
    raise exception 'FAILED: rejection recorded, got %', row_to_json(a);
  end if;
  checks := checks + 1;

  select payload into v from public.application_events where application_id = app_a and type = 'stage_changed' order by created_at desc limit 1;
  if v ->> 'category' <> 'experience' or v ->> 'email_at' is null then raise exception 'FAILED: event payload %', v; end if;
  checks := checks + 1;

  -- Moving again to the same stage is a no-op.
  r := public.move_application(app_a, rejected_a, null, 'other', null, false);
  if (r ->> 'changed')::boolean then raise exception 'FAILED: same-stage move reported a change'; end if;
  checks := checks + 1;

  -- ---- The candidate doesn't see it until the email goes out --------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', cand_user, 'role', 'authenticated')::text, true);
  v := public.portal_application(app_a);
  if v ->> 'status' <> 'screen' then raise exception 'FAILED: pending rejection shows the previous status, got %', v ->> 'status'; end if;
  select count(*) into n from jsonb_array_elements(v -> 'events') e where e ->> 'kind' = 'rejected';
  if n <> 0 then raise exception 'FAILED: pending rejection hidden from the timeline'; end if;
  select count(*) into n from jsonb_array_elements(public.portal_applications()) e where e ->> 'status' = 'rejected';
  if n <> 0 then raise exception 'FAILED: pending rejection hidden from the list'; end if;
  checks := checks + 1;

  reset role;
  update public.applications set rejection_visible_at = now() - interval '1 minute' where id = app_a;
  set local role authenticated;
  v := public.portal_application(app_a);
  select count(*) into n from jsonb_array_elements(v -> 'events') e where e ->> 'kind' = 'rejected';
  if v ->> 'status' <> 'rejected' or n <> 1 then raise exception 'FAILED: rejection visible once due, got %', v ->> 'status'; end if;
  checks := checks + 1;

  -- ---- Undo cancels the unsent email and clears the rejection ----------------------------
  reset role;
  update public.applications set rejection_visible_at = now() + interval '1 day' where id = app_a;
  insert into public.email_outbox (org_id, application_id, template, to_email, subject, html, text, idempotency_key, send_after)
    values (org_a, app_a, 'application_rejected', cand_email, 's', 'h', 't', 'test.rejected:' || app_a, now() + interval '1 day');
  insert into public.email_outbox (org_id, application_id, template, to_email, subject, html, text, idempotency_key)
    values (org_a, app_a, 'application_received', cand_email, 's', 'h', 't', 'test.received:' || app_a);
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  perform public.move_application(app_a, screen_a);
  reset role;
  select count(*) into n from public.email_outbox where application_id = app_a and template = 'application_rejected' and status = 'cancelled';
  if n <> 1 then raise exception 'FAILED: undo cancels the pending rejection email'; end if;
  select count(*) into n from public.email_outbox where application_id = app_a and template = 'application_received' and status = 'pending';
  if n <> 1 then raise exception 'FAILED: other emails are left alone'; end if;
  checks := checks + 1;

  select rejected_reason, rejection_category, rejected_from_kind, rejection_visible_at, rejection_email into a
  from public.applications where id = app_a;
  if a.rejected_reason is not null or a.rejection_category is not null or a.rejected_from_kind is not null
     or a.rejection_visible_at is not null or a.rejection_email then
    raise exception 'FAILED: leaving Rejected clears the rejection, got %', row_to_json(a);
  end if;
  checks := checks + 1;

  -- ---- Timing is clamped -----------------------------------------------------------------
  set local role authenticated;
  r := public.move_application(app_a, rejected_a, null, 'skills', now() + interval '30 days', true);
  if (r ->> 'visible_at')::timestamptz <> now() + interval '7 days' then raise exception 'FAILED: at most 7 days out, got %', r; end if;
  perform public.move_application(app_a, screen_a);
  r := public.move_application(app_a, rejected_a, null, 'skills', now() - interval '3 days', false);
  if (r ->> 'visible_at')::timestamptz <> now() then raise exception 'FAILED: never in the past, got %', r; end if;
  perform public.move_application(app_a, screen_a);
  checks := checks + 1;

  begin
    perform public.move_application(app_a, rejected_a, null, 'vibes', null, false);
    raise exception 'FAILED: unknown category accepted';
  exception when check_violation then checks := checks + 1;
  end;

  -- ---- Bulk ------------------------------------------------------------------------------
  -- app_3 is already rejected and app_b is another workspace's: both skipped.
  select array_agg(x) into ids from public.reject_applications(array[app_a, app_2, app_3, app_b], 'Closed', 'position_filled', now() + interval '2 days', true) x;
  if ids is null or cardinality(ids) <> 2 or not (ids @> array[app_a, app_2]) then raise exception 'FAILED: bulk rejects only what it may, got %', ids; end if;
  select count(*) into n from public.applications
  where id in (app_a, app_2) and stage_id = rejected_a and rejection_category = 'position_filled' and rejection_email;
  if n <> 2 then raise exception 'FAILED: bulk records each rejection'; end if;
  reset role;
  select count(*) into n from public.applications where id = app_b and stage_id = applied_b;
  if n <> 1 then raise exception 'FAILED: another workspace''s candidate untouched'; end if;
  checks := checks + 1;

  set local role authenticated;
  begin
    perform public.reject_applications(array(select gen_random_uuid() from generate_series(1, 201)), null, 'other', null, false);
    raise exception 'FAILED: more than 200 accepted';
  exception when sqlstate '22023' then checks := checks + 1;
  end;

  -- Signed out: nothing.
  perform set_config('request.jwt.claims', '', true);
  begin
    perform public.move_application(app_2, applied_a);
    raise exception 'FAILED: anonymous move accepted';
  exception when sqlstate '42501' then checks := checks + 1;
  end;
  reset role;

  raise exception 'ALL PASSED (% checks)', checks;
end;
$$;
