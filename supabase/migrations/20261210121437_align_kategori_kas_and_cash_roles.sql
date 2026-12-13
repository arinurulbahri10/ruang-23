alter table public.jenis_iuran
  add column if not exists kategori_kas_id uuid;

update public.kategori_kas set nama = 'Iuran Warga' where kode = 'PEMASUKAN-IURAN';
update public.kategori_kas set nama = 'Bantuan' where kode = 'PEMASUKAN-BANTUAN';
update public.kategori_kas set nama = 'Pendapatan Kegiatan' where kode = 'PEMASUKAN-KEGIATAN';
update public.kategori_kas set nama = 'Pemasukan Lainnya' where kode = 'PEMASUKAN-LAIN';
update public.kategori_kas set nama = 'Sumbangan' where kode = 'PEMASUKAN-SUMBANGAN';
update public.kategori_kas set nama = 'Keamanan & Kebersihan' where kode = 'PENGELUARAN-KEAMANAN';
update public.kategori_kas set nama = 'Operasional RT' where kode = 'PENGELUARAN-OPERASIONAL';

insert into public.kategori_kas (kode,nama,arah,is_system,is_active)
values
  ('PEMASUKAN-IURAN-WARUNG','Iuran Warung','income',true,true),
  ('PENGELUARAN-KEGIATAN','Kegiatan Warga','expense',true,true),
  ('PENGELUARAN-SOSIAL','Sosial & Kemasyarakatan','expense',true,true),
  ('PENGELUARAN-PERAWATAN','Perawatan Lingkungan','expense',true,true),
  ('PENGELUARAN-LAIN','Pengeluaran Lainnya','expense',true,true)
on conflict (kode) do update
set nama = excluded.nama, arah = excluded.arah, is_system = true, is_active = true, updated_at = now();

do $$
declare
  v_pocket_id uuid;
  v_account_id uuid;
  v_default_category_id uuid;
begin
  insert into public.kantong_dana (kode,nama,is_active)
  values ('KAS-RT-UTAMA','Kas RT',true)
  on conflict (kode) do update set nama = excluded.nama, is_active = true
  returning id into v_pocket_id;

  if v_pocket_id is null then
    select id into v_pocket_id from public.kantong_dana where kode = 'KAS-RT-UTAMA';
  end if;

  insert into public.akun_kas (kantong_dana_id,kanal,nama_tampilan,is_active)
  values (v_pocket_id,'tunai','Kas RT · Tunai',true)
  on conflict (kantong_dana_id,kanal) do update
  set nama_tampilan = excluded.nama_tampilan, is_active = true
  returning id into v_account_id;

  if v_account_id is null then
    select id into v_account_id from public.akun_kas
    where kantong_dana_id = v_pocket_id and kanal = 'tunai';
  end if;

  select id into v_default_category_id
  from public.kategori_kas
  where kode = 'PEMASUKAN-IURAN' and arah = 'income' and is_active = true;

  if v_default_category_id is null then
    raise exception 'Kategori Iuran Warga tidak tersedia.';
  end if;

  update public.jenis_iuran
  set kantong_dana_id = v_pocket_id,
      kategori_kas_id = coalesce(kategori_kas_id, v_default_category_id)
  where kategori_kas_id is null;

  update public.akun_kas
  set is_active = (id = v_account_id);

  update public.kantong_dana
  set is_active = (id = v_pocket_id);
end;
$$;

alter table public.jenis_iuran
  alter column kategori_kas_id set not null;

alter table public.jenis_iuran
  add constraint jenis_iuran_kategori_kas_id_fkey
  foreign key (kategori_kas_id) references public.kategori_kas(id);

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
set search_path to ''
as $function$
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
  v_bill_category uuid;
  v_category_direction public.category_direction;
  v_total bigint;
  v_allocated bigint := 0;
  v_income_category uuid;
begin
  if v_actor is null or not private.has_any_role(array['super_admin','ketua_rt','bendahara']::public.app_role[]) then
    raise exception 'Hanya Super Admin, Ketua RT, atau Bendahara yang dapat mencatat pembayaran.';
  end if;

  if p_metode <> 'tunai' then
    raise exception 'Versi awal RUANG 23 hanya menerima pembayaran tunai.';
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

  if v_account_pocket is null or v_account_channel <> 'tunai' then
    raise exception 'Akun kas tunai tidak aktif atau tidak ditemukan.';
  end if;

  select sum((x.nominal)::bigint) into v_total
  from jsonb_to_recordset(p_alokasi) as x(tagihan_iuran_id uuid, nominal bigint);

  if v_total is null or v_total <> p_nominal then
    raise exception 'Total alokasi harus sama dengan nominal pembayaran.';
  end if;

  v_receipt := 'R23-' || to_char((now() at time zone 'Asia/Jakarta')::date,'YYYYMMDD') || '-' || lpad(nextval('public.nomor_kwitansi_seq')::text,6,'0');

  insert into public.pembayaran_iuran(nomor_kwitansi,tanggal_bayar,metode,akun_kas_id,nominal,status,catatan,request_id,dicatat_oleh)
  values(v_receipt,p_tanggal_bayar,p_metode,p_akun_kas_id,p_nominal,'posted',p_catatan,p_request_id,v_actor)
  returning id into v_payment_id;

  for v_item in
    select x.tagihan_iuran_id, x.nominal
    from jsonb_to_recordset(p_alokasi) as x(tagihan_iuran_id uuid, nominal bigint)
    order by x.tagihan_iuran_id
  loop
    if v_item.nominal is null or v_item.nominal <= 0 then
      raise exception 'Nominal alokasi harus lebih dari nol.';
    end if;

    select t.nominal_awal,t.state,pi.status,ji.kantong_dana_id,ji.kategori_kas_id
    into v_bill_amount,v_bill_state,v_period_status,v_bill_pocket,v_bill_category
    from public.tagihan_iuran t
    join public.periode_iuran pi on pi.id=t.periode_iuran_id
    join public.jenis_iuran ji on ji.id=pi.jenis_iuran_id
    where t.id=v_item.tagihan_iuran_id
    for update of t;

    if v_bill_amount is null or v_bill_state <> 'active' or v_period_status <> 'published' then
      raise exception 'Tagihan tidak aktif atau periodenya tidak menerima pembayaran.';
    end if;

    if v_bill_pocket <> v_account_pocket then
      raise exception 'Akun kas tidak sesuai dengan tagihan.';
    end if;

    select arah into v_category_direction
    from public.kategori_kas
    where id = v_bill_category and is_active = true;

    if v_category_direction is distinct from 'income'::public.category_direction then
      raise exception 'Kategori pemasukan untuk jenis iuran belum valid atau tidak aktif.';
    end if;

    if v_income_category is null then
      v_income_category := v_bill_category;
    elsif v_income_category <> v_bill_category then
      raise exception 'Satu pembayaran hanya dapat memuat tagihan dengan kategori pemasukan yang sama.';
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

  if v_allocated <> p_nominal then
    raise exception 'Total alokasi tidak sesuai.';
  end if;

  insert into public.transaksi_kas(tanggal_transaksi,arah,nominal,akun_kas_id,kategori_kas_id,deskripsi,dicatat_oleh,source_type,source_id,request_id)
  values(p_tanggal_bayar,'income',p_nominal,p_akun_kas_id,v_income_category,'Pembayaran iuran '||v_receipt,v_actor,'payment',v_payment_id,gen_random_uuid());

  insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,after_data)
  values(v_actor,'finance.payment_posted','pembayaran_iuran',v_payment_id,
    jsonb_build_object('receipt',v_receipt,'amount',p_nominal,'method',p_metode,'account_id',p_akun_kas_id,'category_id',v_income_category));

  return v_payment_id;
end;
$function$;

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
set search_path to ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_id uuid;
  v_category_direction public.category_direction;
  v_balance bigint;
begin
  if v_actor is null or not private.has_any_role(array['super_admin','ketua_rt','bendahara']::public.app_role[]) then
    raise exception 'Hanya Super Admin, Ketua RT, atau Bendahara yang dapat mencatat transaksi kas.';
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
$function$;

create or replace function private.publish_periode_iuran(p_periode_id uuid)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_period public.periode_iuran%rowtype;
  v_count integer;
  v_actor uuid := auth.uid();
begin
  if v_actor is null or not private.has_any_role(array['super_admin','ketua_rt','bendahara']::public.app_role[]) then
    raise exception 'Hanya Super Admin, Ketua RT, atau Bendahara yang dapat menerbitkan tagihan.';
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
$function$;
