-- Table privileges the app relies on, spelled out.
--
-- Older Supabase projects, production included, grant every new table in public
-- to the API roles by default. Newer projects and branches don't, so signed-in
-- users got 42501 "permission denied for table org_members" there. These grants
-- already exist in production, so this changes nothing on it.
--
-- RLS still decides which rows anyone can reach. anon gets nothing: public pages
-- read through the server's secret key. Any new table needs its own grants.

grant select, insert, update, delete on
  public.org_members,
  public.jobs,
  public.pipeline_stages,
  public.candidates,
  public.resumes,
  public.applications,
  public.application_events,
  public.notes,
  public.interviews,
  public.scorecards,
  public.org_invitations,
  public.profiles,
  public.saved_views
to authenticated;

-- Writes stay limited to name, branding and settings (20261213000100_settings_billing).
grant select on public.organizations to authenticated;

-- The server's secret key. Left off authenticated on purpose: marketing_leads,
-- stripe_events, email_outbox and application_demographics. billing_accounts is
-- read-only for admins and already granted.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
