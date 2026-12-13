-- Align private archive Storage access with the Arsip module permissions.
drop policy if exists ruang23_archive_editors_delete on storage.objects;
drop policy if exists ruang23_archive_editors_update on storage.objects;
drop policy if exists ruang23_archive_editors_upload on storage.objects;
drop policy if exists ruang23_archive_staff_read on storage.objects;

create policy ruang23_archive_module_read
on storage.objects for select to authenticated
using (bucket_id='ruang23-arsip' and private.has_module_permission('arsip','view'));

create policy ruang23_archive_module_upload
on storage.objects for insert to authenticated
with check (bucket_id='ruang23-arsip'
  and private.has_module_permission('arsip','view')
  and private.has_module_permission('arsip','add'));

create policy ruang23_archive_module_update
on storage.objects for update to authenticated
using (bucket_id='ruang23-arsip'
  and private.has_module_permission('arsip','view')
  and private.has_module_permission('arsip','edit'))
with check (bucket_id='ruang23-arsip'
  and private.has_module_permission('arsip','view')
  and private.has_module_permission('arsip','edit'));

create policy ruang23_archive_module_delete
on storage.objects for delete to authenticated
using (bucket_id='ruang23-arsip'
  and private.has_module_permission('arsip','view')
  and private.has_module_permission('arsip','delete'));
