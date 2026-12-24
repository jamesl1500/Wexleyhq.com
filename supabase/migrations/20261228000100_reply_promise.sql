-- Reply promises and the response record.
--
-- 1. jobs.reply_within_days: "you'll hear back within N days", shown on the posting.
-- 2. application_replies: when each applicant was promised a reply, and when the
--    first one reached them. A reply is an email that was actually sent about
--    their application: an interview invite or offered times, a rejection, or an
--    update from the team. Moving a card isn't a reply; nobody hears about it.
--    Triggers write this table and nobody else can, because the numbers are
--    published. Applications from before this migration have no row, so they
--    never count against anyone.
-- 3. portal_reply_promises(): the candidate's side.
-- 4. org_response_record(): the figures behind the careers page badge.

-- ---------------------------------------------------------------------------
-- 1. The promise
-- ---------------------------------------------------------------------------
-- At most 14, the window org_response_record() measures.
alter table public.jobs
  add column reply_within_days smallint check (reply_within_days between 1 and 14);

-- ---------------------------------------------------------------------------
-- 2. What was promised and what happened
-- ---------------------------------------------------------------------------
create table public.application_replies (
  application_id uuid primary key references public.applications (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  applied_at timestamptz not null,
  -- Fixed when they apply: editing the job later doesn't move it. Null: no promise.
  due_at timestamptz,
  first_reply_at timestamptz
);
create index application_replies_org_applied_idx on public.application_replies (org_id, applied_at);
create index application_replies_due_idx on public.application_replies (org_id, due_at)
  where first_reply_at is null and due_at is not null;

alter table public.application_replies enable row level security;
-- Older projects grant new tables to the API roles by default, so start from nothing.
revoke all on public.application_replies from public, anon, authenticated;
grant select on public.application_replies to authenticated;
grant select, insert, update, delete on public.application_replies to service_role;

create policy "staff read replies" on public.application_replies
  for select to authenticated
  using (org_id in (select private.staff_org_ids()));

create function private.start_reply_clock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.application_replies (application_id, org_id, applied_at, due_at)
  select
    new.id, new.org_id, new.created_at,
    -- The end of the day (UTC), so "by January 9" means the same in the email, the
    -- portal and the dashboard, and includes January 9.
    (date_trunc('day', new.created_at at time zone 'UTC') + make_interval(days => j.reply_within_days + 1)
      - interval '1 second') at time zone 'UTC'
  from public.jobs j
  where j.id = new.job_id;
  return new;
end;
$$;

revoke all on function private.start_reply_clock() from public, anon, authenticated;

create trigger start_reply_clock after insert on public.applications
  for each row execute function private.start_reply_clock();

-- Keep the templates in step with REPLY_TEMPLATES in src/lib/email/notify.ts.
create function private.record_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.application_replies r
  set first_reply_at = coalesce(new.sent_at, now())
  where r.application_id = new.application_id and r.first_reply_at is null;
  return new;
end;
$$;

revoke all on function private.record_reply() from public, anon, authenticated;

create trigger record_reply after update of status on public.email_outbox
  for each row when (
    new.status = 'sent' and old.status is distinct from 'sent'
    and new.application_id is not null
    and new.template in ('interview_scheduled_candidate', 'interview_slots_offered', 'application_rejected', 'application_update')
  )
  execute function private.record_reply();

-- ---------------------------------------------------------------------------
-- 3. Candidate portal
-- ---------------------------------------------------------------------------
-- Built only from emails that have gone out, so a rejection that's still
-- waiting to be sent doesn't show here.
create function public.portal_reply_promises()
returns table (application_id uuid, due_at timestamptz, first_reply_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.application_id, r.due_at, r.first_reply_at
  from public.candidates c
  join public.applications a on a.candidate_id = c.id and a.org_id = c.org_id
  join public.application_replies r on r.application_id = a.id
  where c.email = private.portal_email() and r.due_at is not null;
$$;

revoke all on function public.portal_reply_promises() from public, anon;
grant execute on function public.portal_reply_promises() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. The response record
-- ---------------------------------------------------------------------------
-- Everyone who applied in the 90 days ending 14 days ago, so each of them has
-- had the full 14 days to be answered. Counting newer applicants would flatter
-- the figure: the ones already answered would count and the rest wouldn't yet.
-- Jobs without a promise count too. People who withdrew before hearing back don't.
create function public.org_response_record(p_org uuid)
returns table (applicants bigint, replied bigint, median_days double precision)
language sql
stable
security invoker
set search_path = ''
as $$
  with cohort as (
    select
      r.first_reply_at - r.applied_at as took,
      coalesce(r.first_reply_at <= r.applied_at + interval '14 days', false) as in_time
    from public.application_replies r
    join public.applications a on a.id = r.application_id
    where r.org_id = p_org
      and r.applied_at >= now() - interval '104 days'
      and r.applied_at < now() - interval '14 days'
      and (a.withdrawn_at is null or r.first_reply_at is not null)
  )
  select
    count(*),
    count(*) filter (where in_time),
    percentile_cont(0.5) within group (order by extract(epoch from took)::double precision / 86400) filter (where in_time)
  from cohort;
$$;

revoke all on function public.org_response_record(uuid) from public, anon;
grant execute on function public.org_response_record(uuid) to authenticated, service_role;
