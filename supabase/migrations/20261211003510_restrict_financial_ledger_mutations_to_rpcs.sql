-- Ensure sensitive financial ledgers can only be mutated through validated RPCs.
-- The RPC implementations are SECURITY DEFINER and enforce active role/permission checks.
-- Keep authenticated users read-only on the underlying ledger tables.
do $$
declare
  t text;
  p text;
begin
  foreach t in array array[
    'tagihan_iuran','pembayaran_iuran','pembayaran_iuran_alokasi',
    'transaksi_kas','saldo_awal_kas','transfer_kas','financial_reversals'
  ] loop
    foreach p in array array['module_permission_insert','module_permission_update','module_permission_delete'] loop
      execute format('drop policy if exists %I on public.%I',p,t);
    end loop;
  end loop;
end $$;

-- Cash-account configuration is not edited through the day-to-day UI.
-- Restrict any future direct account mutations to Super Admin only.
drop policy if exists module_permission_insert on public.akun_kas;
drop policy if exists module_permission_update on public.akun_kas;
drop policy if exists module_permission_delete on public.akun_kas;
create policy akun_kas_super_admin_insert
on public.akun_kas for insert to authenticated
with check (private.has_any_role(array['super_admin']::public.app_role[]));
create policy akun_kas_super_admin_update
on public.akun_kas for update to authenticated
using (private.has_any_role(array['super_admin']::public.app_role[]))
with check (private.has_any_role(array['super_admin']::public.app_role[]));
create policy akun_kas_super_admin_delete
on public.akun_kas for delete to authenticated
using (private.has_any_role(array['super_admin']::public.app_role[]));

-- Recipient selection is a direct UI workflow, but only while the period is draft.
drop policy if exists module_permission_insert on public.periode_iuran_penerima;
drop policy if exists module_permission_update on public.periode_iuran_penerima;
drop policy if exists module_permission_delete on public.periode_iuran_penerima;
create policy penerima_draft_module_insert
on public.periode_iuran_penerima for insert to authenticated
with check (
  private.has_module_permission('iuran','view')
  and private.has_module_permission('iuran','add')
  and exists (
    select 1 from public.periode_iuran p
    where p.id=periode_iuran_penerima.periode_iuran_id and p.status='draft'
  )
);
create policy penerima_draft_module_update
on public.periode_iuran_penerima for update to authenticated
using (
  private.has_module_permission('iuran','view')
  and private.has_module_permission('iuran','edit')
  and exists (
    select 1 from public.periode_iuran p
    where p.id=periode_iuran_penerima.periode_iuran_id and p.status='draft'
  )
)
with check (
  private.has_module_permission('iuran','view')
  and private.has_module_permission('iuran','edit')
  and exists (
    select 1 from public.periode_iuran p
    where p.id=periode_iuran_penerima.periode_iuran_id and p.status='draft'
  )
);
create policy penerima_draft_module_delete
on public.periode_iuran_penerima for delete to authenticated
using (
  private.has_module_permission('iuran','view')
  and private.has_module_permission('iuran','delete')
  and exists (
    select 1 from public.periode_iuran p
    where p.id=periode_iuran_penerima.periode_iuran_id and p.status='draft'
  )
);

-- Destructive supporting-record actions retain their intended role boundary.
drop policy if exists module_permission_delete on public.jenis_iuran;
create policy jenis_iuran_finance_delete
on public.jenis_iuran for delete to authenticated
using (
  private.has_any_role(array['super_admin','bendahara']::public.app_role[])
  and private.has_module_permission('iuran','view')
  and private.has_module_permission('iuran','delete')
);

drop policy if exists module_permission_delete on public.susunan_pengurus_rt;
create policy pengurus_secretary_module_delete
on public.susunan_pengurus_rt for delete to authenticated
using (
  private.has_any_role(array['super_admin','sekretaris']::public.app_role[])
  and private.has_module_permission('pengaturan','view')
  and private.has_module_permission('pengaturan','delete')
);

drop policy if exists module_permission_delete on public.template_dokumen;
create policy template_editor_module_delete
on public.template_dokumen for delete to authenticated
using (
  private.has_any_role(array['super_admin','sekretaris']::public.app_role[])
  and private.has_module_permission('arsip','view')
  and private.has_module_permission('arsip','delete')
);
