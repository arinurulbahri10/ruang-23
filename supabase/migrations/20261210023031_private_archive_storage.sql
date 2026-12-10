-- Private document storage for RUANG 23.
-- Access is role-gated by the same database role helper used by archive metadata.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ruang23-arsip',
  'ruang23-arsip',
  false,
  20971520,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "ruang23_archive_staff_read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'ruang23-arsip'
  and private.has_any_role(array[
    'super_admin'::public.app_role,
    'ketua_rt'::public.app_role,
    'bendahara'::public.app_role,
    'sekretaris'::public.app_role,
    'admin_petugas'::public.app_role
  ])
);

create policy "ruang23_archive_editors_upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'ruang23-arsip'
  and private.has_any_role(array[
    'super_admin'::public.app_role,
    'sekretaris'::public.app_role
  ])
);

create policy "ruang23_archive_editors_update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'ruang23-arsip'
  and private.has_any_role(array[
    'super_admin'::public.app_role,
    'sekretaris'::public.app_role
  ])
)
with check (
  bucket_id = 'ruang23-arsip'
  and private.has_any_role(array[
    'super_admin'::public.app_role,
    'sekretaris'::public.app_role
  ])
);

create policy "ruang23_archive_editors_delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'ruang23-arsip'
  and private.has_any_role(array[
    'super_admin'::public.app_role,
    'sekretaris'::public.app_role
  ])
);
