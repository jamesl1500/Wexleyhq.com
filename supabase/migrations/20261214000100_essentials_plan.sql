-- Essentials: a paid plan for small businesses between Starter (free) and Growth.
--   free        1 open job,   3 seats
--   essentials  5 open jobs, 10 seats
--   growth, enterprise: unlimited
-- Keep in step with PLANS in src/lib/billing/plans.ts.

alter table public.organizations drop constraint organizations_plan_check;
alter table public.organizations
  add constraint organizations_plan_check check (plan in ('free', 'essentials', 'growth', 'enterprise'));

create or replace function private.plan_limits(p_org uuid, out max_open_jobs integer, out max_seats integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case o.plan when 'free' then 1 when 'essentials' then 5 end,
    case o.plan when 'free' then 3 when 'essentials' then 10 end
  from public.organizations o
  where o.id = p_org;
$$;

revoke all on function private.plan_limits(uuid) from public, anon, authenticated;
