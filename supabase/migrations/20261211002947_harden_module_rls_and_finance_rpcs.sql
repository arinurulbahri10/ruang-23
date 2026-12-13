-- Align table access with per-module permissions and close direct access to
-- SECURITY DEFINER finance implementation functions.
-- This migration is intentionally staged in Git only; apply only after review/approval.

begin;

-- Remove legacy role-only policies that OR together with module policies.
drop policy if exists akun_kas_staff_read on public.akun_kas;
drop policy if exists arsip_editor_insert on public.arsip_dokumen;
drop policy if exists arsip_staff_read on public.arsip_dokumen;
drop policy if exists kategori_kas_admin_insert on public.kategori_kas;
drop policy if exists kategori_kas_admin_update on public.kategori_kas;
drop policy if exists kategori_kas_staff_read on public.kategori_kas;
drop policy if exists keluarga_staff_insert on public.keluarga;
drop policy if exists keluarga_staff_read on public.keluarga;
drop policy if exists keluarga_staff_update on public.keluarga;
drop policy if exists pembayaran_staff_read on public.pembayaran_iuran;
drop policy if exists pembayaran_alokasi_staff_read on public.pembayaran_iuran_alokasi;
drop policy if exists periode_iuran_draft_insert on public.periode_iuran;
drop policy if exists periode_iuran_draft_update on public.periode_iuran;
drop policy if exists periode_iuran_staff_read on public.periode_iuran;
drop policy if exists tagihan_staff_read on public.tagihan_iuran;
drop policy if exists transaksi_finance_read on public.transaksi_kas;

-- Kategori is intentionally Super Admin-managed only. Keep module-based read
-- access, but prevent generic module permissions from granting writes.
drop policy if exists module_permission_insert on public.kategori_kas;
drop policy if exists module_permission_update on public.kategori_kas;
drop policy if exists module_permission_delete on public.kategori_kas;
create policy kategori_kas_super_admin_insert
  on public.kategori_kas for insert to authenticated
  with check (private.has_any_role(array['super_admin']::public.app_role[]));
create policy kategori_kas_super_admin_update
  on public.kategori_kas for update to authenticated
  using (private.has_any_role(array['super_admin']::public.app_role[]))
  with check (private.has_any_role(array['super_admin']::public.app_role[]));
create policy kategori_kas_super_admin_delete
  on public.kategori_kas for delete to authenticated
  using (private.has_any_role(array['super_admin']::public.app_role[]));

-- Private SECURITY DEFINER implementations must not be directly callable by
-- API users. Public RPC wrappers below are the only supported entry points.
revoke all on function private.ajukan_pembalikan(text, uuid, text, uuid) from public, anon, authenticated;
revoke all on function private.ajukan_saldo_awal(uuid, date, bigint, boolean, text, uuid) from public, anon, authenticated;
revoke all on function private.buat_transfer_kas(date, uuid, uuid, bigint, text, uuid) from public, anon, authenticated;
revoke all on function private.review_pembalikan(uuid, boolean, text) from public, anon, authenticated;
revoke all on function private.review_saldo_awal(uuid, boolean, text) from public, anon, authenticated;
revoke all on function private.publish_periode_iuran(uuid) from public, anon, authenticated;
revoke all on function private.catat_pembayaran_iuran(date, public.payment_method, uuid, bigint, jsonb, uuid, text) from public, anon, authenticated;
revoke all on function private.catat_transaksi_kas(date, public.cash_direction, bigint, uuid, uuid, text, uuid) from public, anon, authenticated;

-- SECURITY DEFINER wrappers execute with the trusted owner context; each
-- implementation still validates auth.uid(), active profile and/or role.
create or replace function public.ajukan_pembalikan(p_target_type text, p_target_id uuid, p_alasan text, p_request_id uuid)
returns uuid language sql security definer set search_path = ''
as $fn$ select private.ajukan_pembalikan(p_target_type,p_target_id,p_alasan,p_request_id); $fn$;

create or replace function public.ajukan_saldo_awal(p_akun_kas_id uuid, p_tanggal_efektif date, p_nominal_delta bigint, p_is_initial boolean, p_alasan text, p_request_id uuid)
returns uuid language sql security definer set search_path = ''
as $fn$ select private.ajukan_saldo_awal(p_akun_kas_id,p_tanggal_efektif,p_nominal_delta,p_is_initial,p_alasan,p_request_id); $fn$;

create or replace function public.buat_transfer_kas(p_tanggal date, p_akun_asal uuid, p_akun_tujuan uuid, p_nominal bigint, p_deskripsi text, p_request_id uuid)
returns uuid language sql security definer set search_path = ''
as $fn$ select private.buat_transfer_kas(p_tanggal,p_akun_asal,p_akun_tujuan,p_nominal,p_deskripsi,p_request_id); $fn$;

create or replace function public.review_pembalikan(p_reversal_id uuid, p_approve boolean, p_catatan text default null)
returns uuid language sql security definer set search_path = ''
as $fn$ select private.review_pembalikan(p_reversal_id,p_approve,p_catatan); $fn$;

create or replace function public.review_saldo_awal(p_saldo_awal_id uuid, p_approve boolean, p_catatan text default null)
returns uuid language sql security definer set search_path = ''
as $fn$ select private.review_saldo_awal(p_saldo_awal_id,p_approve,p_catatan); $fn$;

create or replace function public.publish_periode_iuran(p_periode_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $fn$
begin
  if not private.has_module_permission('iuran','approve') then
    raise exception 'Akses menerbitkan tagihan tidak diizinkan.';
  end if;
  return private.publish_periode_iuran(p_periode_id);
end;
$fn$;

create or replace function public.catat_pembayaran_iuran(p_tanggal_bayar date, p_metode public.payment_method, p_akun_kas_id uuid, p_nominal bigint, p_alokasi jsonb, p_request_id uuid, p_catatan text default null)
returns uuid language plpgsql security definer set search_path = ''
as $fn$
begin
  if not private.has_module_permission('pembayaran','add') then
    raise exception 'Akses mencatat pembayaran tidak diizinkan.';
  end if;
  return private.catat_pembayaran_iuran(p_tanggal_bayar,p_metode,p_akun_kas_id,p_nominal,p_alokasi,p_request_id,p_catatan);
end;
$fn$;

create or replace function public.catat_transaksi_kas(p_tanggal date, p_arah public.cash_direction, p_nominal bigint, p_akun_kas_id uuid, p_kategori_kas_id uuid, p_deskripsi text, p_request_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $fn$
begin
  if not private.has_module_permission('buku_kas','add') then
    raise exception 'Akses mencatat transaksi kas tidak diizinkan.';
  end if;
  return private.catat_transaksi_kas(p_tanggal,p_arah,p_nominal,p_akun_kas_id,p_kategori_kas_id,p_deskripsi,p_request_id);
end;
$fn$;

-- Explicitly restrict API execution of public RPC entry points to signed-in users.
revoke all on function public.ajukan_pembalikan(text, uuid, text, uuid) from public, anon;
revoke all on function public.ajukan_saldo_awal(uuid, date, bigint, boolean, text, uuid) from public, anon;
revoke all on function public.buat_transfer_kas(date, uuid, uuid, bigint, text, uuid) from public, anon;
revoke all on function public.review_pembalikan(uuid, boolean, text) from public, anon;
revoke all on function public.review_saldo_awal(uuid, boolean, text) from public, anon;
revoke all on function public.publish_periode_iuran(uuid) from public, anon;
revoke all on function public.catat_pembayaran_iuran(date, public.payment_method, uuid, bigint, jsonb, uuid, text) from public, anon;
revoke all on function public.catat_transaksi_kas(date, public.cash_direction, bigint, uuid, uuid, text, uuid) from public, anon;

grant execute on function public.ajukan_pembalikan(text, uuid, text, uuid) to authenticated;
grant execute on function public.ajukan_saldo_awal(uuid, date, bigint, boolean, text, uuid) to authenticated;
grant execute on function public.buat_transfer_kas(date, uuid, uuid, bigint, text, uuid) to authenticated;
grant execute on function public.review_pembalikan(uuid, boolean, text) to authenticated;
grant execute on function public.review_saldo_awal(uuid, boolean, text) to authenticated;
grant execute on function public.publish_periode_iuran(uuid) to authenticated;
grant execute on function public.catat_pembayaran_iuran(date, public.payment_method, uuid, bigint, jsonb, uuid, text) to authenticated;
grant execute on function public.catat_transaksi_kas(date, public.cash_direction, bigint, uuid, uuid, text, uuid) to authenticated;

commit;
