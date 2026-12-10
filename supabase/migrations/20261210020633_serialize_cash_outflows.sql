-- Reconstructed from the live RUANG-23 database after migration 20261210020633.
CREATE OR REPLACE FUNCTION private.guard_cash_outflow()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_balance bigint;
begin
  if new.arah = 'expense' then
    perform 1 from public.akun_kas
    where id = new.akun_kas_id and is_active = true
    for update;
    if not found then
      raise exception 'Akun kas tidak aktif atau tidak ditemukan.';
    end if;

    select saldo_akhir into v_balance
    from public.v_saldo_akun_kas
    where akun_kas_id = new.akun_kas_id;

    if coalesce(v_balance,0) < new.nominal then
      raise exception 'Saldo akun kas tidak mencukupi untuk transaksi keluar.';
    end if;
  end if;
  return new;
end;
$function$


CREATE OR REPLACE FUNCTION private.guard_approved_opening_balance()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_balance bigint;
begin
  if new.status <> 'approved' then
    return new;
  end if;

  perform 1 from public.akun_kas
  where id = new.akun_kas_id and is_active = true
  for update;
  if not found then
    raise exception 'Akun kas tidak aktif atau tidak ditemukan.';
  end if;

  if new.is_initial then
    if new.nominal_delta < 0 then
      raise exception 'Saldo awal pertama tidak boleh negatif.';
    end if;
    if exists (
      select 1 from public.saldo_awal_kas s
      where s.akun_kas_id = new.akun_kas_id
        and s.is_initial = true
        and s.status = 'approved'
        and s.id <> new.id
    ) then
      raise exception 'Saldo awal pertama akun ini sudah disahkan.';
    end if;
  else
    select saldo_akhir into v_balance
    from public.v_saldo_akun_kas
    where akun_kas_id = new.akun_kas_id;

    if coalesce(v_balance,0) + new.nominal_delta < 0 then
      raise exception 'Penyesuaian saldo akan membuat saldo akun negatif.';
    end if;
  end if;

  return new;
end;
$function$

revoke all on function private.guard_cash_outflow() from public,anon,authenticated;
revoke all on function private.guard_approved_opening_balance() from public,anon,authenticated;
drop trigger if exists guard_cash_outflow on public.transaksi_kas;
create trigger guard_cash_outflow before insert on public.transaksi_kas for each row execute function private.guard_cash_outflow();
drop trigger if exists guard_approved_opening_balance on public.saldo_awal_kas;
create trigger guard_approved_opening_balance before insert or update of status, nominal_delta, akun_kas_id, is_initial on public.saldo_awal_kas for each row execute function private.guard_approved_opening_balance();
