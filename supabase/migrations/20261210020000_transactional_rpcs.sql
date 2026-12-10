-- RUANG 23 transactional RPCs: billing publication, payments, cash entries and transfers.
create sequence public.nomor_kwitansi_seq start 1;

create or replace function private.publish_periode_iuran(p_periode_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_period public.periode_iuran%rowtype;
  v_count integer;
  v_actor uuid := auth.uid();
begin
  if v_actor is null or not private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[]) then
    raise exception 'Akses tidak diizinkan.';
  end if;

  select * into v_period
  from public.periode_iuran
  where id = p_periode_id
  for update;

  if not found or v_period.status <> 'draft' then
    raise exception 'Periode tidak ditemukan atau bukan berstatus draft.';
  end if;

  select count(*) into v_count
  from public.periode_iuran_penerima r
  join public.keluarga k on k.id = r.keluarga_id
  where r.periode_iuran_id = p_periode_id
    and k.status = 'active';

  if v_count = 0 then
    raise exception 'Pilih minimal satu keluarga aktif sebelum menerbitkan tagihan.';
  end if;

  insert into public.tagihan_iuran (periode_iuran_id, keluarga_id, nominal_awal, jatuh_tempo)
  select r.periode_iuran_id, r.keluarga_id, v_period.nominal, v_period.jatuh_tempo
  from public.periode_iuran_penerima r
  join public.keluarga k on k.id = r.keluarga_id and k.status = 'active'
  where r.periode_iuran_id = p_periode_id;

  update public.periode_iuran
  set status = 'published', published_by = v_actor, published_at = now(), updated_at = now()
  where id = p_periode_id;

  insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,after_data)
  values (v_actor,'billing.period_published','periode_iuran',p_periode_id,
    jsonb_build_object('nominal',v_period.nominal,'recipient_count',v_count,'published_at',now()));

  return p_periode_id;
end;
$fn$;

create or replace function private.catat_pembayaran_iuran(
  p_tanggal_bayar date,
  p_metode public.payment_method,
  p_akun_kas_id uuid,
  p_nominal bigint,
  p_alokasi jsonb,
  p_request_id uuid,
  p_catatan text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_actor uuid := auth.uid();
  v_payment_id uuid;
  v_receipt text;
  v_account_pocket uuid;
  v_account_channel public.account_channel;
  v_item record;
  v_bill_amount bigint;
  v_bill_paid bigint;
  v_bill_state public.bill_state;
  v_period_status public.period_status;
  v_bill_pocket uuid;
  v_total bigint;
  v_allocated bigint := 0;
  v_income_category uuid;
begin
  if v_actor is null or not private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[]) then
    raise exception 'Akses tidak diizinkan.';
  end if;
  if p_nominal <= 0 or p_request_id is null or jsonb_typeof(p_alokasi) <> 'array' or jsonb_array_length(p_alokasi) = 0 then
    raise exception 'Data pembayaran tidak lengkap atau tidak valid.';
  end if;

  select id into v_payment_id from public.pembayaran_iuran where request_id = p_request_id;
  if v_payment_id is not null then return v_payment_id; end if;

  select a.kantong_dana_id, a.kanal
  into v_account_pocket, v_account_channel
  from public.akun_kas a
  where a.id = p_akun_kas_id and a.is_active = true;
  if v_account_pocket is null then raise exception 'Akun kas tidak aktif atau tidak ditemukan.'; end if;

  if (p_metode = 'tunai' and v_account_channel <> 'tunai')
     or (p_metode = 'qris' and v_account_channel <> 'bank') then
    raise exception 'Metode pembayaran tidak sesuai dengan akun kas.';
  end if;

  select sum((x.nominal)::bigint) into v_total
  from jsonb_to_recordset(p_alokasi) as x(tagihan_iuran_id uuid, nominal bigint);
  if v_total is null or v_total <> p_nominal then
    raise exception 'Total alokasi harus sama dengan nominal pembayaran.';
  end if;

  select id into v_income_category from public.kategori_kas where kode = 'PEMASUKAN-IURAN' and is_active = true;
  if v_income_category is null then raise exception 'Kategori Pemasukan Iuran belum tersedia.'; end if;

  v_receipt := 'R23-' || to_char((now() at time zone 'Asia/Jakarta')::date,'YYYYMMDD') || '-' || lpad(nextval('public.nomor_kwitansi_seq')::text,6,'0');

  insert into public.pembayaran_iuran(nomor_kwitansi,tanggal_bayar,metode,akun_kas_id,nominal,status,catatan,request_id,dicatat_oleh)
  values(v_receipt,p_tanggal_bayar,p_metode,p_akun_kas_id,p_nominal,'posted',p_catatan,p_request_id,v_actor)
  returning id into v_payment_id;

  for v_item in
    select x.tagihan_iuran_id, x.nominal
    from jsonb_to_recordset(p_alokasi) as x(tagihan_iuran_id uuid, nominal bigint)
    order by x.tagihan_iuran_id
  loop
    if v_item.nominal is null or v_item.nominal <= 0 then raise exception 'Nominal alokasi harus lebih dari nol.'; end if;

    select t.nominal_awal,t.state,pi.status,ji.kantong_dana_id
    into v_bill_amount,v_bill_state,v_period_status,v_bill_pocket
    from public.tagihan_iuran t
    join public.periode_iuran pi on pi.id=t.periode_iuran_id
    join public.jenis_iuran ji on ji.id=pi.jenis_iuran_id
    where t.id=v_item.tagihan_iuran_id
    for update of t;

    if v_bill_amount is null or v_bill_state <> 'active' or v_period_status <> 'published' then
      raise exception 'Tagihan tidak aktif atau periodenya tidak menerima pembayaran.';
    end if;
    if v_bill_pocket <> v_account_pocket then
      raise exception 'Satu pembayaran hanya dapat dialokasikan ke tagihan dari kantong dana yang sama.';
    end if;

    select coalesce(sum(pa.nominal),0) into v_bill_paid
    from public.pembayaran_iuran_alokasi pa
    join public.pembayaran_iuran p on p.id=pa.pembayaran_iuran_id
    where pa.tagihan_iuran_id=v_item.tagihan_iuran_id and p.status='posted';

    if v_item.nominal > v_bill_amount-v_bill_paid then
      raise exception 'Nominal alokasi melebihi sisa tagihan.';
    end if;

    insert into public.pembayaran_iuran_alokasi(pembayaran_iuran_id,tagihan_iuran_id,nominal)
    values(v_payment_id,v_item.tagihan_iuran_id,v_item.nominal);
    v_allocated := v_allocated + v_item.nominal;
  end loop;

  if v_allocated <> p_nominal then raise exception 'Total alokasi tidak sesuai.'; end if;

  insert into public.transaksi_kas(tanggal_transaksi,arah,nominal,akun_kas_id,kategori_kas_id,deskripsi,dicatat_oleh,source_type,source_id,request_id)
  values(p_tanggal_bayar,'income',p_nominal,p_akun_kas_id,v_income_category,'Pembayaran iuran '||v_receipt,v_actor,'payment',v_payment_id,gen_random_uuid());

  insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,after_data)
  values(v_actor,'finance.payment_posted','pembayaran_iuran',v_payment_id,
    jsonb_build_object('receipt',v_receipt,'amount',p_nominal,'method',p_metode,'account_id',p_akun_kas_id));

  return v_payment_id;
end;
$fn$;

create or replace function private.catat_transaksi_kas(
  p_tanggal date,
  p_arah public.cash_direction,
  p_nominal bigint,
  p_akun_kas_id uuid,
  p_kategori_kas_id uuid,
  p_deskripsi text,
  p_request_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_actor uuid := auth.uid();
  v_id uuid;
  v_category_direction public.category_direction;
begin
  if v_actor is null or not private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[]) then
    raise exception 'Akses tidak diizinkan.';
  end if;
  if p_nominal <= 0 or p_request_id is null or length(btrim(coalesce(p_deskripsi,'')))=0 then
    raise exception 'Data transaksi tidak valid.';
  end if;

  select id into v_id from public.transaksi_kas where request_id=p_request_id;
  if v_id is not null then return v_id; end if;

  select arah into v_category_direction from public.kategori_kas
  where id=p_kategori_kas_id and is_active=true;
  if v_category_direction is null or v_category_direction::text <> p_arah::text then
    raise exception 'Kategori kas tidak sesuai dengan arah transaksi.';
  end if;

  insert into public.transaksi_kas(tanggal_transaksi,arah,nominal,akun_kas_id,kategori_kas_id,deskripsi,dicatat_oleh,source_type,request_id)
  values(p_tanggal,p_arah,p_nominal,p_akun_kas_id,p_kategori_kas_id,btrim(p_deskripsi),v_actor,'manual',p_request_id)
  returning id into v_id;

  insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,after_data)
  values(v_actor,'finance.cash_transaction_posted','transaksi_kas',v_id,
    jsonb_build_object('direction',p_arah,'amount',p_nominal,'account_id',p_akun_kas_id,'category_id',p_kategori_kas_id));

  return v_id;
end;
$fn$;

create or replace function private.buat_transfer_kas(
  p_tanggal date,
  p_akun_asal uuid,
  p_akun_tujuan uuid,
  p_nominal bigint,
  p_deskripsi text,
  p_request_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_actor uuid := auth.uid();
  v_transfer_id uuid;
begin
  if v_actor is null or not private.has_any_role(array['super_admin','bendahara']::public.app_role[]) then
    raise exception 'Akses tidak diizinkan.';
  end if;
  if p_nominal<=0 or p_akun_asal=p_akun_tujuan or p_request_id is null then
    raise exception 'Data transfer tidak valid.';
  end if;

  select id into v_transfer_id from public.transfer_kas where request_id=p_request_id;
  if v_transfer_id is not null then return v_transfer_id; end if;

  perform 1 from public.akun_kas where id in (p_akun_asal,p_akun_tujuan) and is_active=true;
  if (select count(*) from public.akun_kas where id in (p_akun_asal,p_akun_tujuan) and is_active=true)<>2 then
    raise exception 'Akun asal atau tujuan tidak aktif.';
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
$fn$;

create or replace function private.tutup_periode_iuran(p_periode_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_actor uuid := auth.uid();
  v_status public.period_status;
begin
  if v_actor is null or not private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[]) then
    raise exception 'Akses tidak diizinkan.';
  end if;
  select status into v_status from public.periode_iuran where id=p_periode_id for update;
  if v_status <> 'published' then raise exception 'Hanya periode terbit yang dapat ditutup.'; end if;

  update public.periode_iuran
  set status='closed',closed_by=v_actor,closed_at=now(),updated_at=now()
  where id=p_periode_id;

  insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,after_data)
  values(v_actor,'billing.period_closed','periode_iuran',p_periode_id,jsonb_build_object('closed_at',now()));

  return p_periode_id;
end;
$fn$;

revoke all on function private.publish_periode_iuran(uuid) from public,anon,authenticated;
revoke all on function private.catat_pembayaran_iuran(date,public.payment_method,uuid,bigint,jsonb,uuid,text) from public,anon,authenticated;
revoke all on function private.catat_transaksi_kas(date,public.cash_direction,bigint,uuid,uuid,text,uuid) from public,anon,authenticated;
revoke all on function private.buat_transfer_kas(date,uuid,uuid,bigint,text,uuid) from public,anon,authenticated;
revoke all on function private.tutup_periode_iuran(uuid) from public,anon,authenticated;
grant execute on function private.publish_periode_iuran(uuid) to authenticated;
grant execute on function private.catat_pembayaran_iuran(date,public.payment_method,uuid,bigint,jsonb,uuid,text) to authenticated;
grant execute on function private.catat_transaksi_kas(date,public.cash_direction,bigint,uuid,uuid,text,uuid) to authenticated;
grant execute on function private.buat_transfer_kas(date,uuid,uuid,bigint,text,uuid) to authenticated;
grant execute on function private.tutup_periode_iuran(uuid) to authenticated;

create or replace function public.publish_periode_iuran(p_periode_id uuid)
returns uuid language sql security invoker set search_path=''
as $$ select private.publish_periode_iuran(p_periode_id); $$;

create or replace function public.catat_pembayaran_iuran(
  p_tanggal_bayar date,p_metode public.payment_method,p_akun_kas_id uuid,
  p_nominal bigint,p_alokasi jsonb,p_request_id uuid,p_catatan text default null
)
returns uuid language sql security invoker set search_path=''
as $$ select private.catat_pembayaran_iuran(p_tanggal_bayar,p_metode,p_akun_kas_id,p_nominal,p_alokasi,p_request_id,p_catatan); $$;

create or replace function public.catat_transaksi_kas(
  p_tanggal date,p_arah public.cash_direction,p_nominal bigint,p_akun_kas_id uuid,
  p_kategori_kas_id uuid,p_deskripsi text,p_request_id uuid
)
returns uuid language sql security invoker set search_path=''
as $$ select private.catat_transaksi_kas(p_tanggal,p_arah,p_nominal,p_akun_kas_id,p_kategori_kas_id,p_deskripsi,p_request_id); $$;

create or replace function public.buat_transfer_kas(
  p_tanggal date,p_akun_asal uuid,p_akun_tujuan uuid,p_nominal bigint,p_deskripsi text,p_request_id uuid
)
returns uuid language sql security invoker set search_path=''
as $$ select private.buat_transfer_kas(p_tanggal,p_akun_asal,p_akun_tujuan,p_nominal,p_deskripsi,p_request_id); $$;

create or replace function public.tutup_periode_iuran(p_periode_id uuid)
returns uuid language sql security invoker set search_path=''
as $$ select private.tutup_periode_iuran(p_periode_id); $$;

revoke all on function public.publish_periode_iuran(uuid) from public,anon;
revoke all on function public.catat_pembayaran_iuran(date,public.payment_method,uuid,bigint,jsonb,uuid,text) from public,anon;
revoke all on function public.catat_transaksi_kas(date,public.cash_direction,bigint,uuid,uuid,text,uuid) from public,anon;
revoke all on function public.buat_transfer_kas(date,uuid,uuid,bigint,text,uuid) from public,anon;
revoke all on function public.tutup_periode_iuran(uuid) from public,anon;
grant execute on function public.publish_periode_iuran(uuid) to authenticated;
grant execute on function public.catat_pembayaran_iuran(date,public.payment_method,uuid,bigint,jsonb,uuid,text) to authenticated;
grant execute on function public.catat_transaksi_kas(date,public.cash_direction,bigint,uuid,uuid,text,uuid) to authenticated;
grant execute on function public.buat_transfer_kas(date,uuid,uuid,bigint,text,uuid) to authenticated;
grant execute on function public.tutup_periode_iuran(uuid) to authenticated;
grant usage,select on sequence public.nomor_kwitansi_seq to authenticated;
