-- Database tests for settings, billing and plan limits
-- (migrations 20261213000100_settings_billing, 20261214000100_essentials_plan and
-- 20261215000100_review_fixes). Same harness as the other
-- files: one DO block that always raises, so everything rolls back.
-- Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_a uuid := gen_random_uuid();
  admin_a uuid := gen_random_uuid();
  rec_a uuid := gen_random_uuid();
  invitee uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  org_a uuid; org_b uuid; job1 uuid; job2 uuid;
  n bigint; v_text text;
  u record;
  checks int := 0;
begin
  insert into auth.users (id, email, aud, role) values
    (owner_a, 'o-' || owner_a || '@test.invalid', 'authenticated', 'authenticated'),
    (admin_a, 'a-' || admin_a || '@test.invalid', 'authenticated', 'authenticated'),
    (rec_a, 'r-' || rec_a || '@test.invalid', 'authenticated', 'authenticated'),
    (invitee, 'inv-' || invitee || '@test.invalid', 'authenticated', 'authenticated'),
    (owner_b, 'ob-' || owner_b || '@test.invalid', 'authenticated', 'authenticated');

  insert into public.organizations (name, slug) values ('A', 'bill-a-' || left(replace(owner_a::text, '-', ''), 12)) returning id into org_a;
  insert into public.organizations (name, slug) values ('B', 'bill-b-' || left(replace(owner_b::text, '-', ''), 12)) returning id into org_b;
  insert into public.org_members (org_id, user_id, role) values
    (org_a, owner_a, 'owner'), (org_a, admin_a, 'admin'), (org_a, rec_a, 'recruiter'), (org_b, owner_b, 'owner');
  insert into public.billing_accounts (org_id, stripe_customer_id, status) values (org_a, 'cus_test_a', 'active');
  insert into public.billing_accounts (org_id, stripe_customer_id) values (org_b, 'cus_test_b');

  -- ---- Seat limit (free: 3 seats, org A already uses 3) -------------------------
  begin
    insert into public.org_invitations (org_id, email, role, invited_by) values (org_a, 'x@test.invalid', 'recruiter', owner_a);
    raise exception 'FAILED: 4th seat invited on the free plan';
  exception when sqlstate '53400' then checks := checks + 1;
  end;

  -- Accepting an invitation doesn't count the seat twice (org B: owner + 1 invite + accept).
  insert into public.org_invitations (org_id, email, role, invited_by) values (org_b, 'inv-' || invitee || '@test.invalid', 'recruiter', owner_b);
  insert into public.org_invitations (org_id, email, role, invited_by) values (org_b, 'y@test.invalid', 'recruiter', owner_b);
  insert into public.org_members (org_id, user_id, role) values (org_b, invitee, 'recruiter');
  checks := checks + 1;

  -- ---- Open-job limit (free: 1) -------------------------------------------------
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_a, 'One', 'one', 'open', owner_a) returning id into job1;
  insert into public.jobs (org_id, title, slug, status, created_by) values (org_a, 'Two', 'two', 'draft', owner_a) returning id into job2;
  begin
    update public.jobs set status = 'open' where id = job2;
    raise exception 'FAILED: 2nd open job on the free plan';
  exception when sqlstate '53400' then checks := checks + 1;
  end;
  update public.jobs set title = 'One!' where id = job1; -- editing an open job is fine
  update public.organizations set plan = 'growth' where id = org_a;
  update public.jobs set status = 'open' where id = job2;
  checks := checks + 1;

  -- Essentials: 5 open jobs, 10 seats (org A has 2 open jobs now).
  update public.organizations set plan = 'essentials' where id = org_a;
  insert into public.jobs (org_id, title, slug, status, created_by)
    select org_a, 'E' || g, 'e-' || g, 'open', owner_a from generate_series(3, 5) g;
  begin
    insert into public.jobs (org_id, title, slug, status, created_by) values (org_a, 'Six', 'six', 'open', owner_a);
    raise exception 'FAILED: 6th open job on Essentials';
  exception when sqlstate '53400' then checks := checks + 1;
  end;
  select max_open_jobs, max_seats into u from private.plan_limits(org_a);
  if u.max_open_jobs <> 5 or u.max_seats <> 10 then raise exception 'FAILED: Essentials limits (got %)', row_to_json(u); end if;
  checks := checks + 1;
  update public.organizations set plan = 'free' where id = org_a;

  set local role authenticated;

  -- ---- Column grants on organizations -----------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', admin_a, 'role', 'authenticated')::text, true);
  update public.organizations set name = 'A2', settings = '{"show_salary":false}', branding = '{"accent":"teal"}' where id = org_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAILED: admin updates name/settings/branding'; end if;
  checks := checks + 1;

  begin
    update public.organizations set plan = 'enterprise' where id = org_a;
    raise exception 'FAILED: admin changed the plan';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  begin
    update public.organizations set slug = 'hijack' where id = org_a;
    raise exception 'FAILED: admin changed the slug';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', rec_a, 'role', 'authenticated')::text, true);
  update public.organizations set name = 'Pwned' where id = org_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: recruiter renamed the workspace'; end if;
  checks := checks + 1;

  -- ---- billing_accounts: admins read, nobody writes -----------------------------
  select count(*) into n from public.billing_accounts;
  if n <> 0 then raise exception 'FAILED: recruiter sees billing (saw %)', n; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', admin_a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.billing_accounts;
  if n <> 1 then raise exception 'FAILED: admin sees only their billing account (saw %)', n; end if;
  checks := checks + 1;
  begin
    update public.billing_accounts set status = 'active' where org_id = org_b;
    raise exception 'FAILED: admin wrote billing_accounts';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  begin
    select count(*) into n from public.stripe_events;
    raise exception 'FAILED: stripe_events readable';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  -- ---- org_usage ----------------------------------------------------------------
  select * into u from public.org_usage(org_a);
  if u.open_jobs <> 5 or u.seats_used <> 3 or u.max_open_jobs <> 1 or u.max_seats <> 3 then
    raise exception 'FAILED: org_usage (got %)', row_to_json(u);
  end if;
  select count(*) into n from public.org_usage(org_b);
  if n <> 0 then raise exception 'FAILED: org_usage leaks another workspace'; end if;
  checks := checks + 1;

  -- ---- leave_organization --------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  begin
    perform public.leave_organization(org_a);
    raise exception 'FAILED: owner left';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', rec_a, 'role', 'authenticated')::text, true);
  perform public.leave_organization(org_a);
  reset role;
  select count(*) into n from public.org_members where org_id = org_a and user_id = rec_a;
  if n <> 0 then raise exception 'FAILED: recruiter left'; end if;
  checks := checks + 1;

  -- ---- Review fixes (20261215000100_review_fixes) ----------------------------------
  -- invitee joined org B directly above; close their invite as accept_invitation would.
  update public.org_invitations set accepted_at = now(), accepted_by = invitee where org_id = org_b and email = 'inv-' || invitee || '@test.invalid';

  -- leave_organization: non-members get P0002, not "owners can't leave".
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', rec_a, 'role', 'authenticated')::text, true);
  begin
    perform public.leave_organization(org_a);
    raise exception 'FAILED: non-member left again';
  exception when sqlstate 'P0002' then checks := checks + 1;
  end;

  -- replace_invitations: refuses existing members, and keeps old invites when the insert fails.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_b, 'role', 'authenticated')::text, true);
  begin
    perform public.replace_invitations(org_b, jsonb_build_array(jsonb_build_object('email', 'INV-' || invitee || '@test.invalid', 'role', 'recruiter')));
    raise exception 'FAILED: invited an existing member';
  exception when unique_violation then checks := checks + 1;
  end;
  -- Org B: 2 members + y@ invite = 3/3 seats. Re-inviting y@ plus a new person must fail and keep y@.
  begin
    perform public.replace_invitations(org_b, '[{"email":"y@test.invalid","role":"admin"},{"email":"z@test.invalid","role":"recruiter"}]'::jsonb);
    raise exception 'FAILED: went over the seat limit';
  exception when sqlstate '53400' then null;
  end;
  select count(*) into n from public.org_invitations where org_id = org_b and email = 'y@test.invalid' and accepted_at is null and role = 'recruiter';
  if n <> 1 then raise exception 'FAILED: failed replace lost the old invitation'; end if;
  select count(*) into n from public.replace_invitations(org_b, '[{"email":"y@test.invalid","role":"admin"}]'::jsonb);
  select count(*) into n from public.org_invitations where org_id = org_b and email = 'y@test.invalid' and accepted_at is null and role = 'admin';
  if n <> 1 then raise exception 'FAILED: replace swaps the role'; end if;
  checks := checks + 1;
  reset role;

  -- Re-accepting as an existing member doesn't trip the full seat limit.
  insert into public.org_members (org_id, user_id, role) values (org_b, invitee, 'recruiter') on conflict (org_id, user_id) do nothing;
  checks := checks + 1;

  -- apply_billing_sync: newer wins, older is skipped, enterprise untouched.
  perform public.apply_billing_sync('cus_test_b', now(), '{"status":"active","price_id":"price_x","has_subscribed":true}'::jsonb, 'growth');
  perform public.apply_billing_sync('cus_test_b', now() - interval '1 minute', '{"status":"incomplete"}'::jsonb, 'free');
  select count(*) into n from public.billing_accounts b join public.organizations o on o.id = b.org_id
    where b.org_id = org_b and b.status = 'active' and b.has_subscribed and o.plan = 'growth';
  if n <> 1 then raise exception 'FAILED: stale sync overwrote a newer one'; end if;
  update public.organizations set plan = 'enterprise' where id = org_b;
  perform public.apply_billing_sync('cus_test_b', now() + interval '1 minute', '{"status":"canceled"}'::jsonb, 'free');
  select count(*) into n from public.organizations where id = org_b and plan = 'enterprise';
  if n <> 1 then raise exception 'FAILED: sync downgraded an enterprise workspace'; end if;
  if public.apply_billing_sync('cus_nobody', now(), '{}'::jsonb, 'free') is not null then raise exception 'FAILED: unknown customer synced'; end if;
  checks := checks + 1;

  -- ---- Grants and constraints ---------------------------------------------------
  if has_function_privilege('anon', 'public.org_usage(uuid)', 'execute')
     or has_function_privilege('anon', 'public.leave_organization(uuid)', 'execute')
     or has_function_privilege('authenticated', 'private.plan_limits(uuid)', 'execute')
     or has_function_privilege('authenticated', 'private.seats_used(uuid)', 'execute')
     or has_table_privilege('anon', 'public.organizations', 'update')
     or has_table_privilege('authenticated', 'public.organizations', 'insert')
     or has_function_privilege('authenticated', 'public.apply_billing_sync(text, timestamptz, jsonb, text)', 'execute')
     or has_function_privilege('anon', 'public.apply_billing_sync(text, timestamptz, jsonb, text)', 'execute')
     or has_function_privilege('anon', 'public.replace_invitations(uuid, jsonb)', 'execute') then
    raise exception 'FAILED: grants';
  end if;
  begin
    update public.organizations set plan = 'platinum' where id = org_a;
    raise exception 'FAILED: unknown plan accepted';
  exception when check_violation then checks := checks + 1;
  end;
  checks := checks + 1;

  raise exception 'ALL PASSED (% checks)', checks;
end $$;
