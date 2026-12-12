-- Abuse protection for the public endpoints, and cleanup of abandoned uploads.
--
-- 1. Fixed-window rate limits. The app calls public.rate_limit_hit() with a
--    bucket ("apply-upload", "leads", ...) and a key, which is a salted hash of
--    the client's IP: the IP itself is never stored. Service role only.
-- 2. public.claim_abandoned_resumes() deletes resumes that were uploaded but
--    never attached to an application and hands back their storage paths, so
--    the scheduled job can remove the files.

-- ---------------------------------------------------------------------------
-- 1. Rate limits
-- ---------------------------------------------------------------------------
create table private.rate_limit_hits (
  bucket text not null,
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (bucket, key, window_start)
);

alter table private.rate_limit_hits enable row level security;
revoke all on private.rate_limit_hits from public, anon, authenticated;

-- Counts one hit and returns 0 if it's allowed, or the seconds until the window
-- resets if the caller is over the limit (for Retry-After).
create function public.rate_limit_hit(p_bucket text, p_key text, p_limit integer, p_window_seconds integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start timestamptz;
  v_hits integer;
begin
  if p_limit < 1 or p_window_seconds < 1 or p_window_seconds > 86400
     or length(p_bucket) not between 1 and 40 or length(p_key) not between 1 and 128 then
    raise exception 'Invalid rate limit' using errcode = '22023';
  end if;

  v_start := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into private.rate_limit_hits as h (bucket, key, window_start)
  values (p_bucket, p_key, v_start)
  on conflict (bucket, key, window_start) do update set hits = h.hits + 1
  returning h.hits into v_hits;

  if v_hits <= p_limit then
    return 0;
  end if;
  return greatest(1, ceil(extract(epoch from (v_start + make_interval(secs => p_window_seconds) - now())))::integer);
end;
$$;

-- Windows are at most a day long, so anything older is finished.
create function public.purge_rate_limits()
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from private.rate_limit_hits where window_start < now() - interval '1 day' returning 1
  )
  select count(*)::integer from gone;
$$;

revoke all on function public.rate_limit_hit(text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.purge_rate_limits() from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, text, integer, integer) to service_role;
grant execute on function public.purge_rate_limits() to service_role;

-- ---------------------------------------------------------------------------
-- 2. Abandoned resumes
-- ---------------------------------------------------------------------------
-- A resume id only lives in the candidate's open browser tab (it's never saved
-- in the draft), so one with no candidate after p_older_than was abandoned.
-- Rows a submission is linking right now are locked, and skipped. A submission
-- that arrives after the delete gets "resume_unavailable", which the apply form
-- shows as "upload it again".
create function public.claim_abandoned_resumes(p_older_than interval, p_limit integer)
returns setof text
language sql
security definer
set search_path = ''
as $$
  delete from public.resumes r
  where r.id in (
    select x.id from public.resumes x
    where x.candidate_id is null and x.created_at < now() - p_older_than
    order by x.created_at
    limit least(greatest(p_limit, 1), 1000)
    for update skip locked
  )
  and r.candidate_id is null
  returning r.storage_path;
$$;

revoke all on function public.claim_abandoned_resumes(interval, integer) from public, anon, authenticated;
grant execute on function public.claim_abandoned_resumes(interval, integer) to service_role;

create index if not exists resumes_unclaimed_created_idx on public.resumes (created_at) where candidate_id is null;
