-- Tree photos: one private bucket. No policies on storage.objects on purpose: only the server (secret key,
-- role service_role, bypasses RLS) reads and writes, uploads go through signed upload URLs and the app
-- shows photos through short-lived signed URLs. The bucket itself enforces the limits again.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tree-photos', 'tree-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
