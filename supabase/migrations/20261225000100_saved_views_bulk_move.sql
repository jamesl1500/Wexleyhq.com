-- Saved views on the candidates list, and moving many candidates at once.
--
-- 1. saved_views: a named set of candidate-list filters. Personal, or shared
--    with the workspace's staff. Up to 30 per person per workspace.
-- 2. bulk_move_applications: move up to 200 candidates to a stage (on one
--    job's board) or a stage kind (across jobs), as the caller under RLS.
--    Rejections keep using reject_applications, which asks why.

-- ---------------------------------------------------------------------------
-- 1. Saved views
-- ---------------------------------------------------------------------------
create table public.saved_views (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  filters jsonb not null default '{}'::jsonb
    check (jsonb_typeof(filters) = 'object' and pg_column_size(filters) <= 2000),
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index saved_views_org_user_idx on public.saved_views (org_id, user_id);

alter table public.saved_views enable row level security;

create policy "Staff see their own and shared views"
on public.saved_views for select to authenticated
using (org_id in (select private.staff_org_ids()) and (user_id = (select auth.uid()) or shared));

create policy "Staff save their own views"
on public.saved_views for insert to authenticated
with check (org_id in (select private.staff_org_ids()) and user_id = (select auth.uid()));

create policy "Owners edit their views"
on public.saved_views for update to authenticated
using (user_id = (select auth.uid()))
with check (org_id in (select private.staff_org_ids()) and user_id = (select auth.uid()));

-- Admins can tidy up shared views; everyone can delete their own.
create policy "Owners and admins delete views"
on public.saved_views for delete to authenticated
using (user_id = (select auth.uid()) or (shared and (select private.is_org_admin(org_id))));

create function private.limit_saved_views()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.saved_views v where v.org_id = new.org_id and v.user_id = new.user_id) >= 30 then
    raise exception 'You can save up to 30 views' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke all on function private.limit_saved_views() from public, anon, authenticated;

create trigger limit_saved_views before insert on public.saved_views
  for each row execute function private.limit_saved_views();

-- ---------------------------------------------------------------------------
-- 2. Bulk move
-- ---------------------------------------------------------------------------
-- p_stage: an exact stage; only applications on that stage's job move.
-- p_kind: each application's job's first stage of that kind.
-- Applications already in the target, already in a stage of that kind (so
-- round 2 isn't sent back to round 1), or hidden by RLS are skipped.
-- Returns the ids that moved.
create function public.bulk_move_applications(
  p_applications uuid[],
  p_stage uuid default null,
  p_kind public.stage_kind default null
)
returns setof uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row record;
begin
  if coalesce(array_length(p_applications, 1), 0) > 200 then
    raise exception 'Move at most 200 at a time' using errcode = '22023';
  end if;
  if (p_stage is null) = (p_kind is null) then
    raise exception 'Give a stage or a stage kind' using errcode = '22023';
  end if;
  if p_kind = 'rejected'
     or (p_stage is not null and exists (select 1 from public.pipeline_stages s where s.id = p_stage and s.kind = 'rejected')) then
    raise exception 'Use reject_applications to reject' using errcode = '22023';
  end if;

  for v_row in
    select a.id, t.id as target
    from public.applications a
    join public.pipeline_stages cur on cur.id = a.stage_id
    join lateral (
      select s.id from public.pipeline_stages s
      where s.job_id = a.job_id
        and (s.id = p_stage or (p_stage is null and s.kind = p_kind))
      order by s.position
      limit 1
    ) t on true
    where a.id = any (p_applications) and a.stage_id <> t.id
      and (p_kind is null or cur.kind <> p_kind)
  loop
    perform public.move_application(v_row.id, v_row.target);
    return next v_row.id;
  end loop;
end;
$$;

revoke all on function public.bulk_move_applications(uuid[], uuid, public.stage_kind) from public, anon;
grant execute on function public.bulk_move_applications(uuid[], uuid, public.stage_kind) to authenticated;
