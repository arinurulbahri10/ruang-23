-- RUANG 23 initial schema draft
-- Intended for the dedicated RUANG-23 Supabase project only.
-- This file is a reviewed draft until explicitly applied as a migration.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create type public.app_role as enum ('super_admin', 'ketua_rt', 'bendahara', 'sekretaris', 'admin_petugas');
create type public.household_status as enum ('active', 'inactive');
create type public.dues_type as enum ('monthly', 'incidental');
create type public.period_status as enum ('draft', 'published', 'closed', 'cancelled');
create type public.bill_state as enum ('active', 'cancelled', 'invalid');
create type public.payment_method as enum ('tunai', 'qris');
create type public.account_channel as enum ('tunai', 'bank');
create type public.cash_direction as enum ('income', 'expense');
create type public.category_direction as enum ('income', 'expense');
create type public.opening_status as enum ('draft', 'pending_approval', 'approved', 'rejected');
create type public.reversal_status as enum ('pending_approval', 'approved', 'rejected', 'applied');
create type public.document_status as enum ('draft', 'published', 'archived');

create sequence public.keluarga_kode_seq start 1;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  display_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  role public.app_role not null,
  assigned_by uuid references public.profiles(id) on delete set null,
  assigned_at timestamptz not null default now(),
  unique (user_id, role)
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.profiles(id) on delete set null,
  event_key text not null,
  entity_table text not null,
  entity_id uuid,
  reason text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create table public.kantong_dana (
  id uuid primary key default gen_random_uuid(),
  kode text not null unique,
  nama text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.akun_kas (
  id uuid primary key default gen_random_uuid(),
  kantong_dana_id uuid not null references public.kantong_dana(id) on delete restrict,
  kanal public.account_channel not null,
  nama_tampilan text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (kantong_dana_id, kanal)
);

create table public.kategori_kas (
  id uuid primary key default gen_random_uuid(),
  kode text not null unique,
  nama text not null,
  arah public.category_direction not null,
  is_system boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.keluarga (
  id uuid primary key default gen_random_uuid(),
  kode_kk text not null unique default ('KK-' || lpad(nextval('public.keluarga_kode_seq')::text, 6, '0')),
  kepala_keluarga text not null,
  blok text not null,
  nomor_rumah integer not null check (nomor_rumah > 0),
  alamat text,
  no_hp text,
  status public.household_status not null default 'active',
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index keluarga_active_name_block_uidx
  on public.keluarga (lower(btrim(kepala_keluarga)), upper(btrim(blok)))
  where status = 'active';

create table public.anggota_keluarga (
  id uuid primary key default gen_random_uuid(),
  keluarga_id uuid not null references public.keluarga(id) on delete restrict,
  nama text not null,
  hubungan text not null,
  catatan text,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index anggota_keluarga_keluarga_id_idx on public.anggota_keluarga(keluarga_id);

create table public.jenis_iuran (
  id uuid primary key default gen_random_uuid(),
  kode text not null unique,
  nama text not null unique,
  tipe public.dues_type not null,
  kantong_dana_id uuid not null references public.kantong_dana(id) on delete restrict,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.periode_iuran (
  id uuid primary key default gen_random_uuid(),
  jenis_iuran_id uuid not null references public.jenis_iuran(id) on delete restrict,
  nama_periode text not null,
  tanggal_mulai date not null,
  tanggal_akhir date not null,
  jatuh_tempo date not null,
  nominal bigint not null check (nominal > 0),
  status public.period_status not null default 'draft',
  catatan text,
  created_by uuid references public.profiles(id) on delete set null,
  published_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz,
  closed_by uuid references public.profiles(id) on delete set null,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (tanggal_mulai <= tanggal_akhir)
);

create unique index periode_iuran_type_name_uidx on public.periode_iuran(jenis_iuran_id, lower(btrim(nama_periode)));
create index periode_iuran_status_idx on public.periode_iuran(status);
create index periode_iuran_jenis_idx on public.periode_iuran(jenis_iuran_id);

create table public.periode_iuran_penerima (
  id uuid primary key default gen_random_uuid(),
  periode_iuran_id uuid not null references public.periode_iuran(id) on delete restrict,
  keluarga_id uuid not null references public.keluarga(id) on delete restrict,
  selected_by uuid references public.profiles(id) on delete set null,
  selected_at timestamptz not null default now(),
  unique (periode_iuran_id, keluarga_id)
);

create index periode_iuran_penerima_keluarga_idx on public.periode_iuran_penerima(keluarga_id);

create table public.tagihan_iuran (
  id uuid primary key default gen_random_uuid(),
  periode_iuran_id uuid not null references public.periode_iuran(id) on delete restrict,
  keluarga_id uuid not null references public.keluarga(id) on delete restrict,
  nominal_awal bigint not null check (nominal_awal > 0),
  jatuh_tempo date not null,
  state public.bill_state not null default 'active',
  reason text,
  created_at timestamptz not null default now(),
  unique (periode_iuran_id, keluarga_id)
);

create index tagihan_iuran_keluarga_idx on public.tagihan_iuran(keluarga_id);
create index tagihan_iuran_periode_idx on public.tagihan_iuran(periode_iuran_id);

create table public.pembayaran_iuran (
  id uuid primary key default gen_random_uuid(),
  nomor_kwitansi text not null unique,
  tanggal_bayar date not null,
  metode public.payment_method not null,
  akun_kas_id uuid not null references public.akun_kas(id) on delete restrict,
  nominal bigint not null check (nominal > 0),
  status text not null default 'posted' check (status in ('posted', 'reversed')),
  catatan text,
  request_id uuid not null unique,
  dicatat_oleh uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index pembayaran_iuran_tanggal_idx on public.pembayaran_iuran(tanggal_bayar);
create index pembayaran_iuran_akun_idx on public.pembayaran_iuran(akun_kas_id);

create table public.pembayaran_iuran_alokasi (
  id uuid primary key default gen_random_uuid(),
  pembayaran_iuran_id uuid not null references public.pembayaran_iuran(id) on delete restrict,
  tagihan_iuran_id uuid not null references public.tagihan_iuran(id) on delete restrict,
  nominal bigint not null check (nominal > 0),
  unique (pembayaran_iuran_id, tagihan_iuran_id)
);

create index pembayaran_alokasi_tagihan_idx on public.pembayaran_iuran_alokasi(tagihan_iuran_id);

create table public.saldo_awal_kas (
  id uuid primary key default gen_random_uuid(),
  akun_kas_id uuid not null references public.akun_kas(id) on delete restrict,
  tanggal_efektif date not null,
  nominal_delta bigint not null,
  is_initial boolean not null default false,
  status public.opening_status not null default 'draft',
  alasan text,
  dibuat_oleh uuid references public.profiles(id) on delete set null,
  disetujui_oleh uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (not is_initial or nominal_delta >= 0)
);

create unique index saldo_awal_initial_approved_uidx
  on public.saldo_awal_kas(akun_kas_id)
  where is_initial = true and status = 'approved';

create index saldo_awal_akun_status_idx on public.saldo_awal_kas(akun_kas_id, status);

create table public.transfer_kas (
  id uuid primary key default gen_random_uuid(),
  tanggal_transfer date not null,
  akun_asal_id uuid not null references public.akun_kas(id) on delete restrict,
  akun_tujuan_id uuid not null references public.akun_kas(id) on delete restrict,
  nominal bigint not null check (nominal > 0),
  deskripsi text not null,
  status text not null default 'posted' check (status in ('posted', 'reversed')),
  dibuat_oleh uuid references public.profiles(id) on delete set null,
  request_id uuid not null unique,
  created_at timestamptz not null default now(),
  check (akun_asal_id <> akun_tujuan_id)
);

create table public.transaksi_kas (
  id uuid primary key default gen_random_uuid(),
  tanggal_transaksi date not null,
  arah public.cash_direction not null,
  nominal bigint not null check (nominal > 0),
  akun_kas_id uuid not null references public.akun_kas(id) on delete restrict,
  kategori_kas_id uuid references public.kategori_kas(id) on delete restrict,
  deskripsi text not null,
  dicatat_oleh uuid references public.profiles(id) on delete set null,
  source_type text not null check (source_type in ('manual', 'payment', 'payment_reversal', 'transaction_reversal', 'transfer')),
  source_id uuid,
  transfer_id uuid references public.transfer_kas(id) on delete restrict,
  request_id uuid not null unique,
  created_at timestamptz not null default now(),
  check ((source_type = 'transfer' and transfer_id is not null and kategori_kas_id is null)
      or (source_type <> 'transfer' and kategori_kas_id is not null))
);

create unique index transaksi_kas_source_uidx
  on public.transaksi_kas(source_type, source_id)
  where source_id is not null and source_type <> 'transfer';

create index transaksi_kas_tanggal_idx on public.transaksi_kas(tanggal_transaksi);
create index transaksi_kas_akun_idx on public.transaksi_kas(akun_kas_id);

create table public.financial_reversals (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('payment', 'transaction', 'opening_balance', 'transfer')),
  target_id uuid not null,
  reason text not null check (length(btrim(reason)) > 0),
  status public.reversal_status not null default 'pending_approval',
  requested_by uuid references public.profiles(id) on delete set null,
  approved_by uuid references public.profiles(id) on delete set null,
  requested_at timestamptz not null default now(),
  approved_at timestamptz,
  applied_at timestamptz
);

create unique index financial_reversals_active_target_uidx
  on public.financial_reversals(target_type, target_id)
  where status in ('pending_approval', 'approved', 'applied');

create table public.pengaturan_rt (
  singleton boolean primary key default true check (singleton = true),
  nama_portal text not null default 'RUANG 23',
  tagline text not null default 'Administrasi & Keuangan RT',
  rt text not null default '02',
  rw text not null default '03',
  kelurahan text not null default 'Pabuaran',
  kecamatan text not null default 'Cibinong',
  kabupaten text not null default 'Bogor',
  provinsi text not null default 'Jawa Barat',
  alamat_surat text,
  kontak_rt text,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.susunan_pengurus_rt (
  id uuid primary key default gen_random_uuid(),
  kode_jabatan text not null unique,
  jabatan text not null,
  nama_pengurus text not null,
  urutan integer not null default 0,
  tampil_tanda_tangan boolean not null default false,
  is_active boolean not null default true,
  profile_id uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.pengumuman_rt (
  id uuid primary key default gen_random_uuid(),
  judul text not null,
  isi text not null,
  status public.document_status not null default 'draft',
  published_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.template_dokumen (
  id uuid primary key default gen_random_uuid(),
  nama_template text not null,
  jenis_dokumen text not null,
  isi_template text not null,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.arsip_dokumen (
  id uuid primary key default gen_random_uuid(),
  judul text not null,
  jenis_dokumen text not null,
  storage_path text not null unique,
  mime_type text not null,
  ukuran_byte bigint check (ukuran_byte is null or ukuran_byte >= 0),
  template_id uuid references public.template_dokumen(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  status public.document_status not null default 'published',
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.set_actor_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.updated_by := auth.uid();
  else
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

create or replace function private.set_recipient_actor()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  new.selected_by := auth.uid();
  new.selected_at := now();
  return new;
end;
$fn$;

create or replace function private.set_updated_by()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  new.updated_by := auth.uid();
  return new;
end;
$fn$;

create or replace function private.validate_payment_account()
returns trigger
language plpgsql
set search_path = ''
as $fn$
declare
  v_channel public.account_channel;
begin
  select kanal into v_channel
  from public.akun_kas
  where id = new.akun_kas_id;

  if v_channel is null then
    raise exception 'Akun kas tidak ditemukan.';
  end if;

  if (new.metode = 'tunai' and v_channel <> 'tunai')
     or (new.metode = 'qris' and v_channel <> 'bank') then
    raise exception 'Metode pembayaran tidak sesuai dengan kanal akun kas.';
  end if;

  return new;
end;
$fn$;

create or replace function private.validate_transaction_category()
returns trigger
language plpgsql
set search_path = ''
as $fn$
declare
  v_direction public.category_direction;
begin
  if new.source_type = 'transfer' then
    return new;
  end if;

  select arah into v_direction
  from public.kategori_kas
  where id = new.kategori_kas_id;

  if v_direction is null then
    raise exception 'Kategori kas tidak ditemukan.';
  end if;

  if v_direction::text <> new.arah::text then
    raise exception 'Arah transaksi tidak sesuai dengan kategori kas.';
  end if;

  return new;
end;
$fn$;

create or replace function private.set_role_assignment_actor()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.assigned_by := auth.uid();
  return new;
end;
$$;

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Pengurus'
  );
  insert into public.profiles (id, display_name)
  values (new.id, v_name)
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function private.has_any_role(p_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = (select auth.uid())
      and p.is_active = true
      and ur.role = any(p_roles)
  );
$$;

revoke all on function private.touch_updated_at() from public, anon, authenticated;
revoke all on function private.set_actor_columns() from public, anon, authenticated;
revoke all on function private.set_role_assignment_actor() from public, anon, authenticated;
revoke all on function private.set_recipient_actor() from public, anon, authenticated;
revoke all on function private.set_updated_by() from public, anon, authenticated;
revoke all on function private.validate_payment_account() from public, anon, authenticated;
revoke all on function private.validate_transaction_category() from public, anon, authenticated;
revoke all on function private.handle_new_auth_user() from public, anon, authenticated;
revoke all on function private.has_any_role(public.app_role[]) from public, anon;
grant execute on function private.has_any_role(public.app_role[]) to authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();

create trigger user_roles_set_actor
  before insert or update on public.user_roles
  for each row execute function private.set_role_assignment_actor();

create trigger penerima_set_actor
  before insert on public.periode_iuran_penerima
  for each row execute function private.set_recipient_actor();

create trigger pengaturan_set_updated_by
  before update on public.pengaturan_rt
  for each row execute function private.set_updated_by();

create trigger pembayaran_validate_account
  before insert on public.pembayaran_iuran
  for each row execute function private.validate_payment_account();

create trigger transaksi_validate_category
  before insert on public.transaksi_kas
  for each row execute function private.validate_transaction_category();

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles','kategori_kas','keluarga','anggota_keluarga','jenis_iuran',
    'periode_iuran','pengaturan_rt','susunan_pengurus_rt','pengumuman_rt','template_dokumen'
  ] loop
    execute format('create trigger %I_touch_updated_at before update on public.%I for each row execute function private.touch_updated_at()', t, t);
  end loop;
end;
$$;

create trigger keluarga_set_actor before insert or update on public.keluarga
  for each row execute function private.set_actor_columns();
create trigger anggota_keluarga_set_actor before insert or update on public.anggota_keluarga
  for each row execute function private.set_actor_columns();
create trigger jenis_iuran_set_actor before insert or update on public.jenis_iuran
  for each row execute function private.set_actor_columns();
create trigger periode_iuran_set_actor before insert or update on public.periode_iuran
  for each row execute function private.set_actor_columns();
create trigger susunan_pengurus_set_actor before insert or update on public.susunan_pengurus_rt
  for each row execute function private.set_actor_columns();
create trigger pengumuman_set_actor before insert or update on public.pengumuman_rt
  for each row execute function private.set_actor_columns();
create trigger template_dokumen_set_actor before insert or update on public.template_dokumen
  for each row execute function private.set_actor_columns();
create trigger arsip_dokumen_set_actor before insert on public.arsip_dokumen
  for each row execute function private.set_actor_columns();

insert into public.kantong_dana (kode, nama) values
  ('DANA-IURAN-WARGA', 'Dana Iuran Warga'),
  ('DANA-IURAN-WARUNG', 'Dana Iuran Warung'),
  ('DANA-OPERASIONAL', 'Dana Operasional'),
  ('DANA-SOSIAL', 'Dana Sosial')
on conflict (kode) do nothing;

insert into public.akun_kas (kantong_dana_id, kanal, nama_tampilan)
select kd.id, ch.kanal::public.account_channel,
       kd.nama || ' · ' || case when ch.kanal = 'tunai' then 'Tunai' else 'Bank' end
from public.kantong_dana kd
cross join (values ('tunai'), ('bank')) as ch(kanal)
on conflict (kantong_dana_id, kanal) do nothing;

insert into public.kategori_kas (kode, nama, arah, is_system) values
  ('PEMASUKAN-IURAN', 'Pemasukan Iuran', 'income', true),
  ('PEMASUKAN-SUMBANGAN', 'Pemasukan Sumbangan', 'income', true),
  ('PEMASUKAN-BANTUAN', 'Pemasukan Bantuan', 'income', true),
  ('PEMASUKAN-KEGIATAN', 'Pemasukan Kegiatan', 'income', true),
  ('PEMASUKAN-LAIN', 'Pemasukan Lain', 'income', true),
  ('PENGELUARAN-OPERASIONAL', 'Pengeluaran Operasional', 'expense', true),
  ('PENGELUARAN-KEAMANAN', 'Pengeluaran Keamanan', 'expense', true),
  ('PEMASUKAN-PEMBALIKAN', 'Pemasukan Pembalikan', 'income', true),
  ('PENGELUARAN-PEMBALIKAN', 'Pengeluaran Pembalikan', 'expense', true)
on conflict (kode) do nothing;

insert into public.jenis_iuran (kode, nama, tipe, kantong_dana_id)
select 'KAS-RT-BULANAN', 'Kas RT Bulanan', 'monthly', kd.id
from public.kantong_dana kd
where kd.kode = 'DANA-IURAN-WARGA'
on conflict (kode) do nothing;

insert into public.pengaturan_rt (singleton)
values (true)
on conflict (singleton) do nothing;

create or replace view public.v_ringkasan_tagihan
with (security_invoker = true)
as
select
  t.id as tagihan_iuran_id,
  t.periode_iuran_id,
  t.keluarga_id,
  t.nominal_awal,
  coalesce(a.total_dibayar, 0)::bigint as total_dibayar,
  greatest(t.nominal_awal - coalesce(a.total_dibayar, 0), 0)::bigint as sisa_tagihan,
  t.jatuh_tempo,
  case
    when t.state = 'cancelled' then 'Dibatalkan'
    when t.state = 'invalid' then 'Tidak Berlaku'
    when greatest(t.nominal_awal - coalesce(a.total_dibayar, 0), 0) = 0 then 'Lunas'
    when coalesce(a.total_dibayar, 0) > 0 then 'Pembayaran Sebagian'
    when (now() at time zone 'Asia/Jakarta')::date > t.jatuh_tempo then 'Terlambat'
    else 'Belum Bayar'
  end as status_tagihan
from public.tagihan_iuran t
left join lateral (
  select sum(pa.nominal) as total_dibayar
  from public.pembayaran_iuran_alokasi pa
  join public.pembayaran_iuran p on p.id = pa.pembayaran_iuran_id
  where pa.tagihan_iuran_id = t.id
    and p.status = 'posted'
) a on true;

create or replace view public.v_saldo_akun_kas
with (security_invoker = true)
as
with opening as (
  select
    akun_kas_id,
    coalesce(sum(nominal_delta) filter (where is_initial), 0) as saldo_awal,
    coalesce(sum(nominal_delta) filter (where not is_initial), 0) as saldo_penyesuaian,
    bool_or(is_initial) as is_initialized
  from public.saldo_awal_kas
  where status = 'approved'
  group by akun_kas_id
),
movement as (
  select akun_kas_id,
         sum(case when arah = 'income' then nominal else -nominal end) as saldo_mutasi
  from public.transaksi_kas
  group by akun_kas_id
)
select
  a.id as akun_kas_id,
  a.kantong_dana_id,
  a.kanal,
  coalesce(o.saldo_awal, 0)::bigint as saldo_awal,
  coalesce(o.saldo_penyesuaian, 0)::bigint as saldo_penyesuaian,
  coalesce(m.saldo_mutasi, 0)::bigint as saldo_mutasi,
  coalesce(o.is_initialized, false) as is_initialized,
  (coalesce(o.saldo_awal, 0) + coalesce(o.saldo_penyesuaian, 0) + coalesce(m.saldo_mutasi, 0))::bigint as saldo_akhir
from public.akun_kas a
left join opening o on o.akun_kas_id = a.id
left join movement m on m.akun_kas_id = a.id;

create or replace view public.v_ringkasan_kantong_dana
with (security_invoker = true)
as
select
  kd.id as kantong_dana_id,
  kd.kode,
  kd.nama,
  coalesce(sum(s.saldo_akhir), 0)::bigint as saldo_akhir,
  coalesce(sum(s.saldo_awal), 0)::bigint as saldo_awal,
  coalesce(sum(s.saldo_penyesuaian), 0)::bigint as saldo_penyesuaian,
  coalesce(sum(s.saldo_mutasi), 0)::bigint as saldo_mutasi,
  coalesce(bool_and(s.is_initialized), false) as is_initialized
from public.kantong_dana kd
left join public.v_saldo_akun_kas s on s.kantong_dana_id = kd.id
group by kd.id, kd.kode, kd.nama;

create or replace view public.v_buku_kas
with (security_invoker = true)
as
select
  tr.id,
  tr.tanggal_transaksi,
  tr.arah,
  tr.nominal,
  tr.deskripsi,
  tr.source_type,
  tr.source_id,
  tr.akun_kas_id,
  ak.kanal,
  kd.id as kantong_dana_id,
  kd.nama as kantong_dana,
  kk.kode as kategori_kode,
  kk.nama as kategori,
  tr.dicatat_oleh,
  pr.display_name as nama_pencatat,
  tr.created_at
from public.transaksi_kas tr
join public.akun_kas ak on ak.id = tr.akun_kas_id
join public.kantong_dana kd on kd.id = ak.kantong_dana_id
left join public.kategori_kas kk on kk.id = tr.kategori_kas_id
left join public.profiles pr on pr.id = tr.dicatat_oleh;

-- All application tables are RLS protected. No anonymous access is granted.
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.audit_logs enable row level security;
alter table public.kantong_dana enable row level security;
alter table public.akun_kas enable row level security;
alter table public.kategori_kas enable row level security;
alter table public.keluarga enable row level security;
alter table public.anggota_keluarga enable row level security;
alter table public.jenis_iuran enable row level security;
alter table public.periode_iuran enable row level security;
alter table public.periode_iuran_penerima enable row level security;
alter table public.tagihan_iuran enable row level security;
alter table public.pembayaran_iuran enable row level security;
alter table public.pembayaran_iuran_alokasi enable row level security;
alter table public.saldo_awal_kas enable row level security;
alter table public.transfer_kas enable row level security;
alter table public.transaksi_kas enable row level security;
alter table public.financial_reversals enable row level security;
alter table public.pengaturan_rt enable row level security;
alter table public.susunan_pengurus_rt enable row level security;
alter table public.pengumuman_rt enable row level security;
alter table public.template_dokumen enable row level security;
alter table public.arsip_dokumen enable row level security;

create policy profiles_staff_read on public.profiles
for select to authenticated
using (
  id = (select auth.uid())
  or private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[])
);

create policy profiles_self_update on public.profiles
for update to authenticated
using (id = (select auth.uid()) or private.has_any_role(array['super_admin']::public.app_role[]))
with check (id = (select auth.uid()) or private.has_any_role(array['super_admin']::public.app_role[]));

create policy user_roles_read_own_or_admin on public.user_roles
for select to authenticated
using (user_id = (select auth.uid()) or private.has_any_role(array['super_admin']::public.app_role[]));

create policy user_roles_admin_insert on public.user_roles
for insert to authenticated
with check (private.has_any_role(array['super_admin']::public.app_role[]));

create policy user_roles_admin_update on public.user_roles
for update to authenticated
using (private.has_any_role(array['super_admin']::public.app_role[]))
with check (private.has_any_role(array['super_admin']::public.app_role[]));

create policy user_roles_admin_delete on public.user_roles
for delete to authenticated
using (private.has_any_role(array['super_admin']::public.app_role[]));

create policy audit_logs_scoped_read on public.audit_logs
for select to authenticated
using (
  private.has_any_role(array['super_admin','ketua_rt']::public.app_role[])
  or (private.has_any_role(array['bendahara']::public.app_role[]) and event_key like 'finance.%')
  or (private.has_any_role(array['sekretaris']::public.app_role[]) and (event_key like 'admin.%' or event_key like 'documents.%'))
  or actor_user_id = (select auth.uid())
);

create policy kantong_dana_staff_read on public.kantong_dana
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));

create policy akun_kas_staff_read on public.akun_kas
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));

create policy kategori_kas_staff_read on public.kategori_kas
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));
create policy kategori_kas_admin_insert on public.kategori_kas
for insert to authenticated with check (private.has_any_role(array['super_admin']::public.app_role[]));
create policy kategori_kas_admin_update on public.kategori_kas
for update to authenticated
using (private.has_any_role(array['super_admin']::public.app_role[]))
with check (private.has_any_role(array['super_admin']::public.app_role[]));

create policy keluarga_staff_read on public.keluarga
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));
create policy keluarga_staff_insert on public.keluarga
for insert to authenticated with check (private.has_any_role(array['super_admin','ketua_rt','sekretaris','admin_petugas']::public.app_role[]));
create policy keluarga_staff_update on public.keluarga
for update to authenticated
using (private.has_any_role(array['super_admin','ketua_rt','sekretaris','admin_petugas']::public.app_role[]))
with check (private.has_any_role(array['super_admin','ketua_rt','sekretaris','admin_petugas']::public.app_role[]));

create policy anggota_staff_read on public.anggota_keluarga
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));
create policy anggota_staff_insert on public.anggota_keluarga
for insert to authenticated with check (private.has_any_role(array['super_admin','ketua_rt','sekretaris','admin_petugas']::public.app_role[]));
create policy anggota_staff_update on public.anggota_keluarga
for update to authenticated
using (private.has_any_role(array['super_admin','ketua_rt','sekretaris','admin_petugas']::public.app_role[]))
with check (private.has_any_role(array['super_admin','ketua_rt','sekretaris','admin_petugas']::public.app_role[]));

create policy jenis_iuran_staff_read on public.jenis_iuran
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));
create policy jenis_iuran_finance_insert on public.jenis_iuran
for insert to authenticated with check (private.has_any_role(array['super_admin','bendahara']::public.app_role[]));
create policy jenis_iuran_finance_update on public.jenis_iuran
for update to authenticated
using (private.has_any_role(array['super_admin','bendahara']::public.app_role[]))
with check (private.has_any_role(array['super_admin','bendahara']::public.app_role[]));

create policy periode_iuran_staff_read on public.periode_iuran
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));
create policy periode_iuran_draft_insert on public.periode_iuran
for insert to authenticated
with check (
  status = 'draft'
  and private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[])
);
create policy periode_iuran_draft_update on public.periode_iuran
for update to authenticated
using (
  status = 'draft'
  and private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[])
)
with check (
  status = 'draft'
  and private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[])
);

create policy penerima_staff_read on public.periode_iuran_penerima
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));
create policy penerima_draft_insert on public.periode_iuran_penerima
for insert to authenticated
with check (
  private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[])
  and exists (select 1 from public.periode_iuran p where p.id = periode_iuran_id and p.status = 'draft')
);
create policy penerima_draft_delete on public.periode_iuran_penerima
for delete to authenticated
using (
  private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[])
  and exists (select 1 from public.periode_iuran p where p.id = periode_iuran_id and p.status = 'draft')
);

create policy tagihan_staff_read on public.tagihan_iuran
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));

create policy pembayaran_staff_read on public.pembayaran_iuran
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));
create policy pembayaran_alokasi_staff_read on public.pembayaran_iuran_alokasi
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));

create policy saldo_awal_finance_read on public.saldo_awal_kas
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara']::public.app_role[]));
create policy transfer_finance_read on public.transfer_kas
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara']::public.app_role[]));
create policy transaksi_finance_read on public.transaksi_kas
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','admin_petugas']::public.app_role[]));
create policy reversal_finance_read on public.financial_reversals
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara']::public.app_role[]));

create policy pengaturan_staff_read on public.pengaturan_rt
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));
create policy pengaturan_admin_update on public.pengaturan_rt
for update to authenticated
using (private.has_any_role(array['super_admin']::public.app_role[]))
with check (private.has_any_role(array['super_admin']::public.app_role[]));

create policy pengurus_staff_read on public.susunan_pengurus_rt
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));
create policy pengurus_secretary_insert on public.susunan_pengurus_rt
for insert to authenticated with check (private.has_any_role(array['super_admin','sekretaris']::public.app_role[]));
create policy pengurus_secretary_update on public.susunan_pengurus_rt
for update to authenticated
using (private.has_any_role(array['super_admin','sekretaris']::public.app_role[]))
with check (private.has_any_role(array['super_admin','sekretaris']::public.app_role[]));

create policy pengumuman_staff_read on public.pengumuman_rt
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));
create policy pengumuman_editor_insert on public.pengumuman_rt
for insert to authenticated with check (private.has_any_role(array['super_admin','ketua_rt','sekretaris']::public.app_role[]));
create policy pengumuman_editor_update on public.pengumuman_rt
for update to authenticated
using (private.has_any_role(array['super_admin','ketua_rt','sekretaris']::public.app_role[]))
with check (private.has_any_role(array['super_admin','ketua_rt','sekretaris']::public.app_role[]));

create policy template_staff_read on public.template_dokumen
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));
create policy template_editor_insert on public.template_dokumen
for insert to authenticated with check (private.has_any_role(array['super_admin','sekretaris']::public.app_role[]));
create policy template_editor_update on public.template_dokumen
for update to authenticated
using (private.has_any_role(array['super_admin','sekretaris']::public.app_role[]))
with check (private.has_any_role(array['super_admin','sekretaris']::public.app_role[]));

create policy arsip_staff_read on public.arsip_dokumen
for select to authenticated using (private.has_any_role(array['super_admin','ketua_rt','bendahara','sekretaris','admin_petugas']::public.app_role[]));
create policy arsip_editor_insert on public.arsip_dokumen
for insert to authenticated with check (private.has_any_role(array['super_admin','sekretaris']::public.app_role[]));

-- Explicit Data API grants: authenticated staff only. RLS remains mandatory.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public;

grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;
grant usage, select on sequence public.keluarga_kode_seq to authenticated;

grant update (display_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.user_roles to authenticated;

grant insert (kepala_keluarga, blok, nomor_rumah, alamat, no_hp, status) on public.keluarga to authenticated;
grant update (kepala_keluarga, blok, nomor_rumah, alamat, no_hp, status) on public.keluarga to authenticated;

grant insert (keluarga_id, nama, hubungan, catatan, is_active) on public.anggota_keluarga to authenticated;
grant update (nama, hubungan, catatan, is_active) on public.anggota_keluarga to authenticated;

grant insert (kode, nama, tipe, kantong_dana_id, is_active) on public.jenis_iuran to authenticated;
grant update (nama, tipe, kantong_dana_id, is_active) on public.jenis_iuran to authenticated;

grant insert (jenis_iuran_id, nama_periode, tanggal_mulai, tanggal_akhir, jatuh_tempo, nominal, catatan) on public.periode_iuran to authenticated;
grant update (jenis_iuran_id, nama_periode, tanggal_mulai, tanggal_akhir, jatuh_tempo, nominal, catatan) on public.periode_iuran to authenticated;

grant insert (periode_iuran_id, keluarga_id) on public.periode_iuran_penerima to authenticated;
grant delete on public.periode_iuran_penerima to authenticated;

grant insert (kode, nama, arah, is_active) on public.kategori_kas to authenticated;
grant update (nama, arah, is_active) on public.kategori_kas to authenticated;

grant update (nama_portal, tagline, rt, rw, kelurahan, kecamatan, kabupaten, provinsi, alamat_surat, kontak_rt) on public.pengaturan_rt to authenticated;

grant insert (kode_jabatan, jabatan, nama_pengurus, urutan, tampil_tanda_tangan, is_active, profile_id) on public.susunan_pengurus_rt to authenticated;
grant update (jabatan, nama_pengurus, urutan, tampil_tanda_tangan, is_active, profile_id) on public.susunan_pengurus_rt to authenticated;

grant insert (judul, isi, status, published_at) on public.pengumuman_rt to authenticated;
grant update (judul, isi, status, published_at) on public.pengumuman_rt to authenticated;

grant insert (nama_template, jenis_dokumen, isi_template, is_active) on public.template_dokumen to authenticated;
grant update (nama_template, jenis_dokumen, isi_template, is_active) on public.template_dokumen to authenticated;

grant insert (judul, jenis_dokumen, storage_path, mime_type, ukuran_byte, template_id, metadata, status) on public.arsip_dokumen to authenticated;

grant select on public.v_ringkasan_tagihan, public.v_saldo_akun_kas, public.v_ringkasan_kantong_dana, public.v_buku_kas to authenticated;
