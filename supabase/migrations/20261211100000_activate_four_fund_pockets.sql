-- Activate the approved four fund pockets and their eight cash/bank accounts.
-- The legacy Kas RT account is empty in the inspected project; keep it for history,
-- but deactivate it so new entries use the approved fund structure.
do $$
declare
  v_iuran_warga uuid;
begin
  if (select count(*) from public.kantong_dana where kode in (
    'DANA-IURAN-WARGA','DANA-IURAN-WARUNG','DANA-OPERASIONAL','DANA-SOSIAL'
  )) <> 4 then
    raise exception 'Empat kantong dana RUANG 23 belum lengkap; migrasi dibatalkan.';
  end if;

  update public.kantong_dana
  set is_active = (kode in (
    'DANA-IURAN-WARGA','DANA-IURAN-WARUNG','DANA-OPERASIONAL','DANA-SOSIAL'
  ))
  where kode in (
    'DANA-IURAN-WARGA','DANA-IURAN-WARUNG','DANA-OPERASIONAL','DANA-SOSIAL','KAS-RT-UTAMA'
  );

  update public.akun_kas a
  set is_active = (kd.kode in (
    'DANA-IURAN-WARGA','DANA-IURAN-WARUNG','DANA-OPERASIONAL','DANA-SOSIAL'
  ))
  from public.kantong_dana kd
  where kd.id = a.kantong_dana_id
    and kd.kode in (
      'DANA-IURAN-WARGA','DANA-IURAN-WARUNG','DANA-OPERASIONAL','DANA-SOSIAL','KAS-RT-UTAMA'
    );

  select id into v_iuran_warga
  from public.kantong_dana
  where kode = 'DANA-IURAN-WARGA';

  update public.jenis_iuran
  set kantong_dana_id = v_iuran_warga
  where kantong_dana_id = (
    select id from public.kantong_dana where kode = 'KAS-RT-UTAMA'
  );
end;
$$;
