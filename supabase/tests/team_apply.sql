-- Database tests for is_org_member_email (migration 20261219000100_team_cannot_apply).
-- Same harness as the other files: one DO block that always raises, so
-- everything rolls back. Success:  ERROR: ALL PASSED (n checks)

do $$
declare
  owner_a uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  org_a uuid;
  checks int := 0;
begin
  insert into auth.users (id, email, aud, role) values
    (owner_a, 'Sam-' || owner_a || '@Acme.test', 'authenticated', 'authenticated'),
    (owner_b, 'b-' || owner_b || '@test.invalid', 'authenticated', 'authenticated');
  insert into public.organizations (name, slug) values ('A', 'team-a-' || left(replace(owner_a::text, '-', ''), 12)) returning id into org_a;
  insert into public.org_members (org_id, user_id, role) values (org_a, owner_a, 'owner');

  -- Members match case-insensitively, with stray spaces.
  if not public.is_org_member_email(org_a, '  sam-' || owner_a || '@acme.TEST ') then
    raise exception 'FAILED: member email not matched';
  end if;
  checks := checks + 1;

  -- Someone with an account who isn't on this team, and a stranger, don't match.
  if public.is_org_member_email(org_a, 'b-' || owner_b || '@test.invalid')
     or public.is_org_member_email(org_a, 'ada@example.com') then
    raise exception 'FAILED: non-member matched';
  end if;
  checks := checks + 1;

  -- Only the service role can ask.
  if has_function_privilege('anon', 'public.is_org_member_email(uuid, text)', 'execute')
     or has_function_privilege('authenticated', 'public.is_org_member_email(uuid, text)', 'execute')
     or not has_function_privilege('service_role', 'public.is_org_member_email(uuid, text)', 'execute') then
    raise exception 'FAILED: grants';
  end if;
  checks := checks + 1;

  raise exception 'ALL PASSED (% checks)', checks;
end $$;
