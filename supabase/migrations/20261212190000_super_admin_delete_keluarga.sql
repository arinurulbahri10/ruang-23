-- Allow only Super Admin to delete household records.
-- The existing restrictive module_permission_delete policy remains in force;
-- Super Admin passes its has_module_permission check by design.
begin;
grant delete on table public.keluarga to authenticated;
drop policy if exists keluarga_super_admin_delete on public.keluarga;
create policy keluarga_super_admin_delete
  on public.keluarga
  for delete
  to authenticated
  using (private.has_any_role(array['super_admin']::public.app_role[]));
commit;
