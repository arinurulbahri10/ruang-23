-- RUANG 23 dashboard totals.
-- Internal transfers are excluded so moving cash to bank is not counted as
-- operating income or expense. Account balances still include paired entries.
create or replace view public.v_ringkasan_mutasi_kas
with (security_invoker = true)
as
select
  coalesce(sum(nominal) filter (where arah = 'income'), 0)::bigint as total_pemasukan,
  coalesce(sum(nominal) filter (where arah = 'expense'), 0)::bigint as total_pengeluaran
from public.transaksi_kas
where source_type <> 'transfer';

revoke all on public.v_ringkasan_mutasi_kas from public, anon;
grant select on public.v_ringkasan_mutasi_kas to authenticated;
