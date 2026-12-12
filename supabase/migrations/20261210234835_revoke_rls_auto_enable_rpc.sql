-- rls_auto_enable() is an event-trigger function; it should never be reachable
-- through /rest/v1/rpc. Event triggers fire regardless of EXECUTE grants.
--
-- The function belongs to the production project's setup, not to these
-- migrations, so a new Supabase branch or local database doesn't have it.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
