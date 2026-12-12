-- Plan features. Pricing lists three things Starter (free) doesn't include:
--   interviewer_role   the interviewer role with scoped access
--   scorecards         structured interview scorecards
--   question_autofill  autofill for custom application questions
-- The first two are enforced here; question autofill is enforced by the parse
-- route, which never sends a free workspace's questions to Claude.
-- Keep in step with planIncludes() in src/lib/billing/plans.ts.
--
-- Downgrading keeps what's already there: existing interviewers stay, and
-- submitted scorecards stay readable. Only new ones are refused.
-- Errors use errcode 53400 with hint 'plan_feature', so the app can tell them
-- apart from the job and seat limits (hint 'upgrade').

create function private.plan_includes(p_org uuid, p_feature text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_feature in ('interviewer_role', 'scorecards', 'question_autofill')
    and coalesce((select o.plan <> 'free' from public.organizations o where o.id = p_org), false);
$$;

revoke all on function private.plan_includes(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Interviewer role: new invitations, new members and role changes
-- ---------------------------------------------------------------------------
create function private.enforce_interviewer_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role <> 'interviewer' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.role = 'interviewer' then
    return new;
  end if;
  if private.plan_includes(new.org_id, 'interviewer_role') then
    return new;
  end if;
  if tg_table_name = 'org_members' and tg_op = 'INSERT' then
    -- Already a member: the insert does nothing (ON CONFLICT).
    if exists (select 1 from public.org_members m where m.org_id = new.org_id and m.user_id = new.user_id) then
      return new;
    end if;
    -- Accepting an interviewer invitation sent while the plan included the role.
    if exists (
      select 1 from public.org_invitations i
      join auth.users u on lower(u.email) = lower(i.email)
      where i.org_id = new.org_id and u.id = new.user_id and i.role = 'interviewer'
        and i.accepted_at is null and i.expires_at > now()
    ) then
      return new;
    end if;
  end if;
  raise exception 'The interviewer role isn''t included in your plan'
    using errcode = '53400', hint = 'plan_feature';
end;
$$;

revoke all on function private.enforce_interviewer_role() from public, anon, authenticated;

create trigger enforce_interviewer_role before insert on public.org_invitations
  for each row execute function private.enforce_interviewer_role();
create trigger enforce_interviewer_role before insert or update of role on public.org_members
  for each row execute function private.enforce_interviewer_role();

-- ---------------------------------------------------------------------------
-- Scorecards
-- ---------------------------------------------------------------------------
-- BEFORE INSERT also fires for an upsert that ends up updating, so on Starter
-- an existing scorecard can't be edited either. It stays readable.
create function private.enforce_scorecard_plan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.plan_includes(new.org_id, 'scorecards') then
    return new;
  end if;
  raise exception 'Scorecards aren''t included in your plan'
    using errcode = '53400', hint = 'plan_feature';
end;
$$;

revoke all on function private.enforce_scorecard_plan() from public, anon, authenticated;

create trigger enforce_scorecard_plan before insert on public.scorecards
  for each row execute function private.enforce_scorecard_plan();
