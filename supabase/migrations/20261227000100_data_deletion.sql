-- Deleting personal data: a candidate, a workspace, or your own account.
--
-- 1. Notes and scorecards outlive their author. They're the company's records,
--    so deleting an account clears the name instead of the rows.
-- 2. private.file_deletions: storage files to remove. Filled by triggers in the
--    same transaction as the row they belong to, whatever deleted it, and
--    emptied by the app (right away) and the daily cleanup job (retries).
-- 3. delete_candidate: admins, everything the workspace holds on one person.
-- 4. delete_organization: the owner, through the server only, because the
--    server has to cancel the Stripe subscription first.
-- 5. delete_account: yourself, unless you still own a workspace.
-- 6. portal_request_deletion: candidates ask a company to delete their data.
--    The company decides, since it may have to keep hiring records.

-- ---------------------------------------------------------------------------
-- 1. Notes and scorecards keep going without their author
-- ---------------------------------------------------------------------------
alter table public.notes alter column author_id drop not null;
alter table public.notes drop constraint notes_author_id_fkey;
alter table public.notes
  add constraint notes_author_id_fkey foreign key (author_id) references auth.users (id) on delete set null;

alter table public.scorecards alter column author_id drop not null;
alter table public.scorecards drop constraint scorecards_author_id_fkey;
alter table public.scorecards
  add constraint scorecards_author_id_fkey foreign key (author_id) references auth.users (id) on delete set null;

-- ---------------------------------------------------------------------------
-- 2. Files to remove from storage
-- ---------------------------------------------------------------------------
create table private.file_deletions (
  id bigint generated always as identity primary key,
  bucket text not null,
  path text not null,
  created_at timestamptz not null default now(),
  unique (bucket, path)
);
alter table private.file_deletions enable row level security;
revoke all on private.file_deletions from public, anon, authenticated;

create function private.queue_resume_file()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.file_deletions (bucket, path) values ('resumes', old.storage_path) on conflict do nothing;
  return null;
end;
$$;
revoke all on function private.queue_resume_file() from public, anon, authenticated;

create trigger queue_resume_file after delete on public.resumes
  for each row execute function private.queue_resume_file();

-- branding is admin-writable, so only paths in the workspace's own folder count.
create function private.queue_branding_files()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.file_deletions (bucket, path)
  select 'org-branding', p.path
  from (values (old.branding ->> 'logo_path'), (old.branding ->> 'cover_path')) as p(path)
  where p.path like old.id::text || '/%'
  on conflict do nothing;
  return null;
end;
$$;
revoke all on function private.queue_branding_files() from public, anon, authenticated;

create trigger queue_branding_files after delete on public.organizations
  for each row execute function private.queue_branding_files();

create function public.pending_file_deletions(p_limit integer default 200)
returns table (id bigint, bucket text, path text)
language sql
stable
security definer
set search_path = ''
as $$
  select f.id, f.bucket, f.path
  from private.file_deletions f
  order by f.id
  limit least(greatest(p_limit, 1), 1000);
$$;

create function public.finish_file_deletions(p_ids bigint[])
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.file_deletions f where f.id = any (p_ids);
$$;

revoke all on function public.pending_file_deletions(integer) from public, anon, authenticated;
revoke all on function public.finish_file_deletions(bigint[]) from public, anon, authenticated;
grant execute on function public.pending_file_deletions(integer) to service_role;
grant execute on function public.finish_file_deletions(bigint[]) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Delete a candidate
-- ---------------------------------------------------------------------------
-- Cascades to their applications, answers, resumes, notes, interviews,
-- scorecards, self-identification answers and history in this workspace.
-- Emails don't all link to an application, so they're found by address and by
-- the application or interview id in their key ("application.new:<id>:<member>").
create function public.delete_candidate(p_org uuid, p_candidate uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  if (select auth.uid()) is null or not coalesce(private.is_org_admin(p_org), false) then
    raise exception 'Only admins can delete candidates' using errcode = '42501';
  end if;

  select c.email into v_email
  from public.candidates c
  where c.id = p_candidate and c.org_id = p_org
  for update;
  if not found then
    raise exception 'Candidate not found' using errcode = 'P0002';
  end if;

  delete from public.email_outbox o
  where o.org_id = p_org
    and (
      o.to_email = v_email
      or split_part(o.idempotency_key, ':', 2) in (
        select a.id::text from public.applications a where a.candidate_id = p_candidate
        union all
        select i.id::text from public.interviews i
          join public.applications a on a.id = i.application_id where a.candidate_id = p_candidate
        union all
        -- Cancelled interviews are gone, but their events still name them.
        select e.payload ->> 'interview_id' from public.application_events e
          join public.applications a on a.id = e.application_id
          where a.candidate_id = p_candidate and e.payload ? 'interview_id'
      )
    );

  delete from public.candidates c where c.id = p_candidate and c.org_id = p_org;
end;
$$;
revoke all on function public.delete_candidate(uuid, uuid) from public, anon;
grant execute on function public.delete_candidate(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Delete a workspace (service role only)
-- ---------------------------------------------------------------------------
create function public.delete_organization(p_org uuid, p_owner uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.org_members m where m.org_id = p_org and m.user_id = p_owner and m.role = 'owner'
  ) then
    raise exception 'Only the owner can delete a workspace' using errcode = '42501';
  end if;
  delete from public.organizations o where o.id = p_org;
end;
$$;
revoke all on function public.delete_organization(uuid, uuid) from public, anon, authenticated;
grant execute on function public.delete_organization(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 5. Delete your own account
-- ---------------------------------------------------------------------------
-- Cascades to the profile, memberships, saved views, sign-in methods and
-- sessions. Works for staff and for candidates' portal accounts; what a
-- candidate sent to a company stays with that company.
create function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if exists (select 1 from public.org_members m where m.user_id = v_user and m.role = 'owner') then
    raise exception 'Delete the workspaces you own first' using errcode = '55000', hint = 'owns_workspace';
  end if;
  -- The invitations they joined with hold their email address.
  delete from public.org_invitations i where i.accepted_by = v_user;
  delete from auth.users u where u.id = v_user;
end;
$$;
revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Candidates ask for their data to be deleted
-- ---------------------------------------------------------------------------
alter table public.candidates add column deletion_requested_at timestamptz;

-- Covers everything the company holds on them, not just this application.
-- Returns whether this is a new request (so the admins are emailed once).
create function public.portal_request_deletion(p_application uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := private.portal_email();
  v_row record;
begin
  if v_email is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select c.id, c.org_id, c.deletion_requested_at into v_row
  from public.applications a
  join public.candidates c on c.id = a.candidate_id and c.org_id = a.org_id
  where a.id = p_application and c.email = v_email
  for update of c;
  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
  if v_row.deletion_requested_at is not null then
    return false;
  end if;

  update public.candidates c set deletion_requested_at = now() where c.id = v_row.id;
  insert into public.application_events (org_id, application_id, actor_id, type, payload)
  values (v_row.org_id, p_application, null, 'candidate.deletion_requested', '{}'::jsonb);
  return true;
end;
$$;

create function public.portal_deletion_requested_at(p_application uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select c.deletion_requested_at
  from public.applications a
  join public.candidates c on c.id = a.candidate_id and c.org_id = a.org_id
  where a.id = p_application and c.email = private.portal_email();
$$;

revoke all on function public.portal_request_deletion(uuid) from public, anon;
revoke all on function public.portal_deletion_requested_at(uuid) from public, anon;
grant execute on function public.portal_request_deletion(uuid) to authenticated;
grant execute on function public.portal_deletion_requested_at(uuid) to authenticated;
