-- Transactional email outbox.
--
-- The app renders each email and writes it here, then tries to send it straight
-- away (after the response). A cron route retries anything still pending, so an
-- email survives a Resend outage or a server restart. Only the service role
-- touches this table: it holds rendered email bodies with candidate details.

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations (id) on delete cascade,
  template text not null check (char_length(template) between 1 and 60),
  to_email text not null check (position('@' in to_email) > 1 and char_length(to_email) <= 320),
  from_name text check (char_length(from_name) <= 120),
  reply_to text check (char_length(reply_to) <= 320),
  subject text not null check (char_length(subject) between 1 and 300),
  html text not null,
  text text not null,
  attachments jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments) = 'array'),
  -- One email per logical event and recipient; also sent to Resend as its Idempotency-Key.
  idempotency_key text not null unique check (char_length(idempotency_key) between 1 and 256),
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts integer not null default 0,
  last_error text,
  provider_id text,
  send_after timestamptz not null default now(),
  locked_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index email_outbox_due_idx on public.email_outbox (send_after) where status in ('pending', 'sending');
create index email_outbox_org_id_idx on public.email_outbox (org_id);
create index email_outbox_sent_at_idx on public.email_outbox (sent_at) where status = 'sent';

alter table public.email_outbox enable row level security;
-- No policies: anon and authenticated can't read or write it at all.
revoke all on public.email_outbox from anon, authenticated;

-- Claim due emails for sending. SKIP LOCKED lets the immediate send and the cron
-- run side by side without sending the same row twice; a row stuck in 'sending'
-- (the server died mid-send) is reclaimed after 10 minutes. p_ids limits the
-- claim to specific rows (the immediate send); null claims anything due.
create function public.claim_email_batch(p_limit integer default 25, p_ids uuid[] default null)
returns setof public.email_outbox
language sql
security invoker
set search_path = ''
as $$
  update public.email_outbox o
  set status = 'sending', locked_at = now(), attempts = o.attempts + 1
  where o.id in (
    select e.id
    from public.email_outbox e
    where (p_ids is null or e.id = any (p_ids))
      and (
        (e.status = 'pending' and e.send_after <= now())
        or (e.status = 'sending' and e.locked_at < now() - interval '10 minutes')
      )
    order by e.send_after
    limit greatest(1, least(p_limit, 100))
    for update skip locked
  )
  returning o.*;
$$;

revoke all on function public.claim_email_batch(integer, uuid[]) from public, anon, authenticated;
grant execute on function public.claim_email_batch(integer, uuid[]) to service_role;
