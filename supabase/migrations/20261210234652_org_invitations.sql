-- Team invitations: owners and admins invite teammates by email during
-- onboarding (and later from settings). The invitee opens /invite/{token},
-- signs in or signs up with the invited email, and accepts.

create table public.org_invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (char_length(email) between 3 and 320),
  role public.org_role not null default 'recruiter' check (role <> 'owner'),
  -- 32 random bytes, hex encoded: unguessable, and safe to put in a URL.
  token text not null unique default encode(extensions.gen_random_bytes(32), 'hex'),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null
);

-- One open invitation per email per org.
create unique index org_invitations_open_email_idx
  on public.org_invitations (org_id, lower(email))
  where accepted_at is null;
create index org_invitations_invited_by_idx on public.org_invitations (invited_by);
create index org_invitations_accepted_by_idx on public.org_invitations (accepted_by);

alter table public.org_invitations enable row level security;

create policy "Admins can view invitations"
  on public.org_invitations for select to authenticated
  using ((select private.is_org_admin(org_id)));

create policy "Admins can create invitations"
  on public.org_invitations for insert to authenticated
  with check ((select private.is_org_admin(org_id)) and invited_by = (select auth.uid()));

create policy "Admins can revoke invitations"
  on public.org_invitations for delete to authenticated
  using ((select private.is_org_admin(org_id)));

-- ---------------------------------------------------------------------------
-- accept_invitation: join the org if the signed-in user's email matches.
-- ---------------------------------------------------------------------------
create function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_email text;
  v_invite public.org_invitations;
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select u.email into v_email from auth.users u where u.id = v_user;

  select * into v_invite
  from public.org_invitations i
  where i.token = p_token
  for update;

  if not found then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;
  if v_invite.accepted_at is not null then
    -- Accepting twice is harmless for the person it was meant for.
    if v_invite.accepted_by = v_user then
      return v_invite.org_id;
    end if;
    raise exception 'Invitation already used' using errcode = 'P0001';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'Invitation expired' using errcode = 'P0001';
  end if;
  if lower(v_invite.email) <> lower(coalesce(v_email, '')) then
    raise exception 'Invitation is for a different email' using errcode = '42501';
  end if;

  insert into public.org_members (org_id, user_id, role)
  values (v_invite.org_id, v_user, v_invite.role)
  on conflict (org_id, user_id) do nothing;

  update public.org_invitations
  set accepted_at = now(), accepted_by = v_user
  where id = v_invite.id;

  return v_invite.org_id;
end;
$$;

revoke all on function public.accept_invitation(text) from public, anon;
grant execute on function public.accept_invitation(text) to authenticated;
