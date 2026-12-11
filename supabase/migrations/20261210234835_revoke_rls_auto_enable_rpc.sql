-- rls_auto_enable() is an event-trigger function; it should never be reachable
-- through /rest/v1/rpc. Event triggers fire regardless of EXECUTE grants.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
