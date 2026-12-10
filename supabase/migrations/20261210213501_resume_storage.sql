-- Private bucket for resumes. Path convention: {org_id}/{resume_id}.{ext}
-- Candidates upload through short-lived signed upload URLs minted by the server,
-- so no anon storage policies are needed.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resumes',
  'resumes',
  false,
  10485760, -- 10 MB
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do nothing;

create policy "Staff can read their org's resumes"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'resumes'
    and (select private.is_org_staff(((storage.foldername(name))[1])::uuid))
  );
