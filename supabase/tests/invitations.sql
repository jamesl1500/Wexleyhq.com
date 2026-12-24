-- Database tests for onboarding: create_organization, org_invitations RLS and
-- accept_invitation. Safe to run against any project: everything happens in one
-- DO block that always ends by raising, so the transaction rolls back and nothing
-- persists. Success:  ERROR: ALL PASSED (n checks)
-- Failure:            ERROR: FAILED: <check>
--
-- Run with the Supabase MCP execute_sql tool, the SQL editor, or psql.

do $$
declare
  owner_id uuid := gen_random_uuid();
  invitee_id uuid := gen_random_uuid();
  stranger_id uuid := gen_random_uuid();
  v_org uuid;
  v_token text;
  v_expired_token text;
  v_result uuid;
  v_count int;
  v_role public.org_role;
  checks int := 0;
  v_msg text;
begin
  insert into auth.users (id, email, aud, role)
  values
    (owner_id, 'owner-' || owner_id || '@test.invalid', 'authenticated', 'authenticated'),
    (invitee_id, 'Invitee-' || invitee_id || '@Test.invalid', 'authenticated', 'authenticated'),
    (stranger_id, 'stranger-' || stranger_id || '@test.invalid', 'authenticated', 'authenticated');

  -- ---- Owner creates a workspace ------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;

  v_org := public.create_organization('Test Org', 'test-org-' || left(replace(owner_id::text, '-', ''), 12));
  select role into v_role from public.org_members where org_id = v_org and user_id = owner_id;
  if v_role is distinct from 'owner' then raise exception 'FAILED: creator becomes owner (got %)', v_role; end if;
  checks := checks + 1;

  -- ---- Owner invites (RLS insert) ------------------------------------------
  insert into public.org_invitations (org_id, email, role, invited_by)
  values (v_org, 'invitee-' || invitee_id || '@test.invalid', 'recruiter', owner_id)
  returning token into v_token;
  if v_token !~ '^[a-f0-9]{64}$' then raise exception 'FAILED: token is 64 hex chars'; end if;
  checks := checks + 1;

  -- Can't forge invited_by.
  begin
    insert into public.org_invitations (org_id, email, invited_by) values (v_org, 'x@test.invalid', stranger_id);
    raise exception 'FAILED: invited_by must be the caller';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  -- One open invite per email (case-insensitive).
  begin
    insert into public.org_invitations (org_id, email, invited_by)
    values (v_org, upper('invitee-' || invitee_id || '@test.invalid'), owner_id);
    raise exception 'FAILED: duplicate open invite should be rejected';
  exception when unique_violation then checks := checks + 1;
  end;

  -- Owner role can't be handed out by invitation.
  begin
    insert into public.org_invitations (org_id, email, role, invited_by) values (v_org, 'boss@test.invalid', 'owner', owner_id);
    raise exception 'FAILED: owner invites should be rejected';
  exception when check_violation then checks := checks + 1;
  end;

  -- An expired invite for the stranger, for later.
  insert into public.org_invitations (org_id, email, invited_by, expires_at)
  values (v_org, 'stranger-' || stranger_id || '@test.invalid', owner_id, now() - interval '1 minute')
  returning token into v_expired_token;

  select count(*) into v_count from public.org_invitations where org_id = v_org;
  if v_count <> 2 then raise exception 'FAILED: owner sees their invites (saw %)', v_count; end if;
  checks := checks + 1;

  -- ---- A non-member can't see or create invites -----------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', stranger_id, 'role', 'authenticated')::text, true);

  select count(*) into v_count from public.org_invitations where org_id = v_org;
  if v_count <> 0 then raise exception 'FAILED: non-member sees invites (saw %)', v_count; end if;
  checks := checks + 1;

  begin
    insert into public.org_invitations (org_id, email, invited_by) values (v_org, 'y@test.invalid', stranger_id);
    raise exception 'FAILED: non-member insert should be rejected';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  -- ---- accept_invitation ------------------------------------------------------
  -- Wrong person.
  begin
    perform public.accept_invitation(v_token);
    raise exception 'FAILED: wrong email accepted';
  exception when insufficient_privilege then
    get stacked diagnostics v_msg = message_text;
    if v_msg not like '%different email%' then raise exception 'FAILED: wrong-email message (got %)', v_msg; end if;
    checks := checks + 1;
  end;

  -- Expired (stranger's own invite).
  begin
    perform public.accept_invitation(v_expired_token);
    raise exception 'FAILED: expired invite accepted';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'Invitation expired' then raise exception 'FAILED: expired message (got %)', v_msg; end if;
    checks := checks + 1;
  end;

  -- Unknown token.
  begin
    perform public.accept_invitation(repeat('0', 64));
    raise exception 'FAILED: unknown token accepted';
  exception when no_data_found then checks := checks + 1;
  end;

  -- Right person (email differs only in case).
  perform set_config('request.jwt.claims', json_build_object('sub', invitee_id, 'role', 'authenticated')::text, true);
  v_result := public.accept_invitation(v_token);
  if v_result is distinct from v_org then raise exception 'FAILED: accept returns org id'; end if;
  select role into v_role from public.org_members where org_id = v_org and user_id = invitee_id;
  if v_role is distinct from 'recruiter' then raise exception 'FAILED: invitee joins with invited role (got %)', v_role; end if;
  checks := checks + 1;

  -- Accepting twice is harmless.
  if public.accept_invitation(v_token) is distinct from v_org then raise exception 'FAILED: re-accept is idempotent'; end if;
  checks := checks + 1;

  -- A recruiter can't invite.
  begin
    insert into public.org_invitations (org_id, email, invited_by) values (v_org, 'z@test.invalid', invitee_id);
    raise exception 'FAILED: recruiter insert should be rejected';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  -- Someone else can't reuse the link.
  perform set_config('request.jwt.claims', json_build_object('sub', stranger_id, 'role', 'authenticated')::text, true);
  begin
    perform public.accept_invitation(v_token);
    raise exception 'FAILED: used invite accepted by someone else';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'Invitation already used' then raise exception 'FAILED: used message (got %)', v_msg; end if;
    checks := checks + 1;
  end;

  -- Signed out.
  perform set_config('request.jwt.claims', '{}', true);
  begin
    perform public.accept_invitation(v_token);
    raise exception 'FAILED: anonymous accept';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  reset role;

  -- ---- Grants -----------------------------------------------------------------
  if has_function_privilege('anon', 'public.accept_invitation(text)', 'execute') then
    raise exception 'FAILED: anon can execute accept_invitation';
  end if;
  if has_function_privilege('anon', 'public.create_organization(text, text)', 'execute') then
    raise exception 'FAILED: anon can execute create_organization';
  end if;
  -- Part of the production project's setup, so branches and local databases don't have it.
  if to_regprocedure('public.rls_auto_enable()') is not null
     and (has_function_privilege('anon', to_regprocedure('public.rls_auto_enable()'), 'execute')
       or has_function_privilege('authenticated', to_regprocedure('public.rls_auto_enable()'), 'execute')) then
    raise exception 'FAILED: rls_auto_enable is callable over the API';
  end if;
  if has_table_privilege('anon', 'public.marketing_leads', 'select')
     or has_table_privilege('authenticated', 'public.marketing_leads', 'insert') then
    raise exception 'FAILED: marketing_leads is reachable over the API';
  end if;
  checks := checks + 1;

  raise exception 'ALL PASSED (% checks)', checks;
end $$;
