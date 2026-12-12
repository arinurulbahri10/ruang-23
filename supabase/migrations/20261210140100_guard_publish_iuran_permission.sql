-- Require the module approval permission before publishing an iuran period.
create or replace function public.publish_periode_iuran(p_periode_id uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
begin
  if not private.has_module_permission('iuran','approve') then
    raise exception 'Akses menerbitkan tagihan tidak diizinkan.';
  end if;
  return private.publish_periode_iuran(p_periode_id);
end;
$$;
