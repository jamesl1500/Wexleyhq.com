-- Wexley core schema: multi-tenant ATS
-- Every tenant-owned row carries org_id. Child tables use composite foreign keys
-- (parent_id, org_id) so a row can never point at another org's data.

create extension if not exists vector with schema extensions;

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.org_role as enum ('owner', 'admin', 'recruiter', 'hiring_manager', 'interviewer');
create type public.job_status as enum ('draft', 'open', 'closed', 'archived');
create type public.stage_kind as enum ('applied', 'screen', 'interview', 'offer', 'hired', 'rejected');
create type public.parse_status as enum ('pending', 'processing', 'succeeded', 'failed');

-- ---------------------------------------------------------------------------
-- Shared trigger: updated_at
-- ---------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Organizations & membership
-- ---------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$'),
  custom_domain text unique,
  branding jsonb not null default '{}'::jsonb,
  plan text not null default 'free',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.org_members (
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.org_role not null default 'recruiter',
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index org_members_user_id_idx on public.org_members (user_id);

-- ---------------------------------------------------------------------------
-- Jobs & pipelines
-- ---------------------------------------------------------------------------
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  slug text not null check (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$'),
  department text,
  location text,
  remote_type text check (remote_type in ('onsite', 'hybrid', 'remote')),
  employment_type text check (employment_type in ('full_time', 'part_time', 'contract', 'internship', 'temporary')),
  salary_min integer check (salary_min >= 0),
  salary_max integer check (salary_max >= 0),
  salary_currency text not null default 'USD',
  description text not null default '',
  -- Custom application questions: {"questions":[{"id","label","type","required","options"}]}
  form_schema jsonb not null default '{"questions": []}'::jsonb,
  status public.job_status not null default 'draft',
  published_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, slug),
  unique (id, org_id),
  check (salary_max is null or salary_min is null or salary_max >= salary_min)
);
create index jobs_org_status_idx on public.jobs (org_id, status);
create index jobs_created_by_idx on public.jobs (created_by);

create table public.pipeline_stages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  job_id uuid not null,
  name text not null,
  kind public.stage_kind not null,
  position integer not null,
  created_at timestamptz not null default now(),
  foreign key (job_id, org_id) references public.jobs (id, org_id) on delete cascade,
  unique (job_id, position) deferrable initially deferred,
  unique (id, job_id)
);
create index pipeline_stages_org_id_idx on public.pipeline_stages (org_id);

-- ---------------------------------------------------------------------------
-- Candidates, resumes, applications
-- ---------------------------------------------------------------------------
create table public.candidates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (email = lower(email) and position('@' in email) > 1),
  full_name text not null,
  phone text,
  location text,
  links jsonb not null default '{}'::jsonb,
  embedding extensions.vector(1024),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, email),
  unique (id, org_id)
);

create table public.resumes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  candidate_id uuid,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0),
  raw_text text,
  parsed jsonb,
  parse_status public.parse_status not null default 'pending',
  parse_model text,
  parse_error text,
  created_at timestamptz not null default now(),
  foreign key (candidate_id, org_id) references public.candidates (id, org_id) on delete cascade,
  unique (id, org_id)
);
create index resumes_org_id_idx on public.resumes (org_id);
create index resumes_candidate_id_idx on public.resumes (candidate_id);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  job_id uuid not null,
  candidate_id uuid not null,
  resume_id uuid,
  stage_id uuid not null,
  answers jsonb not null default '{}'::jsonb,
  ai_prefilled_fields text[] not null default '{}',
  source text,
  rejected_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (job_id, org_id) references public.jobs (id, org_id) on delete cascade,
  foreign key (candidate_id, org_id) references public.candidates (id, org_id) on delete cascade,
  foreign key (resume_id, org_id) references public.resumes (id, org_id) on delete set null (resume_id),
  foreign key (stage_id, job_id) references public.pipeline_stages (id, job_id),
  unique (job_id, candidate_id),
  unique (id, org_id)
);
create index applications_org_id_idx on public.applications (org_id);
create index applications_candidate_id_idx on public.applications (candidate_id);
create index applications_resume_id_idx on public.applications (resume_id);
create index applications_stage_id_idx on public.applications (stage_id, job_id);

-- Append-only audit trail
create table public.application_events (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  application_id uuid not null,
  actor_id uuid references auth.users (id) on delete set null,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (application_id, org_id) references public.applications (id, org_id) on delete cascade
);
create index application_events_app_idx on public.application_events (application_id, created_at);
create index application_events_org_id_idx on public.application_events (org_id);
create index application_events_actor_id_idx on public.application_events (actor_id);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  application_id uuid not null,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 10000),
  mentions uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (application_id, org_id) references public.applications (id, org_id) on delete cascade
);
create index notes_application_id_idx on public.notes (application_id);
create index notes_org_id_idx on public.notes (org_id);
create index notes_author_id_idx on public.notes (author_id);

-- ---------------------------------------------------------------------------
-- Interviews & scorecards
-- ---------------------------------------------------------------------------
create table public.interviews (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  application_id uuid not null,
  title text not null default 'Interview',
  scheduled_at timestamptz,
  duration_minutes integer not null default 45 check (duration_minutes between 5 and 600),
  interviewer_ids uuid[] not null default '{}',
  meeting_url text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (application_id, org_id) references public.applications (id, org_id) on delete cascade,
  unique (id, org_id)
);
create index interviews_application_id_idx on public.interviews (application_id);
create index interviews_org_id_idx on public.interviews (org_id);
create index interviews_interviewer_ids_idx on public.interviews using gin (interviewer_ids);
create index interviews_created_by_idx on public.interviews (created_by);

create table public.scorecards (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  interview_id uuid not null,
  author_id uuid not null references auth.users (id) on delete cascade,
  ratings jsonb not null default '{}'::jsonb,
  recommendation text check (recommendation in ('strong_yes', 'yes', 'no', 'strong_no')),
  notes text,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (interview_id, org_id) references public.interviews (id, org_id) on delete cascade,
  unique (interview_id, author_id)
);
create index scorecards_org_id_idx on public.scorecards (org_id);
create index scorecards_author_id_idx on public.scorecards (author_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger set_updated_at before update on public.organizations for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.profiles for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.jobs for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.candidates for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.applications for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.notes for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.interviews for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.scorecards for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Default pipeline for every new job
-- ---------------------------------------------------------------------------
create function private.create_default_pipeline()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.pipeline_stages (org_id, job_id, name, kind, position)
  values
    (new.org_id, new.id, 'Applied',      'applied',   0),
    (new.org_id, new.id, 'Screen',       'screen',    1),
    (new.org_id, new.id, 'Interview',    'interview', 2),
    (new.org_id, new.id, 'Offer',        'offer',     3),
    (new.org_id, new.id, 'Hired',        'hired',     4),
    (new.org_id, new.id, 'Rejected',     'rejected',  5);
  return new;
end;
$$;

create trigger create_default_pipeline
after insert on public.jobs
for each row execute function private.create_default_pipeline();

-- Stamp published_at the first time a job opens
create function private.stamp_published_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'open' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

create trigger stamp_published_at
before insert or update of status on public.jobs
for each row execute function private.stamp_published_at();

-- Profile row for every new auth user
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();
