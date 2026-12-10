-- Require explicit per-module permissions for every non-Super Admin account.
-- Super Admin retains full access; missing permission rows fail closed.
create or replace function private.has_module_permission(p_module text, p_action text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_permission public.user_module_permissions%rowtype;
begin
  if auth.uid() is null then return false; end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active = true) then
    return false;
  end if;
  if private.has_any_role(array['super_admin']::public.app_role[]) then return true; end if;
  select * into v_permission from public.user_module_permissions ump
  where ump.user_id = auth.uid() and ump.module_key = p_module;
  if not found then return false; end if;
  case p_action
    when 'view' then return v_permission.can_view;
    when 'add' then return v_permission.can_add;
    when 'edit' then return v_permission.can_edit;
    when 'delete' then return v_permission.can_delete;
    when 'correct' then return v_permission.can_correct;
    when 'approve' then return v_permission.can_approve;
    when 'export' then return v_permission.can_export;
    else return false;
  end case;
end;
$$;
