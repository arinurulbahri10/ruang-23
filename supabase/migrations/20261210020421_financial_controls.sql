-- Reconstructed from the live RUANG-23 database after migration 20261210020421.
alter table public.saldo_awal_kas add column if not exists request_id uuid unique;
alter table public.financial_reversals add column if not exists request_id uuid unique, add column if not exists review_note text;
create unique index if not exists saldo_awal_initial_pending_approved_uidx on public.saldo_awal_kas(akun_kas_id) where is_initial=true and status in ('pending_approval','approved');
CREATE OR REPLACE FUNCTION private.audit_row_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_old jsonb;
  v_new jsonb;
  v_entity_id uuid;
  v_event text;
begin
  if tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    if tg_table_name <> 'pengaturan_rt' then v_entity_id := old.id; end if;
    v_event := lower(tg_table_name) || '.deleted';
  elsif tg_op = 'INSERT' then
    v_new := to_jsonb(new);
    if tg_table_name <> 'pengaturan_rt' then v_entity_id := new.id; end if;
    v_event := lower(tg_table_name) || '.created';
  else
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    if tg_table_name <> 'pengaturan_rt' then v_entity_id := new.id; end if;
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
$function$


CREATE OR REPLACE FUNCTION private.ajukan_saldo_awal(p_akun_kas_id uuid, p_tanggal_efektif date, p_nominal_delta bigint, p_is_initial boolean, p_alasan text, p_request_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_id uuid;
  v_account_active boolean;
begin
  if v_actor is null or not private.has_any_role(array['super_admin','bendahara']::public.app_role[]) then
    raise exception 'Hanya Super Admin atau Bendahara yang dapat mengajukan saldo.';
  end if;
  if p_request_id is null or p_tanggal_efektif is null
     or length(btrim(coalesce(p_alasan,''))) < 5
     or (p_is_initial and p_nominal_delta < 0)
     or (not p_is_initial and p_nominal_delta = 0) then
    raise exception 'Data saldo awal tidak valid. Alasan minimal 5 karakter.';
  end if;

  select id into v_id from public.saldo_awal_kas where request_id=p_request_id;
  if v_id is not null then return v_id; end if;

  select is_active into v_account_active
  from public.akun_kas where id=p_akun_kas_id for update;
  if coalesce(v_account_active,false) is not true then
    raise exception 'Akun kas tidak aktif atau tidak ditemukan.';
  end if;

  if p_is_initial and exists (
    select 1 from public.saldo_awal_kas
    where akun_kas_id=p_akun_kas_id and is_initial=true
      and status in ('pending_approval','approved')
  ) then
    raise exception 'Saldo awal akun ini sudah diajukan atau disahkan.';
  end if;

  if not p_is_initial then
    if not exists (
      select 1 from public.saldo_awal_kas
      where akun_kas_id=p_akun_kas_id and is_initial=true and status='approved'
    ) then
      raise exception 'Saldo awal pertama harus disahkan sebelum penyesuaian.';
    end if;
  end if;

  insert into public.saldo_awal_kas(
    akun_kas_id,tanggal_efektif,nominal_delta,is_initial,status,alasan,dibuat_oleh,request_id
  ) values (
    p_akun_kas_id,p_tanggal_efektif,p_nominal_delta,p_is_initial,'pending_approval',btrim(p_alasan),v_actor,p_request_id
  ) returning id into v_id;

  insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,reason,after_data)
  values(v_actor,'finance.opening_balance_requested','saldo_awal_kas',v_id,btrim(p_alasan),
    jsonb_build_object('account_id',p_akun_kas_id,'effective_date',p_tanggal_efektif,
      'amount_delta',p_nominal_delta,'is_initial',p_is_initial));

  return v_id;
end;
$function$


CREATE OR REPLACE FUNCTION private.review_saldo_awal(p_saldo_awal_id uuid, p_approve boolean, p_catatan text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_row public.saldo_awal_kas%rowtype;
  v_current_balance bigint;
begin
  if v_actor is null or not private.has_any_role(array['super_admin','ketua_rt']::public.app_role[]) then
    raise exception 'Hanya Ketua RT atau Super Admin yang dapat memeriksa saldo.';
  end if;

  select * into v_row from public.saldo_awal_kas where id=p_saldo_awal_id for update;
  if not found or v_row.status <> 'pending_approval' then
    raise exception 'Pengajuan saldo tidak ditemukan atau sudah diproses.';
  end if;
  if v_row.dibuat_oleh = v_actor then
    raise exception 'Pengaju tidak boleh menyetujui pengajuannya sendiri.';
  end if;
  if p_approve is null then raise exception 'Keputusan persetujuan wajib dipilih.'; end if;

  if p_approve then
    if not v_row.is_initial then
      select saldo_akhir into v_current_balance
      from public.v_saldo_akun_kas where akun_kas_id=v_row.akun_kas_id;
      if coalesce(v_current_balance,0) + v_row.nominal_delta < 0 then
        raise exception 'Penyesuaian ditolak karena membuat saldo akun menjadi negatif.';
      end if;
    end if;

    update public.saldo_awal_kas
    set status='approved',disetujui_oleh=v_actor
    where id=p_saldo_awal_id;
  else
    if length(btrim(coalesce(p_catatan,''))) < 5 then
      raise exception 'Alasan penolakan minimal 5 karakter.';
    end if;
    update public.saldo_awal_kas
    set status='rejected',disetujui_oleh=v_actor
    where id=p_saldo_awal_id;
  end if;

  insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,reason,after_data)
  values(v_actor,case when p_approve then 'finance.opening_balance_approved' else 'finance.opening_balance_rejected' end,
    'saldo_awal_kas',p_saldo_awal_id,nullif(btrim(coalesce(p_catatan,'')),''),
    jsonb_build_object('decision',case when p_approve then 'approved' else 'rejected' end,
      'requester_id',v_row.dibuat_oleh,'account_id',v_row.akun_kas_id,'amount_delta',v_row.nominal_delta));

  return p_saldo_awal_id;
end;
$function$


CREATE OR REPLACE FUNCTION private.ajukan_pembalikan(p_target_type text, p_target_id uuid, p_alasan text, p_request_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_id uuid;
  v_exists boolean := false;
begin
  if v_actor is null or not private.has_any_role(array['super_admin','bendahara']::public.app_role[]) then
    raise exception 'Hanya Bendahara atau Super Admin yang dapat mengajukan pembalikan.';
  end if;
  if p_request_id is null or length(btrim(coalesce(p_alasan,''))) < 5 then
    raise exception 'ID permintaan dan alasan pembalikan wajib diisi.';
  end if;

  select id into v_id from public.financial_reversals where request_id=p_request_id;
  if v_id is not null then return v_id; end if;

  case p_target_type
    when 'payment' then
      select exists(select 1 from public.pembayaran_iuran where id=p_target_id and status='posted') into v_exists;
    when 'transaction' then
      select exists(select 1 from public.transaksi_kas where id=p_target_id and source_type='manual') into v_exists;
    when 'opening_balance' then
      select exists(select 1 from public.saldo_awal_kas where id=p_target_id and status='approved') into v_exists;
    when 'transfer' then
      select exists(select 1 from public.transfer_kas where id=p_target_id and status='posted') into v_exists;
    else
      raise exception 'Jenis objek pembalikan tidak dikenal.';
  end case;

  if not coalesce(v_exists,false) then
    raise exception 'Transaksi tidak ditemukan, tidak aktif, atau tidak dapat dibalik.';
  end if;

  insert into public.financial_reversals(target_type,target_id,reason,status,requested_by,request_id)
  values(p_target_type,p_target_id,btrim(p_alasan),'pending_approval',v_actor,p_request_id)
  returning id into v_id;

  insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,reason,after_data)
  values(v_actor,'finance.reversal_requested','financial_reversals',v_id,btrim(p_alasan),
    jsonb_build_object('target_type',p_target_type,'target_id',p_target_id));

  return v_id;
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

CREATE OR REPLACE FUNCTION public.ajukan_saldo_awal(p_akun_kas_id uuid, p_tanggal_efektif date, p_nominal_delta bigint, p_is_initial boolean, p_alasan text, p_request_id uuid)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.ajukan_saldo_awal(p_akun_kas_id,p_tanggal_efektif,p_nominal_delta,p_is_initial,p_alasan,p_request_id); $function$


CREATE OR REPLACE FUNCTION public.review_saldo_awal(p_saldo_awal_id uuid, p_approve boolean, p_catatan text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.review_saldo_awal(p_saldo_awal_id,p_approve,p_catatan); $function$


CREATE OR REPLACE FUNCTION public.ajukan_pembalikan(p_target_type text, p_target_id uuid, p_alasan text, p_request_id uuid)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.ajukan_pembalikan(p_target_type,p_target_id,p_alasan,p_request_id); $function$


CREATE OR REPLACE FUNCTION public.review_pembalikan(p_reversal_id uuid, p_approve boolean, p_catatan text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.review_pembalikan(p_reversal_id,p_approve,p_catatan); $function$

revoke all on function private.audit_row_change() from public,anon,authenticated;
revoke all on function private.ajukan_saldo_awal(uuid,date,bigint,boolean,text,uuid) from public,anon,authenticated;
revoke all on function private.review_saldo_awal(uuid,boolean,text) from public,anon,authenticated;
revoke all on function private.ajukan_pembalikan(text,uuid,text,uuid) from public,anon,authenticated;
revoke all on function private.review_pembalikan(uuid,boolean,text) from public,anon,authenticated;
grant execute on function private.ajukan_saldo_awal(uuid,date,bigint,boolean,text,uuid) to authenticated;
grant execute on function private.review_saldo_awal(uuid,boolean,text) to authenticated;
grant execute on function private.ajukan_pembalikan(text,uuid,text,uuid) to authenticated;
grant execute on function private.review_pembalikan(uuid,boolean,text) to authenticated;
revoke all on function public.ajukan_saldo_awal(uuid,date,bigint,boolean,text,uuid) from public,anon;
revoke all on function public.review_saldo_awal(uuid,boolean,text) from public,anon;
revoke all on function public.ajukan_pembalikan(text,uuid,text,uuid) from public,anon;
revoke all on function public.review_pembalikan(uuid,boolean,text) from public,anon;
grant execute on function public.ajukan_saldo_awal(uuid,date,bigint,boolean,text,uuid) to authenticated;
grant execute on function public.review_saldo_awal(uuid,boolean,text) to authenticated;
grant execute on function public.ajukan_pembalikan(text,uuid,text,uuid) to authenticated;
grant execute on function public.review_pembalikan(uuid,boolean,text) to authenticated;
