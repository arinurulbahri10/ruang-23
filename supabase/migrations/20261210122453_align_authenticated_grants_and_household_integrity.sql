-- Align SQL grants with the existing role-scoped RLS policies.
-- RLS remains enabled; grants only make policy-governed operations reachable.

grant insert, update on public.keluarga to authenticated;
grant usage, select on sequence public.keluarga_kode_seq to authenticated;

grant insert, update on public.jenis_iuran to authenticated;
grant insert, update on public.kategori_kas to authenticated;
grant update on public.pengaturan_rt to authenticated;
grant insert, update on public.pengumuman_rt to authenticated;
grant insert, update on public.periode_iuran to authenticated;
grant insert, delete on public.periode_iuran_penerima to authenticated;
grant insert, update on public.susunan_pengurus_rt to authenticated;
grant insert, update on public.template_dokumen to authenticated;
grant insert on public.arsip_dokumen to authenticated;
grant update on public.profiles to authenticated;

-- Enforce the approved duplicate rule at the database layer.
create unique index if not exists keluarga_nama_blok_nomor_unique_idx
on public.keluarga (
  lower(btrim(kepala_keluarga)),
  upper(btrim(blok)),
  nomor_rumah
);

-- Draft preparation is available to the designated administrative roles.
drop policy if exists periode_iuran_draft_insert on public.periode_iuran;
create policy periode_iuran_draft_insert
on public.periode_iuran
for insert to authenticated
with check (
  status = 'draft'::public.period_status
  and private.has_any_role(array['super_admin','ketua_rt','bendahara','admin_petugas']::public.app_role[])
);

drop policy if exists periode_iuran_draft_update on public.periode_iuran;
create policy periode_iuran_draft_update
on public.periode_iuran
for update to authenticated
using (
  status = 'draft'::public.period_status
  and private.has_any_role(array['super_admin','ketua_rt','bendahara','admin_petugas']::public.app_role[])
)
with check (
  status = 'draft'::public.period_status
  and private.has_any_role(array['super_admin','ketua_rt','bendahara','admin_petugas']::public.app_role[])
);

drop policy if exists penerima_draft_insert on public.periode_iuran_penerima;
create policy penerima_draft_insert
on public.periode_iuran_penerima
for insert to authenticated
with check (
  private.has_any_role(array['super_admin','ketua_rt','bendahara','admin_petugas']::public.app_role[])
  and exists (
    select 1 from public.periode_iuran p
    where p.id = periode_iuran_penerima.periode_iuran_id
      and p.status = 'draft'::public.period_status
  )
);

drop policy if exists penerima_draft_delete on public.periode_iuran_penerima;
create policy penerima_draft_delete
on public.periode_iuran_penerima
for delete to authenticated
using (
  private.has_any_role(array['super_admin','ketua_rt','bendahara','admin_petugas']::public.app_role[])
  and exists (
    select 1 from public.periode_iuran p
    where p.id = periode_iuran_penerima.periode_iuran_id
      and p.status = 'draft'::public.period_status
  )
);

create or replace function private.tutup_periode_iuran(p_periode_id uuid)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_status public.period_status;
begin
  if v_actor is null or not private.has_any_role(array['super_admin','ketua_rt','bendahara','admin_petugas']::public.app_role[]) then
    raise exception 'Akses tidak diizinkan.';
  end if;

  select status into v_status
  from public.periode_iuran
  where id = p_periode_id
  for update;

  if v_status <> 'published' then
    raise exception 'Hanya periode terbit yang dapat ditutup.';
  end if;

  update public.periode_iuran
  set status='closed', closed_by=v_actor, closed_at=now(), updated_at=now()
  where id=p_periode_id;

  insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,after_data)
  values(v_actor,'billing.period_closed','periode_iuran',p_periode_id,
    jsonb_build_object('closed_at',now()));

  return p_periode_id;
end;
$function$;
