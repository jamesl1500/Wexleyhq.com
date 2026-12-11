-- Marketing funnel: demo requests and early-access sign-ups from wexleyhq.com.
-- Written only by the /api/leads route with the secret key. RLS is on with no
-- policies, so neither anon nor signed-in users can read or write it directly.
-- Idempotent: the table was first created outside migration history.

create table if not exists public.marketing_leads (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('demo', 'early_access')),
  email text not null check (char_length(email) between 3 and 320),
  full_name text check (char_length(full_name) <= 200),
  company text check (char_length(company) <= 200),
  job_title text check (char_length(job_title) <= 200),
  company_size text check (char_length(company_size) <= 40),
  hiring_volume text check (char_length(hiring_volume) <= 40),
  current_ats text check (char_length(current_ats) <= 120),
  plan text check (char_length(plan) <= 40),
  message text check (char_length(message) <= 4000),
  -- Attribution, captured client-side from the landing URL.
  utm_source text check (char_length(utm_source) <= 200),
  utm_medium text check (char_length(utm_medium) <= 200),
  utm_campaign text check (char_length(utm_campaign) <= 200),
  utm_term text check (char_length(utm_term) <= 200),
  utm_content text check (char_length(utm_content) <= 200),
  referrer text check (char_length(referrer) <= 2000),
  landing_path text check (char_length(landing_path) <= 2000),
  source_path text check (char_length(source_path) <= 2000),
  created_at timestamptz not null default now()
);

create index if not exists marketing_leads_created_at_idx on public.marketing_leads (created_at desc);
create index if not exists marketing_leads_email_idx on public.marketing_leads (lower(email));

alter table public.marketing_leads enable row level security;
revoke all on public.marketing_leads from anon, authenticated;
