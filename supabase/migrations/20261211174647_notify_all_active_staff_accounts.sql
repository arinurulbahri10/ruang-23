create or replace function private.notify_active_staff(
  p_event_key text,
  p_title text,
  p_message text,
  p_module_key text,
  p_entity_id uuid,
  p_actor_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  -- Every active staff account gets its own inbox row, including the account
  -- that performed the action. RLS keeps each inbox private to its owner.
  insert into public.user_notifications (user_id, event_key, title, message, module_key, entity_id)
  select distinct p.id, p_event_key, p_title, p_message, p_module_key, p_entity_id
  from public.profiles p
  where p.is_active = true
    and exists (select 1 from public.user_roles ur where ur.user_id = p.id)
  on conflict (user_id, event_key) do nothing;
end;
$$;

revoke all on function private.notify_active_staff(text, text, text, text, uuid, uuid) from public, anon, authenticated;
