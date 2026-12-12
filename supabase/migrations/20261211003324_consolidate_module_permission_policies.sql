-- Consolidate user-module-permission policies without changing effective access.
drop policy if exists user_module_permissions_admin_all on public.user_module_permissions;
drop policy if exists user_module_permissions_self_read on public.user_module_permissions;

create policy user_module_permissions_select_self_or_admin
on public.user_module_permissions for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_any_role(array['super_admin']::public.app_role[])
);

create policy user_module_permissions_admin_insert
on public.user_module_permissions for insert to authenticated
with check (private.has_any_role(array['super_admin']::public.app_role[]));

create policy user_module_permissions_admin_update
on public.user_module_permissions for update to authenticated
using (private.has_any_role(array['super_admin']::public.app_role[]))
with check (private.has_any_role(array['super_admin']::public.app_role[]));

create policy user_module_permissions_admin_delete
on public.user_module_permissions for delete to authenticated
using (private.has_any_role(array['super_admin']::public.app_role[]));

create index if not exists user_module_permissions_updated_by_idx
on public.user_module_permissions(updated_by);
