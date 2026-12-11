-- Activate the four approved RUANG 23 fund pockets and their cash/bank accounts.
-- Safe precondition: inspected all target accounts; no transactions or opening balances exist.
do $$
declare
  v_iuran_warga uuid;
begin
  if (select count(*) from public.kantong_dana where kode in (
    'DANA-IURAN-WARGA','DANA-IURAN-WARUNG','DANA-OPERASIONAL','DANA-SOSIAL'
  )) <> 4 then
    raise exception 'Empat kantong dana RUANG 23 belum lengkap; migrasi dibatalkan.';
  end if;

  if exists (
    select 1
    from public.akun_kas a
    join public.kantong_dana kd on kd.id=a.kantong_dana_id
    where kd.kode in ('DANA-IURAN-WARGA','DANA-IURAN-WARUNG','DANA-OPERASIONAL','DANA-SOSIAL','KAS-RT-UTAMA')
      and (exists(select 1 from public.transaksi_kas t where t.akun_kas_id=a.id)
        or exists(select 1 from public.saldo_awal_kas s where s.akun_kas_id=a.id))
  ) then
    raise exception 'Akun kas terkait sudah memiliki transaksi/saldo awal; aktivasi otomatis dibatalkan.';
  end if;

  update public.kantong_dana
  set is_active = (kode in ('DANA-IURAN-WARGA','DANA-IURAN-WARUNG','DANA-OPERASIONAL','DANA-SOSIAL'))
  where kode in ('DANA-IURAN-WARGA','DANA-IURAN-WARUNG','DANA-OPERASIONAL','DANA-SOSIAL','KAS-RT-UTAMA');

  update public.akun_kas a
  set is_active = (kd.kode in ('DANA-IURAN-WARGA','DANA-IURAN-WARUNG','DANA-OPERASIONAL','DANA-SOSIAL'))
  from public.kantong_dana kd
  where kd.id=a.kantong_dana_id
    and kd.kode in ('DANA-IURAN-WARGA','DANA-IURAN-WARUNG','DANA-OPERASIONAL','DANA-SOSIAL','KAS-RT-UTAMA');

  select id into v_iuran_warga from public.kantong_dana where kode='DANA-IURAN-WARGA';
  update public.jenis_iuran
  set kantong_dana_id=v_iuran_warga
  where kantong_dana_id=(select id from public.kantong_dana where kode='KAS-RT-UTAMA');
end;
$$;
