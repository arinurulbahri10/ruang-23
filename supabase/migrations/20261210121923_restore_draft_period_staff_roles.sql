drop policy if exists periode_iuran_draft_insert on public.periode_iuran;
create policy periode_iuran_draft_insert
on public.periode_iuran
for insert to authenticated
with check (
  status = 'draft'::public.period_status
  and private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[])
);

drop policy if exists periode_iuran_draft_update on public.periode_iuran;
create policy periode_iuran_draft_update
on public.periode_iuran
for update to authenticated
using (
  status = 'draft'::public.period_status
  and private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[])
)
with check (
  status = 'draft'::public.period_status
  and private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[])
);

drop policy if exists penerima_draft_insert on public.periode_iuran_penerima;
create policy penerima_draft_insert
on public.periode_iuran_penerima
for insert to authenticated
with check (
  private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[])
  and exists (
    select 1 from public.periode_iuran p
    where p.id = periode_iuran_penerima.periode_iuran_id
      and p.status = 'draft'::public.period_status
  )
);

drop policy if exists penerima_draft_delete on public.periode_iuran_penerima;
create policy penerima_draft_delete
on public.periode_iuran_penerima
for delete to authenticated
using (
  private.has_any_role(array['super_admin','bendahara','admin_petugas']::public.app_role[])
  and exists (
    select 1 from public.periode_iuran p
    where p.id = periode_iuran_penerima.periode_iuran_id
      and p.status = 'draft'::public.period_status
  )
);
