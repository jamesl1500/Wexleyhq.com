-- Hiring team members can't apply to their own company's jobs.
--
-- The apply API calls this (as the service role) with the email on the application,
-- alongside its check of the signed-in user's memberships, so a teammate who applies
-- signed out with their work email is caught too.

create function public.is_org_member_email(p_org uuid, p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.org_members m
    join auth.users u on u.id = m.user_id
    where m.org_id = p_org
      and lower(u.email) = lower(trim(p_email))
  );
$$;

-- Service role only: anyone else could use it to test whether an email works somewhere.
revoke all on function public.is_org_member_email(uuid, text) from public, anon, authenticated;
grant execute on function public.is_org_member_email(uuid, text) to service_role;
