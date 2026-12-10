-- Append-only audit trail for administrative master-data and role changes.
create or replace function private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_actor uuid := auth.uid();
  v_old jsonb;
  v_new jsonb;
  v_entity_id uuid;
  v_event text;
begin
  if tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    v_entity_id := old.id;
    v_event := lower(tg_table_name) || '.deleted';
  elsif tg_op = 'INSERT' then
    v_new := to_jsonb(new);
    v_entity_id := new.id;
    v_event := lower(tg_table_name) || '.created';
  else
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    v_entity_id := new.id;
    v_event := lower(tg_table_name) || '.updated';
  end if;

  if tg_table_name = 'user_roles' then
    v_event := 'admin.user_role_' || lower(tg_op);
  elsif tg_table_name in ('keluarga','anggota_keluarga','profiles','susunan_pengurus_rt','pengaturan_rt') then
    v_event := 'admin.' || lower(tg_table_name) || '_' || lower(tg_op);
  elsif tg_table_name in ('pengumuman_rt','template_dokumen','arsip_dokumen') then
    v_event := 'documents.' || lower(tg_table_name) || '_' || lower(tg_op);
  end if;

  insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,before_data,after_data)
  values(v_actor,v_event,tg_table_name,v_entity_id,v_old,v_new);

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$fn$;

revoke all on function private.audit_row_change() from public, anon, authenticated;

create trigger audit_user_roles
after insert or update or delete on public.user_roles
for each row execute function private.audit_row_change();

create trigger audit_profiles
after insert or update on public.profiles
for each row execute function private.audit_row_change();

create trigger audit_keluarga
after insert or update on public.keluarga
for each row execute function private.audit_row_change();

create trigger audit_anggota_keluarga
after insert or update on public.anggota_keluarga
for each row execute function private.audit_row_change();

create trigger audit_jenis_iuran
after insert or update on public.jenis_iuran
for each row execute function private.audit_row_change();

create trigger audit_periode_iuran
after insert or update on public.periode_iuran
for each row execute function private.audit_row_change();

create trigger audit_pengaturan_rt
after insert or update on public.pengaturan_rt
for each row execute function private.audit_row_change();

create trigger audit_susunan_pengurus_rt
after insert or update on public.susunan_pengurus_rt
for each row execute function private.audit_row_change();

create trigger audit_pengumuman_rt
after insert or update on public.pengumuman_rt
for each row execute function private.audit_row_change();

create trigger audit_template_dokumen
after insert or update on public.template_dokumen
for each row execute function private.audit_row_change();

create trigger audit_arsip_dokumen
after insert on public.arsip_dokumen
for each row execute function private.audit_row_change();

create trigger audit_kategori_kas
after insert or update on public.kategori_kas
for each row execute function private.audit_row_change();
