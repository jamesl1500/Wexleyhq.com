-- Voluntary self-identification (EEO) answers.
--
-- Kept out of public.applications on purpose: no staff role can read them row by
-- row, so they can't influence a hiring decision. The apply API writes them with
-- the service role; owners and admins see totals through demographics_summary().
-- Which questions a job asks lives in jobs.form_schema.demographics.

create table public.application_demographics (
  application_id uuid primary key references public.applications (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  gender text check (gender in ('female', 'male', 'non_binary', 'declined')),
  race_ethnicity text check (race_ethnicity in (
    'american_indian_alaska_native', 'asian', 'black', 'hispanic_latino',
    'native_hawaiian_pacific_islander', 'white', 'two_or_more', 'declined'
  )),
  veteran_status text check (veteran_status in ('protected_veteran', 'not_protected_veteran', 'declined')),
  disability_status text check (disability_status in ('yes', 'no', 'declined')),
  created_at timestamptz not null default now()
);

create index application_demographics_org_job_idx on public.application_demographics (org_id, job_id);

-- RLS on with no policies: nobody but the service role (and definer functions) gets rows.
alter table public.application_demographics enable row level security;
revoke all on table public.application_demographics from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Write: once per application, from the apply API.
-- ---------------------------------------------------------------------------
create function public.record_application_demographics(p_application uuid, p_values jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_values is null or jsonb_typeof(p_values) <> 'object' then
    raise exception 'Values must be an object' using errcode = '22023';
  end if;

  insert into public.application_demographics (
    application_id, org_id, job_id, gender, race_ethnicity, veteran_status, disability_status
  )
  select a.id, a.org_id, a.job_id,
         p_values ->> 'gender', p_values ->> 'race_ethnicity',
         p_values ->> 'veteran_status', p_values ->> 'disability_status'
  from public.applications a
  where a.id = p_application
  on conflict (application_id) do nothing;

  if not found and not exists (select 1 from public.applications where id = p_application) then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.record_application_demographics(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.record_application_demographics(uuid, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Read: totals for owners and admins, for the workspace or one job.
-- ---------------------------------------------------------------------------
-- { "responses": n, "gender": { "female": n, ... }, "race_ethnicity": {...}, ... }
-- Null for anyone who isn't an owner or admin of the workspace.
create function public.demographics_summary(p_org uuid, p_job uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with given as (
    select d.*
    from public.application_demographics d
    where d.org_id = p_org
      and (p_job is null or d.job_id = p_job)
  ),
  counts as (
    select 'gender' as field, gender as value, count(*) as n from given where gender is not null group by gender
    union all
    select 'race_ethnicity', race_ethnicity, count(*) from given where race_ethnicity is not null group by race_ethnicity
    union all
    select 'veteran_status', veteran_status, count(*) from given where veteran_status is not null group by veteran_status
    union all
    select 'disability_status', disability_status, count(*) from given where disability_status is not null group by disability_status
  )
  select case when private.is_org_admin(p_org) then
    jsonb_build_object('responses', (select count(*) from given))
    || coalesce((
      select jsonb_object_agg(field, by_value)
      from (select field, jsonb_object_agg(value, n) as by_value from counts group by field) f
    ), '{}'::jsonb)
  end;
$$;

revoke all on function public.demographics_summary(uuid, uuid) from public, anon;
grant execute on function public.demographics_summary(uuid, uuid) to authenticated;
