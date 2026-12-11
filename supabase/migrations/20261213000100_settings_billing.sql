-- Settings and Stripe billing.
--
-- 1. Admins can only edit safe workspace columns (name, branding, settings).
--    Before this, the update policy let any admin set `plan`, `slug` or
--    `custom_domain` straight through the API.
-- 2. billing_accounts: the workspace's Stripe customer and subscription, written
--    only by the server (webhook / service role). Admins can read it.
-- 3. stripe_events: webhook idempotency and an audit log of risk events.
-- 4. Plan limits enforced in the database: the free plan allows 1 open job and
--    3 seats (members + pending invitations).
-- 5. leave_organization(): members leave a workspace; owners can't.

-- ---------------------------------------------------------------------------
-- 1. Column-level update rights on organizations
-- ---------------------------------------------------------------------------
alter table public.organizations add column if not exists settings jsonb not null default '{}'::jsonb;

revoke insert, update, delete on public.organizations from anon, authenticated;
grant update (name, branding, settings) on public.organizations to authenticated;

alter table public.organizations
  add constraint organizations_plan_check check (plan in ('free', 'growth', 'enterprise'));

-- ---------------------------------------------------------------------------
-- 2. Billing accounts
-- ---------------------------------------------------------------------------
create table public.billing_accounts (
  org_id uuid primary key references public.organizations (id) on delete cascade,
  stripe_customer_id text not null unique,
  stripe_subscription_id text unique,
  status text,
  price_id text,
  billing_interval text check (billing_interval in ('month', 'year')),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  trial_end timestamptz,
  has_subscribed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.billing_accounts enable row level security;
revoke all on public.billing_accounts from anon, authenticated;
grant select on public.billing_accounts to authenticated;

create policy "Admins can view billing"
  on public.billing_accounts for select to authenticated
  using ((select private.is_org_admin(org_id)));

create trigger set_updated_at before update on public.billing_accounts
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Webhook events (service role only)
-- ---------------------------------------------------------------------------
create table public.stripe_events (
  id text primary key,
  type text not null,
  org_id uuid references public.organizations (id) on delete set null,
  summary jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now()
);
create index stripe_events_org_idx on public.stripe_events (org_id, received_at desc);

alter table public.stripe_events enable row level security;
revoke all on public.stripe_events from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Plan limits
-- ---------------------------------------------------------------------------
create function private.plan_limits(p_org uuid, out max_open_jobs integer, out max_seats integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case o.plan when 'free' then 1 end,
    case o.plan when 'free' then 3 end
  from public.organizations o
  where o.id = p_org;
$$;

create function private.enforce_open_job_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max integer;
begin
  if new.status <> 'open' or (tg_op = 'UPDATE' and old.status = 'open') then
    return new;
  end if;
  select max_open_jobs into v_max from private.plan_limits(new.org_id);
  if v_max is not null and (
    select count(*) from public.jobs j where j.org_id = new.org_id and j.status = 'open' and j.id <> new.id
  ) >= v_max then
    raise exception 'Your plan allows % open job%', v_max, case when v_max = 1 then '' else 's' end
      using errcode = '53400', hint = 'upgrade';
  end if;
  return new;
end;
$$;

create trigger enforce_open_job_limit
before insert or update of status on public.jobs
for each row execute function private.enforce_open_job_limit();

create function private.seats_used(p_org uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*) from public.org_members m where m.org_id = p_org)::integer
       + (select count(*) from public.org_invitations i
          where i.org_id = p_org and i.accepted_at is null and i.expires_at > now())::integer;
$$;

-- Invitations reserve a seat; accepting one turns the reservation into a member.
create function private.enforce_seat_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max integer;
  v_used integer;
begin
  select max_seats into v_max from private.plan_limits(new.org_id);
  if v_max is null then
    return new;
  end if;
  v_used := private.seats_used(new.org_id);
  if tg_table_name = 'org_members' then
    -- The invitation being accepted already holds this seat.
    v_used := v_used - (
      select count(*) from public.org_invitations i
      join auth.users u on lower(u.email) = lower(i.email)
      where i.org_id = new.org_id and u.id = new.user_id and i.accepted_at is null and i.expires_at > now()
    )::integer;
  end if;
  if v_used >= v_max then
    raise exception 'Your plan allows % seats', v_max using errcode = '53400', hint = 'upgrade';
  end if;
  return new;
end;
$$;

create trigger enforce_seat_limit before insert on public.org_invitations
  for each row execute function private.enforce_seat_limit();
create trigger enforce_seat_limit before insert on public.org_members
  for each row execute function private.enforce_seat_limit();

revoke all on function private.plan_limits(uuid) from public, anon, authenticated;
revoke all on function private.enforce_open_job_limit() from public, anon, authenticated;
revoke all on function private.seats_used(uuid) from public, anon, authenticated;
revoke all on function private.enforce_seat_limit() from public, anon, authenticated;

-- Usage for the billing page (members of the org only).
create function public.org_usage(p_org uuid)
returns table (open_jobs integer, seats_used integer, max_open_jobs integer, max_seats integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from public.jobs j where j.org_id = p_org and j.status = 'open')::integer,
    private.seats_used(p_org),
    l.max_open_jobs,
    l.max_seats
  from private.plan_limits(p_org) l
  where p_org in (select private.member_org_ids());
$$;

revoke all on function public.org_usage(uuid) from public, anon;
grant execute on function public.org_usage(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Leaving a workspace
-- ---------------------------------------------------------------------------
create function public.leave_organization(p_org uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- RLS: members may delete their own membership, never the owner's.
  delete from public.org_members m where m.org_id = p_org and m.user_id = (select auth.uid()) and m.role <> 'owner';
  if not found then
    raise exception 'Owners can''t leave their workspace' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.leave_organization(uuid) from public, anon;
grant execute on function public.leave_organization(uuid) to authenticated;
