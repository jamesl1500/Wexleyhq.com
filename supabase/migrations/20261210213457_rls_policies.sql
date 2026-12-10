-- Row Level Security for every public table.
--
-- Access model
--   staff roles (owner, admin, recruiter, hiring_manager): full read of org data,
--     write on jobs/candidates/applications.
--   interviewer: sees only applications they are assigned to through an interview.
--   anon: no direct table access. Public careers pages and the apply flow go
--     through server routes that use the secret key and select explicit columns.

-- ---------------------------------------------------------------------------
-- Helper functions (private schema is not exposed through the Data API)
-- ---------------------------------------------------------------------------
create function private.org_role(p_org uuid)
returns public.org_role
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.org_members m
  where m.org_id = p_org
    and m.user_id = (select auth.uid());
$$;

create function private.is_org_member(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.org_role(p_org) is not null;
$$;

create function private.is_org_staff(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.org_role(p_org) in ('owner', 'admin', 'recruiter', 'hiring_manager'), false);
$$;

create function private.is_org_admin(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.org_role(p_org) in ('owner', 'admin'), false);
$$;

create function private.can_manage_jobs(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.org_role(p_org) in ('owner', 'admin', 'recruiter'), false);
$$;

create function private.is_assigned_interviewer(p_application uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.interviews i
    where i.application_id = p_application
      and (select auth.uid()) = any (i.interviewer_ids)
  );
$$;

create function private.can_view_application(p_org uuid, p_application uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_org_staff(p_org)
      or (private.is_org_member(p_org) and private.is_assigned_interviewer(p_application));
$$;

create function private.can_view_candidate(p_org uuid, p_candidate uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_org_staff(p_org)
      or exists (
        select 1
        from public.applications a
        join public.interviews i on i.application_id = a.id
        where a.candidate_id = p_candidate
          and a.org_id = p_org
          and (select auth.uid()) = any (i.interviewer_ids)
      );
$$;

grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.organizations      enable row level security;
alter table public.profiles           enable row level security;
alter table public.org_members        enable row level security;
alter table public.jobs               enable row level security;
alter table public.pipeline_stages    enable row level security;
alter table public.candidates         enable row level security;
alter table public.resumes            enable row level security;
alter table public.applications       enable row level security;
alter table public.application_events enable row level security;
alter table public.notes              enable row level security;
alter table public.interviews         enable row level security;
alter table public.scorecards         enable row level security;

-- ---------------------------------------------------------------------------
-- organizations
-- ---------------------------------------------------------------------------
create policy "Members can view their orgs"
  on public.organizations for select to authenticated
  using ((select private.is_org_member(id)));

create policy "Admins can update their org"
  on public.organizations for update to authenticated
  using ((select private.is_org_admin(id)))
  with check ((select private.is_org_admin(id)));
-- Inserts go through public.create_organization(); deletes are not exposed.

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy "Users can view own profile and teammates"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1
      from public.org_members mine
      join public.org_members theirs on theirs.org_id = mine.org_id
      where mine.user_id = (select auth.uid())
        and theirs.user_id = profiles.id
    )
  );

create policy "Users can update own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- org_members
-- ---------------------------------------------------------------------------
create policy "Members can view org membership"
  on public.org_members for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy "Admins can add members"
  on public.org_members for insert to authenticated
  with check ((select private.is_org_admin(org_id)) and role <> 'owner');

create policy "Admins can change member roles"
  on public.org_members for update to authenticated
  using ((select private.is_org_admin(org_id)) and role <> 'owner')
  with check ((select private.is_org_admin(org_id)) and role <> 'owner');

create policy "Admins can remove members, members can leave"
  on public.org_members for delete to authenticated
  using (
    role <> 'owner'
    and ((select private.is_org_admin(org_id)) or user_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- jobs & pipeline_stages
-- ---------------------------------------------------------------------------
create policy "Members can view jobs"
  on public.jobs for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy "Recruiters can create jobs"
  on public.jobs for insert to authenticated
  with check ((select private.can_manage_jobs(org_id)) and created_by = (select auth.uid()));

create policy "Recruiters can update jobs"
  on public.jobs for update to authenticated
  using ((select private.can_manage_jobs(org_id)))
  with check ((select private.can_manage_jobs(org_id)));

create policy "Admins can delete jobs"
  on public.jobs for delete to authenticated
  using ((select private.is_org_admin(org_id)));

create policy "Members can view stages"
  on public.pipeline_stages for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy "Recruiters can create stages"
  on public.pipeline_stages for insert to authenticated
  with check ((select private.can_manage_jobs(org_id)));

create policy "Recruiters can update stages"
  on public.pipeline_stages for update to authenticated
  using ((select private.can_manage_jobs(org_id)))
  with check ((select private.can_manage_jobs(org_id)));

create policy "Recruiters can delete stages"
  on public.pipeline_stages for delete to authenticated
  using ((select private.can_manage_jobs(org_id)));

-- ---------------------------------------------------------------------------
-- candidates & resumes
-- ---------------------------------------------------------------------------
create policy "Staff and assigned interviewers can view candidates"
  on public.candidates for select to authenticated
  using ((select private.can_view_candidate(org_id, id)));

create policy "Staff can create candidates"
  on public.candidates for insert to authenticated
  with check ((select private.is_org_staff(org_id)));

create policy "Staff can update candidates"
  on public.candidates for update to authenticated
  using ((select private.is_org_staff(org_id)))
  with check ((select private.is_org_staff(org_id)));

create policy "Admins can delete candidates"
  on public.candidates for delete to authenticated
  using ((select private.is_org_admin(org_id)));

create policy "Staff and assigned interviewers can view resumes"
  on public.resumes for select to authenticated
  using (candidate_id is not null and (select private.can_view_candidate(org_id, candidate_id)));
-- Resume rows are written only by server routes (secret key).

-- ---------------------------------------------------------------------------
-- applications, events, notes
-- ---------------------------------------------------------------------------
create policy "Staff and assigned interviewers can view applications"
  on public.applications for select to authenticated
  using ((select private.can_view_application(org_id, id)));

create policy "Staff can create applications"
  on public.applications for insert to authenticated
  with check ((select private.is_org_staff(org_id)));

create policy "Staff can update applications"
  on public.applications for update to authenticated
  using ((select private.is_org_staff(org_id)))
  with check ((select private.is_org_staff(org_id)));

create policy "Admins can delete applications"
  on public.applications for delete to authenticated
  using ((select private.is_org_admin(org_id)));

create policy "Viewers can read application events"
  on public.application_events for select to authenticated
  using ((select private.can_view_application(org_id, application_id)));

create policy "Viewers can log events as themselves"
  on public.application_events for insert to authenticated
  with check (
    actor_id = (select auth.uid())
    and (select private.can_view_application(org_id, application_id))
  );
-- No update/delete policies: the audit trail is append-only.

create policy "Viewers can read notes"
  on public.notes for select to authenticated
  using ((select private.can_view_application(org_id, application_id)));

create policy "Viewers can write notes as themselves"
  on public.notes for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (select private.can_view_application(org_id, application_id))
  );

create policy "Authors can edit their notes"
  on public.notes for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

create policy "Authors and admins can delete notes"
  on public.notes for delete to authenticated
  using (author_id = (select auth.uid()) or (select private.is_org_admin(org_id)));

-- ---------------------------------------------------------------------------
-- interviews & scorecards
-- ---------------------------------------------------------------------------
create policy "Staff and assigned interviewers can view interviews"
  on public.interviews for select to authenticated
  using (
    (select private.is_org_staff(org_id))
    or (select auth.uid()) = any (interviewer_ids)
  );

create policy "Staff can schedule interviews"
  on public.interviews for insert to authenticated
  with check ((select private.is_org_staff(org_id)) and created_by = (select auth.uid()));

create policy "Staff can update interviews"
  on public.interviews for update to authenticated
  using ((select private.is_org_staff(org_id)))
  with check ((select private.is_org_staff(org_id)));

create policy "Staff can cancel interviews"
  on public.interviews for delete to authenticated
  using ((select private.is_org_staff(org_id)));

create policy "Staff see all scorecards, interviewers see their own"
  on public.scorecards for select to authenticated
  using ((select private.is_org_staff(org_id)) or author_id = (select auth.uid()));

create policy "Assigned interviewers can create their scorecard"
  on public.scorecards for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.interviews i
      where i.id = interview_id
        and i.org_id = scorecards.org_id
        and (select auth.uid()) = any (i.interviewer_ids)
    )
  );

create policy "Authors can edit their scorecard"
  on public.scorecards for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- RPC: create an organization and make the caller its owner
-- ---------------------------------------------------------------------------
create function public.create_organization(p_name text, p_slug text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org_id uuid;
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  insert into public.organizations (name, slug)
  values (p_name, lower(p_slug))
  returning id into v_org_id;

  insert into public.org_members (org_id, user_id, role)
  values (v_org_id, v_user, 'owner');

  return v_org_id;
end;
$$;

revoke all on function public.create_organization(text, text) from public, anon;
grant execute on function public.create_organization(text, text) to authenticated;
