-- Workspace logos and cover photos for careers pages and candidate emails.
--
-- A public bucket: careers pages are public, and the images are meant to be
-- seen. Nobody but the service role writes to it. Admins get a one-time
-- signed upload URL from the app (the same pattern as resumes), and the app
-- records the path in organizations.branding (logo_path, cover_path).
-- SVG isn't allowed: it can carry script.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('org-branding', 'org-branding', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- No storage.objects policies: anon and authenticated can't list, write or
-- delete here. Public reads go through the public object URL.
