-- Reconstructed from the live RUANG-23 database after migration 20261210020505.
CREATE OR REPLACE FUNCTION private.catat_transaksi_kas(p_tanggal date, p_arah cash_direction, p_nominal bigint, p_akun_kas_id uuid, p_kategori_kas_id uuid, p_deskripsi text, p_request_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_id uuid;
  v_category_direction public.category_direction;
  v_balance bigint;
begin
  if v_actor is null or not private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[]) then
    raise exception 'Akses tidak diizinkan.';
  end if;
  if p_nominal<=0 or p_request_id is null or length(btrim(coalesce(p_deskripsi,'')))=0 then
    raise exception 'Data transaksi tidak valid.';
  end if;

  select id into v_id from public.transaksi_kas where request_id=p_request_id;
  if v_id is not null then return v_id; end if;

  perform 1 from public.akun_kas where id=p_akun_kas_id and is_active=true for update;
  if not found then raise exception 'Akun kas tidak aktif atau tidak ditemukan.'; end if;

  select arah into v_category_direction from public.kategori_kas
  where id=p_kategori_kas_id and is_active=true;
  if v_category_direction is null or v_category_direction::text<>p_arah::text then
    raise exception 'Kategori kas tidak sesuai dengan arah transaksi.';
  end if;

  if p_arah='expense' then
    select saldo_akhir into v_balance from public.v_saldo_akun_kas where akun_kas_id=p_akun_kas_id;
    if coalesce(v_balance,0)<p_nominal then
      raise exception 'Saldo akun kas tidak mencukupi untuk pengeluaran ini.';
    end if;
  end if;

  insert into public.transaksi_kas(tanggal_transaksi,arah,nominal,akun_kas_id,kategori_kas_id,deskripsi,dicatat_oleh,source_type,request_id)
  values(p_tanggal,p_arah,p_nominal,p_akun_kas_id,p_kategori_kas_id,btrim(p_deskripsi),v_actor,'manual',p_request_id)
  returning id into v_id;

  insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,after_data)
  values(v_actor,'finance.cash_transaction_posted','transaksi_kas',v_id,
    jsonb_build_object('direction',p_arah,'amount',p_nominal,'account_id',p_akun_kas_id,'category_id',p_kategori_kas_id));
  return v_id;
end;
$function$


CREATE OR REPLACE FUNCTION private.buat_transfer_kas(p_tanggal date, p_akun_asal uuid, p_akun_tujuan uuid, p_nominal bigint, p_deskripsi text, p_request_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_transfer_id uuid;
  v_from_pocket uuid;
  v_to_pocket uuid;
  v_balance bigint;
begin
  if v_actor is null or not private.has_any_role(array['super_admin','bendahara']::public.app_role[]) then
    raise exception 'Akses tidak diizinkan.';
  end if;
  if p_nominal<=0 or p_akun_asal=p_akun_tujuan or p_request_id is null
     or length(btrim(coalesce(p_deskripsi,'')))=0 then
    raise exception 'Data transfer tidak valid.';
  end if;

  select id into v_transfer_id from public.transfer_kas where request_id=p_request_id;
  if v_transfer_id is not null then return v_transfer_id; end if;

  select kantong_dana_id into v_from_pocket from public.akun_kas
  where id=p_akun_asal and is_active=true for update;
  select kantong_dana_id into v_to_pocket from public.akun_kas
  where id=p_akun_tujuan and is_active=true for update;
  if v_from_pocket is null or v_to_pocket is null then
    raise exception 'Akun asal atau tujuan tidak aktif.';
  end if;
  if v_from_pocket<>v_to_pocket then
    raise exception 'Transfer hanya diperbolehkan antar kanal dalam kantong dana yang sama.';
  end if;

  select saldo_akhir into v_balance from public.v_saldo_akun_kas where akun_kas_id=p_akun_asal;
  if coalesce(v_balance,0)<p_nominal then
    raise exception 'Saldo akun asal tidak mencukupi untuk transfer.';
  end if;

  insert into public.transfer_kas(tanggal_transfer,akun_asal_id,akun_tujuan_id,nominal,deskripsi,dibuat_oleh,request_id)
  values(p_tanggal,p_akun_asal,p_akun_tujuan,p_nominal,btrim(p_deskripsi),v_actor,p_request_id)
  returning id into v_transfer_id;

  insert into public.transaksi_kas(tanggal_transaksi,arah,nominal,akun_kas_id,kategori_kas_id,deskripsi,dicatat_oleh,source_type,source_id,transfer_id,request_id)
  values
    (p_tanggal,'expense',p_nominal,p_akun_asal,null,'Transfer keluar: '||btrim(p_deskripsi),v_actor,'transfer',v_transfer_id,v_transfer_id,gen_random_uuid()),
    (p_tanggal,'income',p_nominal,p_akun_tujuan,null,'Transfer masuk: '||btrim(p_deskripsi),v_actor,'transfer',v_transfer_id,v_transfer_id,gen_random_uuid());

  insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,after_data)
  values(v_actor,'finance.transfer_posted','transfer_kas',v_transfer_id,
    jsonb_build_object('from',p_akun_asal,'to',p_akun_tujuan,'amount',p_nominal));
  return v_transfer_id;
end;
$function$


CREATE OR REPLACE FUNCTION private.review_pembalikan(p_reversal_id uuid, p_approve boolean, p_catatan text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_rev public.financial_reversals%rowtype;
  v_payment public.pembayaran_iuran%rowtype;
  v_transaction public.transaksi_kas%rowtype;
  v_transfer public.transfer_kas%rowtype;
  v_opening public.saldo_awal_kas%rowtype;
  v_category uuid;
  v_reverse_direction public.cash_direction;
  v_balance bigint;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if v_actor is null or not private.has_any_role(array['super_admin','ketua_rt']::public.app_role[]) then
    raise exception 'Hanya Ketua RT atau Super Admin yang dapat memeriksa pembalikan.';
  end if;

  select * into v_rev from public.financial_reversals where id=p_reversal_id for update;
  if not found or v_rev.status<>'pending_approval' then
    raise exception 'Pengajuan pembalikan tidak ditemukan atau sudah diproses.';
  end if;
  if v_rev.requested_by=v_actor then raise exception 'Pengaju tidak boleh menyetujui pengajuannya sendiri.'; end if;

  if not p_approve then
    if length(btrim(coalesce(p_catatan,'')))<5 then raise exception 'Alasan penolakan minimal 5 karakter.'; end if;
    update public.financial_reversals set status='rejected',approved_by=v_actor,approved_at=now(),review_note=btrim(p_catatan)
    where id=p_reversal_id;
    insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,reason,after_data)
    values(v_actor,'finance.reversal_rejected','financial_reversals',p_reversal_id,btrim(p_catatan),
      jsonb_build_object('target_type',v_rev.target_type,'target_id',v_rev.target_id));
    return p_reversal_id;
  end if;

  case v_rev.target_type
    when 'payment' then
      select * into v_payment from public.pembayaran_iuran where id=v_rev.target_id for update;
      if not found or v_payment.status<>'posted' then raise exception 'Pembayaran sudah tidak aktif.'; end if;
      select saldo_akhir into v_balance from public.v_saldo_akun_kas where akun_kas_id=v_payment.akun_kas_id;
      if coalesce(v_balance,0)<v_payment.nominal then
        raise exception 'Saldo akun kas tidak mencukupi untuk membalik pembayaran.';
      end if;
      select id into v_category from public.kategori_kas where kode='PENGELUARAN-PEMBALIKAN' and is_active=true;
      if v_category is null then raise exception 'Kategori pengeluaran pembalikan belum tersedia.'; end if;
      update public.pembayaran_iuran set status='reversed' where id=v_payment.id;
      insert into public.transaksi_kas(tanggal_transaksi,arah,nominal,akun_kas_id,kategori_kas_id,deskripsi,dicatat_oleh,source_type,source_id,request_id)
      values(v_today,'expense',v_payment.nominal,v_payment.akun_kas_id,v_category,
        'Pembalikan kwitansi '||v_payment.nomor_kwitansi||' · '||v_rev.reason,
        v_actor,'payment_reversal',p_reversal_id,gen_random_uuid());

    when 'transaction' then
      select * into v_transaction from public.transaksi_kas where id=v_rev.target_id for update;
      if not found or v_transaction.source_type<>'manual' then raise exception 'Transaksi manual sudah tidak aktif.'; end if;
      v_reverse_direction := case when v_transaction.arah='income' then 'expense'::public.cash_direction else 'income'::public.cash_direction end;
      if v_reverse_direction='expense' then
        select saldo_akhir into v_balance from public.v_saldo_akun_kas where akun_kas_id=v_transaction.akun_kas_id;
        if coalesce(v_balance,0)<v_transaction.nominal then
          raise exception 'Saldo akun kas tidak mencukupi untuk membalik transaksi pemasukan.';
        end if;
      end if;
      select id into v_category from public.kategori_kas
      where kode=case when v_reverse_direction='income' then 'PEMASUKAN-PEMBALIKAN' else 'PENGELUARAN-PEMBALIKAN' end and is_active=true;
      if v_category is null then raise exception 'Kategori pembalikan belum tersedia.'; end if;
      insert into public.transaksi_kas(tanggal_transaksi,arah,nominal,akun_kas_id,kategori_kas_id,deskripsi,dicatat_oleh,source_type,source_id,request_id)
      values(v_today,v_reverse_direction,v_transaction.nominal,v_transaction.akun_kas_id,v_category,
        'Pembalikan transaksi #'||v_transaction.id::text||' · '||v_rev.reason,
        v_actor,'transaction_reversal',p_reversal_id,gen_random_uuid());

    when 'transfer' then
      select * into v_transfer from public.transfer_kas where id=v_rev.target_id for update;
      if not found or v_transfer.status<>'posted' then raise exception 'Transfer sudah tidak aktif.'; end if;
      select saldo_akhir into v_balance from public.v_saldo_akun_kas where akun_kas_id=v_transfer.akun_tujuan_id;
      if coalesce(v_balance,0)<v_transfer.nominal then
        raise exception 'Saldo akun tujuan tidak mencukupi untuk membalik transfer.';
      end if;
      update public.transfer_kas set status='reversed' where id=v_transfer.id;
      insert into public.transaksi_kas(tanggal_transaksi,arah,nominal,akun_kas_id,kategori_kas_id,deskripsi,dicatat_oleh,source_type,source_id,transfer_id,request_id)
      values
        (v_today,'income',v_transfer.nominal,v_transfer.akun_asal_id,null,'Pembalikan transfer masuk kembali ke akun asal · '||v_rev.reason,v_actor,'transfer',v_transfer.id,v_transfer.id,gen_random_uuid()),
        (v_today,'expense',v_transfer.nominal,v_transfer.akun_tujuan_id,null,'Pembalikan transfer keluar dari akun tujuan · '||v_rev.reason,v_actor,'transfer',v_transfer.id,v_transfer.id,gen_random_uuid());

    when 'opening_balance' then
      select * into v_opening from public.saldo_awal_kas where id=v_rev.target_id for update;
      if not found or v_opening.status<>'approved' then raise exception 'Saldo awal sudah tidak aktif.'; end if;
      select saldo_akhir into v_balance from public.v_saldo_akun_kas where akun_kas_id=v_opening.akun_kas_id;
      if coalesce(v_balance,0)<v_opening.nominal_delta then
        raise exception 'Saldo akun sudah terpakai; pembalikan saldo awal akan membuat saldo negatif.';
      end if;
      insert into public.saldo_awal_kas(
        akun_kas_id,tanggal_efektif,nominal_delta,is_initial,status,alasan,dibuat_oleh,disetujui_oleh
      ) values(
        v_opening.akun_kas_id,v_today,-v_opening.nominal_delta,false,'approved',
        'Pembalikan saldo #'||v_opening.id::text||' · '||v_rev.reason,v_actor,v_actor
      );
  end case;

  update public.financial_reversals set status='applied',applied_at=now() where id=p_reversal_id;
  insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,reason,after_data)
  values(v_actor,'finance.reversal_applied','financial_reversals',p_reversal_id,v_rev.reason,
    jsonb_build_object('target_type',v_rev.target_type,'target_id',v_rev.target_id));
  return p_reversal_id;
end;
$function$

