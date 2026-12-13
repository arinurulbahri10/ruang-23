-- Make Super Admin the sole approver and allow direct, immediate balance posting.
-- Bendahara may still submit requests; only Super Admin may review those requests.
begin;
create or replace function private.ajukan_saldo_awal(
 p_akun_kas_id uuid,p_tanggal_efektif date,p_nominal_delta bigint,p_is_initial boolean,p_alasan text,p_request_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $function$
declare
 v_actor uuid := auth.uid(); v_id uuid; v_account_active boolean; v_direct_super_admin boolean; v_status public.opening_status;
begin
 if v_actor is null or not private.has_any_role(array['super_admin','bendahara']::public.app_role[]) then
  raise exception 'Hanya Super Admin atau Bendahara yang dapat mengatur saldo.';
 end if;
 if p_request_id is null or p_tanggal_efektif is null or length(btrim(coalesce(p_alasan,''))) < 5
  or (p_is_initial and p_nominal_delta < 0) or (not p_is_initial and p_nominal_delta = 0) then
  raise exception 'Data saldo tidak valid. Alasan minimal 5 karakter.';
 end if;
 select id into v_id from public.saldo_awal_kas where request_id=p_request_id;
 if v_id is not null then return v_id; end if;
 select is_active into v_account_active from public.akun_kas where id=p_akun_kas_id for update;
 if coalesce(v_account_active,false) is not true then raise exception 'Akun kas tidak aktif atau tidak ditemukan.'; end if;
 if p_is_initial and exists (
  select 1 from public.saldo_awal_kas where akun_kas_id=p_akun_kas_id and is_initial=true and status in ('pending_approval','approved')
 ) then raise exception 'Saldo awal akun ini sudah diajukan atau ditetapkan.'; end if;
 if not p_is_initial and not exists (
  select 1 from public.saldo_awal_kas where akun_kas_id=p_akun_kas_id and is_initial=true and status='approved'
 ) then raise exception 'Saldo awal pertama harus ditetapkan sebelum penyesuaian.'; end if;
 v_direct_super_admin := private.has_any_role(array['super_admin']::public.app_role[]);
 v_status := case when v_direct_super_admin then 'approved'::public.opening_status else 'pending_approval'::public.opening_status end;
 insert into public.saldo_awal_kas(akun_kas_id,tanggal_efektif,nominal_delta,is_initial,status,alasan,dibuat_oleh,disetujui_oleh,request_id)
 values(p_akun_kas_id,p_tanggal_efektif,p_nominal_delta,p_is_initial,v_status,btrim(p_alasan),v_actor,
  case when v_direct_super_admin then v_actor else null end,p_request_id) returning id into v_id;
 insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,reason,after_data)
 values(v_actor,case when v_direct_super_admin and p_is_initial then 'finance.opening_balance_set_by_super_admin'
  when v_direct_super_admin then 'finance.balance_adjustment_set_by_super_admin' else 'finance.opening_balance_requested' end,
  'saldo_awal_kas',v_id,btrim(p_alasan),jsonb_build_object('account_id',p_akun_kas_id,'effective_date',p_tanggal_efektif,
  'amount_delta',p_nominal_delta,'is_initial',p_is_initial,'status',v_status,'approved_by_super_admin',v_direct_super_admin));
 return v_id;
end;
$function$;

create or replace function private.review_saldo_awal(p_saldo_awal_id uuid,p_approve boolean,p_catatan text default null)
returns uuid language plpgsql security definer set search_path = '' as $function$
declare v_actor uuid := auth.uid(); v_row public.saldo_awal_kas%rowtype; v_current_balance bigint;
begin
 if v_actor is null or not private.has_any_role(array['super_admin']::public.app_role[]) then
  raise exception 'Hanya Super Admin yang dapat memeriksa saldo.';
 end if;
 select * into v_row from public.saldo_awal_kas where id=p_saldo_awal_id for update;
 if not found or v_row.status <> 'pending_approval' then raise exception 'Pengajuan saldo tidak ditemukan atau sudah diproses.'; end if;
 if v_row.dibuat_oleh=v_actor then raise exception 'Pengaju tidak boleh menyetujui pengajuannya sendiri.'; end if;
 if p_approve is null then raise exception 'Keputusan persetujuan wajib dipilih.'; end if;
 if p_approve then
  if not v_row.is_initial then
   select saldo_akhir into v_current_balance from public.v_saldo_akun_kas where akun_kas_id=v_row.akun_kas_id;
   if coalesce(v_current_balance,0)+v_row.nominal_delta<0 then raise exception 'Penyesuaian ditolak karena membuat saldo akun menjadi negatif.'; end if;
  end if;
  update public.saldo_awal_kas set status='approved',disetujui_oleh=v_actor where id=p_saldo_awal_id;
 else
  if length(btrim(coalesce(p_catatan,'')))<5 then raise exception 'Alasan penolakan minimal 5 karakter.'; end if;
  update public.saldo_awal_kas set status='rejected',disetujui_oleh=v_actor where id=p_saldo_awal_id;
 end if;
 insert into public.audit_logs(actor_user_id,event_key,entity_table,entity_id,reason,after_data)
 values(v_actor,case when p_approve then 'finance.opening_balance_approved' else 'finance.opening_balance_rejected' end,
  'saldo_awal_kas',p_saldo_awal_id,nullif(btrim(coalesce(p_catatan,'')),''),
  jsonb_build_object('decision',case when p_approve then 'approved' else 'rejected' end,
  'requester_id',v_row.dibuat_oleh,'account_id',v_row.akun_kas_id,'amount_delta',v_row.nominal_delta));
 return p_saldo_awal_id;
end;
$function$;
commit;
