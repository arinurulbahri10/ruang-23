-- Enforce per-user module permissions without replacing existing RLS policies.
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
  if not found then return true; end if;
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

do $$
declare
  item record;
  tbl text;
  mod text;
begin
  for item in
    select * from (values
      ('keluarga','keluarga'),('anggota_keluarga','keluarga'),
      ('periode_iuran','iuran'),('periode_iuran_penerima','iuran'),('tagihan_iuran','iuran'),('jenis_iuran','iuran'),
      ('pembayaran_iuran','pembayaran'),('pembayaran_iuran_alokasi','pembayaran'),
      ('transaksi_kas','buku_kas'),('akun_kas','buku_kas'),('transfer_kas','buku_kas'),('kategori_kas','buku_kas'),('saldo_awal_kas','buku_kas'),
      ('arsip_dokumen','arsip'),('template_dokumen','arsip'),
      ('pengaturan_rt','pengaturan'),('susunan_pengurus_rt','pengaturan'),
      ('pengumuman_rt','undangan')
    ) as m(table_name,module_key)
  loop
    tbl := item.table_name; mod := item.module_key;
    if exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=tbl and c.relkind='r' and c.relrowsecurity) then
      execute format('drop policy if exists module_permission_select on public.%I',tbl);
      execute format('drop policy if exists module_permission_insert on public.%I',tbl);
      execute format('drop policy if exists module_permission_update on public.%I',tbl);
      execute format('drop policy if exists module_permission_delete on public.%I',tbl);
      execute format('create policy module_permission_select on public.%I as restrictive for select to authenticated using (private.has_module_permission(%L,''view''))',tbl,mod);
      execute format('create policy module_permission_insert on public.%I as restrictive for insert to authenticated with check (private.has_module_permission(%L,''view'') and private.has_module_permission(%L,''add''))',tbl,mod,mod);
      execute format('create policy module_permission_update on public.%I as restrictive for update to authenticated using (private.has_module_permission(%L,''view'') and private.has_module_permission(%L,''edit'')) with check (private.has_module_permission(%L,''view'') and private.has_module_permission(%L,''edit''))',tbl,mod,mod,mod,mod);
      execute format('create policy module_permission_delete on public.%I as restrictive for delete to authenticated using (private.has_module_permission(%L,''view'') and private.has_module_permission(%L,''delete''))',tbl,mod,mod);
    end if;
  end loop;
end $$;

create or replace function public.catat_pembayaran_iuran(
  p_tanggal_bayar date, p_metode public.payment_method, p_akun_kas_id uuid,
  p_nominal bigint, p_alokasi jsonb, p_request_id uuid, p_catatan text default null
) returns uuid
language plpgsql
set search_path = ''
as $$
begin
  if not private.has_module_permission('pembayaran','add') then
    raise exception 'Akses mencatat pembayaran tidak diizinkan.';
  end if;
  return private.catat_pembayaran_iuran(p_tanggal_bayar,p_metode,p_akun_kas_id,p_nominal,p_alokasi,p_request_id,p_catatan);
end;
$$;

create or replace function public.catat_transaksi_kas(
  p_tanggal date, p_arah public.cash_direction, p_nominal bigint, p_akun_kas_id uuid,
  p_kategori_kas_id uuid, p_deskripsi text, p_request_id uuid
) returns uuid
language plpgsql
set search_path = ''
as $$
begin
  if not private.has_module_permission('buku_kas','add') then
    raise exception 'Akses mencatat transaksi kas tidak diizinkan.';
  end if;
  return private.catat_transaksi_kas(p_tanggal,p_arah,p_nominal,p_akun_kas_id,p_kategori_kas_id,p_deskripsi,p_request_id);
end;
$$;

create or replace function public.tutup_periode_iuran(p_periode_id uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
begin
  if not private.has_module_permission('iuran','approve') then
    raise exception 'Akses menutup periode iuran tidak diizinkan.';
  end if;
  return private.tutup_periode_iuran(p_periode_id);
end;
$$;
