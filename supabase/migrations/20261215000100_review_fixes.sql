-- Fixes from the branch review.
--
-- 1. Plan-limit triggers serialize per workspace (advisory lock), so two
--    concurrent requests can't both slip under a limit.
-- 2. The seat trigger ignores inserts for people who are already members (the
--    insert is a no-op ON CONFLICT), so re-accepting an invite never trips it.
-- 3. replace_invitations(): swap a workspace's open invitations for the given
--    emails in one transaction, so a failed insert never loses the old links.
--    Refuses emails that already belong to members.
-- 4. leave_organization() tells non-members apart from owners.
-- 5. apply_billing_sync(): store a Stripe sync atomically and only if it was
--    fetched after the one already stored, so out-of-order syncs can't regress
--    billing state.

-- ---------------------------------------------------------------------------
-- 1 & 2. Plan-limit triggers
-- ---------------------------------------------------------------------------
create or replace function private.enforce_open_job_limit()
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
  if v_max is null then
    return new;
  end if;
  -- One writer per workspace at a time; released at commit.
  perform pg_advisory_xact_lock(hashtextextended('wexley.jobs.' || new.org_id::text, 0));
  if (
    select count(*) from public.jobs j where j.org_id = new.org_id and j.status = 'open' and j.id <> new.id
  ) >= v_max then
    raise exception 'Your plan allows % open job%', v_max, case when v_max = 1 then '' else 's' end
      using errcode = '53400', hint = 'upgrade';
  end if;
  return new;
end;
$$;

create or replace function private.enforce_seat_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max integer;
  v_used integer;
begin
  -- Already a member: the insert does nothing (ON CONFLICT), so no new seat.
  if tg_table_name = 'org_members' and exists (
    select 1 from public.org_members m where m.org_id = new.org_id and m.user_id = new.user_id
  ) then
    return new;
  end if;
  select max_seats into v_max from private.plan_limits(new.org_id);
  if v_max is null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wexley.seats.' || new.org_id::text, 0));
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

revoke all on function private.enforce_open_job_limit() from public, anon, authenticated;
revoke all on function private.enforce_seat_limit() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Replace invitations atomically (runs as the caller: RLS applies)
-- ---------------------------------------------------------------------------
create function public.replace_invitations(p_org uuid, p_invites jsonb)
returns table (email text, role public.org_role, token text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_emails text[];
  v_member text;
begin
  if jsonb_typeof(p_invites) <> 'array' or jsonb_array_length(p_invites) = 0 then
    raise exception 'No invitations given' using errcode = '22023';
  end if;
  select array_agg(lower(trim(x ->> 'email'))) into v_emails from jsonb_array_elements(p_invites) x;

  -- People already in the workspace don't need an invitation.
  select d.email into v_member
  from public.org_directory(p_org) d
  where lower(d.email) = any (v_emails)
  limit 1;
  if v_member is not null then
    raise exception 'Already a member' using errcode = '23505', hint = 'member', detail = lower(v_member);
  end if;

  delete from public.org_invitations i
  where i.org_id = p_org and i.accepted_at is null and lower(i.email) = any (v_emails);

  return query
  insert into public.org_invitations (org_id, email, role, invited_by)
  select p_org, lower(trim(x ->> 'email')), (x ->> 'role')::public.org_role, (select auth.uid())
  from jsonb_array_elements(p_invites) x
  returning org_invitations.email, org_invitations.role, org_invitations.token;
end;
$$;

revoke all on function public.replace_invitations(uuid, jsonb) from public, anon;
grant execute on function public.replace_invitations(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Leaving a workspace
-- ---------------------------------------------------------------------------
create or replace function public.leave_organization(p_org uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_role public.org_role;
begin
  select m.role into v_role from public.org_members m where m.org_id = p_org and m.user_id = (select auth.uid());
  if not found then
    raise exception 'Not a member of this workspace' using errcode = 'P0002';
  end if;
  if v_role = 'owner' then
    raise exception 'Owners can''t leave their workspace' using errcode = '42501';
  end if;
  -- RLS: members may delete their own membership, never the owner's.
  delete from public.org_members m where m.org_id = p_org and m.user_id = (select auth.uid()) and m.role <> 'owner';
end;
$$;

revoke all on function public.leave_organization(uuid) from public, anon;
grant execute on function public.leave_organization(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Ordered billing syncs (service role only)
-- ---------------------------------------------------------------------------
alter table public.billing_accounts add column synced_at timestamptz;

create function public.apply_billing_sync(p_customer text, p_fetched_at timestamptz, p_account jsonb, p_plan text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_synced timestamptz;
begin
  select b.org_id, b.synced_at into v_org, v_synced
  from public.billing_accounts b
  where b.stripe_customer_id = p_customer
  for update;
  if not found then
    return null;
  end if;
  -- A sync that read Stripe before the stored one is older news: skip it.
  if v_synced is not null and v_synced > p_fetched_at then
    return v_org;
  end if;

  update public.billing_accounts set
    stripe_subscription_id = p_account ->> 'stripe_subscription_id',
    status = p_account ->> 'status',
    price_id = p_account ->> 'price_id',
    billing_interval = p_account ->> 'billing_interval',
    current_period_end = (p_account ->> 'current_period_end')::timestamptz,
    cancel_at_period_end = coalesce((p_account ->> 'cancel_at_period_end')::boolean, false),
    trial_end = (p_account ->> 'trial_end')::timestamptz,
    has_subscribed = has_subscribed or coalesce((p_account ->> 'has_subscribed')::boolean, false),
    synced_at = p_fetched_at
  where org_id = v_org;

  -- Enterprise is set by hand under a contract; Stripe never changes it.
  update public.organizations set plan = p_plan where id = v_org and plan <> 'enterprise';

  return v_org;
end;
$$;

revoke all on function public.apply_billing_sync(text, timestamptz, jsonb, text) from public, anon, authenticated;
grant execute on function public.apply_billing_sync(text, timestamptz, jsonb, text) to service_role;
