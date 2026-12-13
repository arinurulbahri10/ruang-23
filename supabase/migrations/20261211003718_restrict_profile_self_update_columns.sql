-- Prevent authenticated users from changing privileged profile columns such as is_active.
revoke update on table public.profiles from authenticated;
revoke update (id, display_name, avatar_path, is_active, created_at, updated_at)
on table public.profiles from authenticated;
grant update (display_name, avatar_path, updated_at)
on table public.profiles to authenticated;
