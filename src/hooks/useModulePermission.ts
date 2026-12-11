import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export type ModulePermission = {
  can_view: boolean;
  can_add: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_correct: boolean;
  can_approve: boolean;
  can_export: boolean;
};

const denied: ModulePermission = {
  can_view: false,
  can_add: false,
  can_edit: false,
  can_delete: false,
  can_correct: false,
  can_approve: false,
  can_export: false,
};

const allowed: ModulePermission = {
  can_view: true,
  can_add: true,
  can_edit: true,
  can_delete: true,
  can_correct: true,
  can_approve: true,
  can_export: true,
};

export function useModulePermission(moduleKey: string, userId: string, isSuperAdmin: boolean) {
  const [permission, setPermission] = useState<ModulePermission>(denied);
  const [resolvedKey, setResolvedKey] = useState("");
  const [loading, setLoading] = useState(true);
  const requestKey = moduleKey + ":" + userId + ":" + (isSuperAdmin ? "super" : "standard");

  useEffect(() => {
    let active = true;
    if (isSuperAdmin) {
      setPermission(allowed);
      setResolvedKey(requestKey);
      setLoading(false);
      return () => { active = false; };
    }
    if (!supabase || !userId) {
      setPermission(denied);
      setResolvedKey(requestKey);
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    setPermission(denied);
    setResolvedKey("");
    (supabase as any)
      .from("user_module_permissions")
      .select("can_view,can_add,can_edit,can_delete,can_correct,can_approve,can_export")
      .eq("user_id", userId)
      .eq("module_key", moduleKey)
      .maybeSingle()
      .then(({ data, error }: { data: ModulePermission | null; error: unknown }) => {
        if (!active) return;
        setPermission(error || !data ? denied : data as ModulePermission);
        setResolvedKey(requestKey);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setPermission(denied);
        setResolvedKey(requestKey);
        setLoading(false);
      });

    return () => { active = false; };
  }, [moduleKey, userId, isSuperAdmin]);

  const currentPermission = isSuperAdmin ? allowed : resolvedKey === requestKey ? permission : denied;
  return { ...currentPermission, permissionLoading: isSuperAdmin ? false : loading || resolvedKey !== requestKey };
}
