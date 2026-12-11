-- Fix 20261215000100: enforce_seat_limit() read new.user_id while running for
-- org_invitations, which has no such column (PL/pgSQL doesn't short-circuit
-- AND), so every invitation insert failed. Only look at user_id for members.

create or replace function private.enforce_seat_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max integer;
  v_used integer;
  v_user uuid;
begin
  if tg_table_name = 'org_members' then
    v_user := (to_jsonb(new) ->> 'user_id')::uuid;
    -- Already a member: the insert does nothing (ON CONFLICT), so no new seat.
    if exists (select 1 from public.org_members m where m.org_id = new.org_id and m.user_id = v_user) then
      return new;
    end if;
  end if;

  select max_seats into v_max from private.plan_limits(new.org_id);
  if v_max is null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wexley.seats.' || new.org_id::text, 0));
  v_used := private.seats_used(new.org_id);
  if v_user is not null then
    -- The invitation being accepted already holds this seat.
    v_used := v_used - (
      select count(*) from public.org_invitations i
      join auth.users u on lower(u.email) = lower(i.email)
      where i.org_id = new.org_id and u.id = v_user and i.accepted_at is null and i.expires_at > now()
    )::integer;
  end if;
  if v_used >= v_max then
    raise exception 'Your plan allows % seats', v_max using errcode = '53400', hint = 'upgrade';
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_seat_limit() from public, anon, authenticated;
