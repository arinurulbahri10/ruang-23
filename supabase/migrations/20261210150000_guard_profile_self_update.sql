-- Protect account-controlled profile fields from self-escalation.
-- This migration is prepared for review only; do not apply without approval.
-- Super Admin account management remains available through the existing
-- role-checked administrative UI. Ordinary users may update only their own
-- display name and avatar path, but cannot activate/deactivate their account.

create or replace function private.guard_profile_self_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and old.id = auth.uid()
     and not private.has_any_role(array['super_admin']::public.app_role[]) then
    if new.is_active is distinct from old.is_active then
      raise exception 'Akun tidak dapat mengubah status aktifnya sendiri.';
    end if;
    if new.created_at is distinct from old.created_at then
      raise exception 'Akun tidak dapat mengubah waktu pembuatan profil.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard_self_update on public.profiles;
create trigger profiles_guard_self_update
before update on public.profiles
for each row execute function private.guard_profile_self_update();
