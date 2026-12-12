CREATE OR REPLACE FUNCTION private.ajukan_saldo_awal(
  p_akun_kas_id uuid,
  p_tanggal_efektif date,
  p_nominal_delta bigint,
  p_is_initial boolean,
  p_alasan text,
  p_request_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_id uuid;
  v_account_active boolean;
  v_direct_super_admin boolean;
  v_status public.opening_status;
BEGIN
  IF v_actor IS NULL OR NOT private.has_any_role(ARRAY['super_admin','bendahara']::public.app_role[]) THEN
    RAISE EXCEPTION 'Hanya Super Admin atau Bendahara yang dapat mengatur saldo.';
  END IF;

  IF p_request_id IS NULL OR p_tanggal_efektif IS NULL
     OR length(btrim(coalesce(p_alasan,''))) < 5
     OR (p_is_initial AND p_nominal_delta < 0)
     OR (NOT p_is_initial AND p_nominal_delta = 0) THEN
    RAISE EXCEPTION 'Data saldo tidak valid. Alasan minimal 5 karakter.';
  END IF;

  SELECT id INTO v_id FROM public.saldo_awal_kas WHERE request_id = p_request_id;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;

  SELECT is_active INTO v_account_active
  FROM public.akun_kas WHERE id = p_akun_kas_id FOR UPDATE;
  IF coalesce(v_account_active,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Akun kas tidak aktif atau tidak ditemukan.';
  END IF;

  IF p_is_initial AND EXISTS (
    SELECT 1 FROM public.saldo_awal_kas
    WHERE akun_kas_id = p_akun_kas_id
      AND is_initial = true
      AND status IN ('pending_approval','approved')
  ) THEN
    RAISE EXCEPTION 'Saldo awal akun ini sudah diajukan atau ditetapkan.';
  END IF;

  IF NOT p_is_initial AND NOT EXISTS (
    SELECT 1 FROM public.saldo_awal_kas
    WHERE akun_kas_id = p_akun_kas_id
      AND is_initial = true
      AND status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Saldo awal pertama harus ditetapkan sebelum penyesuaian.';
  END IF;

  v_direct_super_admin := p_is_initial
    AND private.has_any_role(ARRAY['super_admin']::public.app_role[]);
  v_status := CASE WHEN v_direct_super_admin THEN 'approved'::public.opening_status
                   ELSE 'pending_approval'::public.opening_status END;

  INSERT INTO public.saldo_awal_kas(
    akun_kas_id,tanggal_efektif,nominal_delta,is_initial,status,alasan,
    dibuat_oleh,disetujui_oleh,request_id
  ) VALUES (
    p_akun_kas_id,p_tanggal_efektif,p_nominal_delta,p_is_initial,v_status,
    btrim(p_alasan),v_actor,CASE WHEN v_direct_super_admin THEN v_actor ELSE NULL END,p_request_id
  ) RETURNING id INTO v_id;

  INSERT INTO public.audit_logs(actor_user_id,event_key,entity_table,entity_id,reason,after_data)
  VALUES (
    v_actor,
    CASE WHEN v_direct_super_admin THEN 'finance.opening_balance_set_by_super_admin'
         ELSE 'finance.opening_balance_requested' END,
    'saldo_awal_kas',v_id,btrim(p_alasan),
    jsonb_build_object(
      'account_id',p_akun_kas_id,
      'effective_date',p_tanggal_efektif,
      'amount_delta',p_nominal_delta,
      'is_initial',p_is_initial,
      'status',v_status,
      'approved_by_super_admin',v_direct_super_admin
    )
  );

  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION private.ajukan_saldo_awal(uuid,date,bigint,boolean,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.ajukan_saldo_awal(uuid,date,bigint,boolean,text,uuid) TO authenticated;
