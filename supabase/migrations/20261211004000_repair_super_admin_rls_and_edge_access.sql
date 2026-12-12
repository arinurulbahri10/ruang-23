-- Restore the permissive RLS gate while retaining the restrictive
-- module-permission policies as the actual authorization boundary.
DO $$
DECLARE
  r record;
  policy_name text;
  role_list text;
  using_clause text;
  check_clause text;
BEGIN
  FOR r IN
    SELECT p.schemaname, p.tablename, p.cmd, p.roles
    FROM pg_policies p
    WHERE p.schemaname = 'public'
      AND p.permissive = 'RESTRICTIVE'
      AND 'authenticated' = ANY(p.roles)
    GROUP BY p.schemaname, p.tablename, p.cmd, p.roles
    HAVING NOT EXISTS (
      SELECT 1 FROM pg_policies x
      WHERE x.schemaname = p.schemaname
        AND x.tablename = p.tablename
        AND x.cmd = p.cmd
        AND x.permissive = 'PERMISSIVE'
        AND x.roles = p.roles
    )
  LOOP
    policy_name := left('allow_authenticated_' || r.tablename || '_' || lower(r.cmd), 63);
    role_list := array_to_string(r.roles, ', ');
    using_clause := CASE WHEN r.cmd IN ('SELECT','UPDATE','DELETE','ALL') THEN ' USING (true)' ELSE '' END;
    check_clause := CASE WHEN r.cmd IN ('INSERT','UPDATE','ALL') THEN ' WITH CHECK (true)' ELSE '' END;
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', policy_name, r.schemaname, r.tablename);
    EXECUTE format(
      'CREATE POLICY %I ON %I.%I AS PERMISSIVE FOR %s TO %s%s%s',
      policy_name, r.schemaname, r.tablename, r.cmd, role_list, using_clause, check_clause
    );
  END LOOP;
END $$;

DROP POLICY IF EXISTS profiles_super_admin_insert ON public.profiles;
GRANT INSERT ON public.audit_logs TO authenticated;
DROP POLICY IF EXISTS audit_logs_super_admin_insert ON public.audit_logs;
CREATE POLICY audit_logs_super_admin_insert
ON public.audit_logs AS PERMISSIVE FOR INSERT TO authenticated
WITH CHECK (private.has_any_role(ARRAY['super_admin'::app_role]));

GRANT UPDATE (is_active) ON public.profiles TO authenticated;
CREATE OR REPLACE FUNCTION private.guard_profile_active_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $$
BEGIN
  IF OLD.is_active IS DISTINCT FROM NEW.is_active THEN
    IF auth.uid() IS NULL OR NOT private.has_any_role(ARRAY['super_admin'::app_role]) THEN
      RAISE EXCEPTION 'Only an active Super Admin may change account status.';
    END IF;
    IF OLD.id = auth.uid() AND NEW.is_active = false THEN
      RAISE EXCEPTION 'A Super Admin cannot deactivate their own account.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
GRANT EXECUTE ON FUNCTION private.guard_profile_active_change() TO authenticated;
DROP TRIGGER IF EXISTS profiles_guard_active_status ON public.profiles;
CREATE TRIGGER profiles_guard_active_status
BEFORE UPDATE OF is_active ON public.profiles
FOR EACH ROW EXECUTE FUNCTION private.guard_profile_active_change();
