-- Cover the composite (parent_id, org_id) foreign keys so cascades and joins use an index.
-- The older single-column indexes on the same leading columns are now redundant and can
-- be dropped in a later cleanup migration.

create index application_events_app_org_idx on public.application_events (application_id, org_id, created_at);
create index applications_candidate_org_idx on public.applications (candidate_id, org_id);
create index applications_job_org_idx on public.applications (job_id, org_id);
create index applications_resume_org_idx on public.applications (resume_id, org_id);
create index interviews_application_org_idx on public.interviews (application_id, org_id);
create index notes_application_org_idx on public.notes (application_id, org_id);
create index pipeline_stages_job_org_idx on public.pipeline_stages (job_id, org_id);
create index resumes_candidate_org_idx on public.resumes (candidate_id, org_id);
create index scorecards_interview_org_idx on public.scorecards (interview_id, org_id);
