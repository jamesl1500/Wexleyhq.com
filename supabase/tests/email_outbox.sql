-- Database tests for the email outbox (migration 20261216000100_email_outbox).
-- Same harness as the other files: one DO block that always raises, so
-- everything rolls back.
-- Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_a uuid := gen_random_uuid();
  org_a uuid;
  due uuid; later uuid; stuck uuid; fresh_sending uuid; sent uuid;
  claimed uuid[];
  n bigint;
  checks int := 0;
begin
  insert into auth.users (id, email, aud, role) values
    (owner_a, 'o-' || owner_a || '@test.invalid', 'authenticated', 'authenticated');
  insert into public.organizations (name, slug) values ('A', 'mail-a-' || left(replace(owner_a::text, '-', ''), 12)) returning id into org_a;
  insert into public.org_members (org_id, user_id, role) values (org_a, owner_a, 'owner');

  insert into public.email_outbox (org_id, template, to_email, subject, html, text, idempotency_key)
  values (org_a, 't', 'a@test.invalid', 's', 'h', 't', 'k-due-' || owner_a) returning id into due;
  insert into public.email_outbox (org_id, template, to_email, subject, html, text, idempotency_key, send_after)
  values (org_a, 't', 'b@test.invalid', 's', 'h', 't', 'k-later-' || owner_a, now() + interval '1 hour') returning id into later;
  insert into public.email_outbox (org_id, template, to_email, subject, html, text, idempotency_key, status, locked_at, attempts)
  values (org_a, 't', 'c@test.invalid', 's', 'h', 't', 'k-stuck-' || owner_a, 'sending', now() - interval '30 minutes', 1) returning id into stuck;
  insert into public.email_outbox (org_id, template, to_email, subject, html, text, idempotency_key, status, locked_at)
  values (org_a, 't', 'd@test.invalid', 's', 'h', 't', 'k-busy-' || owner_a, 'sending', now()) returning id into fresh_sending;
  insert into public.email_outbox (org_id, template, to_email, subject, html, text, idempotency_key, status, sent_at)
  values (org_a, 't', 'e@test.invalid', 's', 'h', 't', 'k-sent-' || owner_a, 'sent', now()) returning id into sent;

  -- ---- One row per idempotency key ---------------------------------------------
  begin
    insert into public.email_outbox (org_id, template, to_email, subject, html, text, idempotency_key)
    values (org_a, 't', 'a@test.invalid', 's', 'h', 't', 'k-due-' || owner_a);
    raise exception 'FAILED: duplicate idempotency key';
  exception when unique_violation then checks := checks + 1;
  end;

  begin
    insert into public.email_outbox (org_id, template, to_email, subject, html, text, idempotency_key, status)
    values (org_a, 't', 'a@test.invalid', 's', 'h', 't', 'k-bad-' || owner_a, 'queued');
    raise exception 'FAILED: unknown status accepted';
  exception when check_violation then checks := checks + 1;
  end;

  -- ---- Claiming: due + stuck rows only, scoped by ids --------------------------
  select array_agg(id) into claimed
  from public.claim_email_batch(25, array[due, later, stuck, fresh_sending, sent]);
  if claimed is null or cardinality(claimed) <> 2 or not (due = any (claimed)) or not (stuck = any (claimed)) then
    raise exception 'FAILED: claimed %', claimed;
  end if;
  checks := checks + 1;

  select count(*) into n from public.email_outbox
  where id in (due, stuck) and status = 'sending' and locked_at > now() - interval '1 minute';
  if n <> 2 then raise exception 'FAILED: claimed rows not locked'; end if;
  select attempts into n from public.email_outbox where id = stuck;
  if n <> 2 then raise exception 'FAILED: attempts not counted (%)', n; end if;
  checks := checks + 1;

  -- Claimed rows aren't claimed again while locked.
  select count(*) into n from public.claim_email_batch(25, array[due, stuck]);
  if n <> 0 then raise exception 'FAILED: locked rows claimed twice'; end if;
  checks := checks + 1;

  -- ---- Nobody but the service role can touch it --------------------------------
  if has_table_privilege('authenticated', 'public.email_outbox', 'select')
     or has_table_privilege('anon', 'public.email_outbox', 'select')
     or has_table_privilege('authenticated', 'public.email_outbox', 'insert')
     or has_function_privilege('authenticated', 'public.claim_email_batch(integer, uuid[])', 'execute')
     or has_function_privilege('anon', 'public.claim_email_batch(integer, uuid[])', 'execute') then
    raise exception 'FAILED: grants';
  end if;
  checks := checks + 1;

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  begin
    perform 1 from public.email_outbox;
    raise exception 'FAILED: owner read the outbox';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  reset role;

  raise exception 'ALL PASSED (% checks)', checks;
end $$;
