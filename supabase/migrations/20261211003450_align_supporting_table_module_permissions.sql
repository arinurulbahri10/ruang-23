-- Remove role-only permissive policies from supporting tables where a module
-- permission model already exists. Keep explicit role limits where the UI/business
-- rules require them, but combine them with module permissions (AND).
drop policy if exists anggota_staff_insert on public.anggota_keluarga;
drop policy if exists anggota_staff_read on public.anggota_keluarga;
drop policy if exists anggota_staff_update on public.anggota_keluarga;

drop policy if exists jenis_iuran_finance_insert on public.jenis_iuran;
drop policy if exists jenis_iuran_finance_update on public.jenis_iuran;
drop policy if exists jenis_iuran_staff_read on public.jenis_iuran;
drop policy if exists module_permission_insert on public.jenis_iuran;
drop policy if exists module_permission_update on public.jenis_iuran;
create policy jenis_iuran_finance_insert
on public.jenis_iuran for insert to authenticated
with check (
  private.has_any_role(array['super_admin','bendahara']::public.app_role[])
  and private.has_module_permission('iuran','view')
  and private.has_module_permission('iuran','add')
);
create policy jenis_iuran_finance_update
on public.jenis_iuran for update to authenticated
using (
  private.has_any_role(array['super_admin','bendahara']::public.app_role[])
  and private.has_module_permission('iuran','view')
  and private.has_module_permission('iuran','edit')
)
with check (
  private.has_any_role(array['super_admin','bendahara']::public.app_role[])
  and private.has_module_permission('iuran','view')
  and private.has_module_permission('iuran','edit')
);

drop policy if exists kantong_dana_staff_read on public.kantong_dana;
create policy kantong_dana_module_read
on public.kantong_dana for select to authenticated
using (private.has_module_permission('buku_kas','view'));

drop policy if exists penerima_draft_delete on public.periode_iuran_penerima;
drop policy if exists penerima_draft_insert on public.periode_iuran_penerima;
drop policy if exists penerima_staff_read on public.periode_iuran_penerima;

drop policy if exists reversal_finance_read on public.financial_reversals;
create policy reversal_finance_module_read
on public.financial_reversals for select to authenticated
using (
  private.has_module_permission('buku_kas','view')
  and private.has_any_role(array['super_admin','ketua_rt','bendahara']::public.app_role[])
);

drop policy if exists pengaturan_admin_update on public.pengaturan_rt;
drop policy if exists pengaturan_staff_read on public.pengaturan_rt;
drop policy if exists module_permission_insert on public.pengaturan_rt;
drop policy if exists module_permission_update on public.pengaturan_rt;
drop policy if exists module_permission_delete on public.pengaturan_rt;
create policy pengaturan_rt_super_admin_insert
on public.pengaturan_rt for insert to authenticated
with check (private.has_any_role(array['super_admin']::public.app_role[]));
create policy pengaturan_rt_super_admin_update
on public.pengaturan_rt for update to authenticated
using (private.has_any_role(array['super_admin']::public.app_role[]))
with check (private.has_any_role(array['super_admin']::public.app_role[]));
create policy pengaturan_rt_super_admin_delete
on public.pengaturan_rt for delete to authenticated
using (private.has_any_role(array['super_admin']::public.app_role[]));

drop policy if exists pengumuman_editor_insert on public.pengumuman_rt;
drop policy if exists pengumuman_editor_update on public.pengumuman_rt;
drop policy if exists pengumuman_staff_read on public.pengumuman_rt;

drop policy if exists saldo_awal_finance_read on public.saldo_awal_kas;

drop policy if exists pengurus_secretary_insert on public.susunan_pengurus_rt;
drop policy if exists pengurus_secretary_update on public.susunan_pengurus_rt;
drop policy if exists pengurus_staff_read on public.susunan_pengurus_rt;
create policy pengurus_secretary_module_insert
on public.susunan_pengurus_rt for insert to authenticated
with check (
  private.has_any_role(array['super_admin','sekretaris']::public.app_role[])
  and private.has_module_permission('pengaturan','view')
  and private.has_module_permission('pengaturan','add')
);
create policy pengurus_secretary_module_update
on public.susunan_pengurus_rt for update to authenticated
using (
  private.has_any_role(array['super_admin','sekretaris']::public.app_role[])
  and private.has_module_permission('pengaturan','view')
  and private.has_module_permission('pengaturan','edit')
)
with check (
  private.has_any_role(array['super_admin','sekretaris']::public.app_role[])
  and private.has_module_permission('pengaturan','view')
  and private.has_module_permission('pengaturan','edit')
);

drop policy if exists template_editor_insert on public.template_dokumen;
drop policy if exists template_editor_update on public.template_dokumen;
drop policy if exists template_staff_read on public.template_dokumen;
create policy template_editor_module_insert
on public.template_dokumen for insert to authenticated
with check (
  private.has_any_role(array['super_admin','sekretaris']::public.app_role[])
  and private.has_module_permission('arsip','view')
  and private.has_module_permission('arsip','add')
);
create policy template_editor_module_update
on public.template_dokumen for update to authenticated
using (
  private.has_any_role(array['super_admin','sekretaris']::public.app_role[])
  and private.has_module_permission('arsip','view')
  and private.has_module_permission('arsip','edit')
)
with check (
  private.has_any_role(array['super_admin','sekretaris']::public.app_role[])
  and private.has_module_permission('arsip','view')
  and private.has_module_permission('arsip','edit')
);

drop policy if exists transfer_finance_read on public.transfer_kas;
