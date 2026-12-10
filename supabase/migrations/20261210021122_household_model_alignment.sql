-- RUANG 23 household model alignment.
-- Occupancy status is separate from the record lifecycle.
do $$
begin
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid=t.typnamespace where n.nspname='public' and t.typname='residency_status') then
    create type public.residency_status as enum ('tetap','kontrak');
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid=t.typnamespace where n.nspname='public' and t.typname='household_record_status') then
    create type public.household_record_status as enum ('aktif','pindah','nonaktif');
  end if;
end $$;

alter table public.keluarga
  add column if not exists jumlah_anggota integer not null default 1,
  add column if not exists status_hunian public.residency_status not null default 'tetap',
  add column if not exists status_pendataan public.household_record_status not null default 'aktif';

alter table public.keluarga
  add constraint keluarga_jumlah_anggota_positive check (jumlah_anggota > 0);

update public.keluarga
set status_pendataan = case when status='active' then 'aktif'::public.household_record_status else 'nonaktif'::public.household_record_status end
where status_pendataan is null;

create or replace function private.sync_household_status()
returns trigger language plpgsql set search_path=''
as $fn$
begin
  new.status := case when new.status_pendataan='aktif' then 'active'::public.household_status else 'inactive'::public.household_status end;
  return new;
end;
$fn$;
revoke all on function private.sync_household_status() from public,anon,authenticated;
drop trigger if exists keluarga_sync_status on public.keluarga;
create trigger keluarga_sync_status
before insert or update of status_pendataan on public.keluarga
for each row execute function private.sync_household_status();

drop index if exists public.keluarga_active_name_block_uidx;
create unique index keluarga_active_name_block_house_uidx
on public.keluarga(lower(btrim(kepala_keluarga)),upper(btrim(blok)),nomor_rumah)
where status_pendataan='aktif';

grant insert (jumlah_anggota,status_hunian,status_pendataan) on public.keluarga to authenticated;
grant update (jumlah_anggota,status_hunian,status_pendataan) on public.keluarga to authenticated;
