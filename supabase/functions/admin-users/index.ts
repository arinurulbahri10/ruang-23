import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const respond = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond(405, { error: "Method not allowed" });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return respond(500, { error: "Server configuration is incomplete" });

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token) return respond(401, { error: "Authentication required" });

  const callerClient = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await callerClient.auth.getUser(token);
  if (authError || !authData.user) return respond(401, { error: "Invalid session" });

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const callerId = authData.user.id;
  const { data: callerProfile, error: profileError } = await admin
    .from("profiles").select("is_active").eq("id", callerId).maybeSingle();
  const { data: callerRoles, error: roleError } = await admin
    .from("user_roles").select("role").eq("user_id", callerId);
  if (profileError || roleError) return respond(500, { error: "Unable to verify administrator access" });
  if (!callerProfile?.is_active || !callerRoles?.some((r) => r.role === "super_admin")) {
    return respond(403, { error: "Only an active Super Admin may manage accounts" });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return respond(400, { error: "JSON body must be an object" });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return respond(400, { error: "Invalid JSON body" });
  }
  const action = body.action;
  const audit = async (event: string, targetId: string, reason: string) => {
    const { error } = await callerClient.from("audit_logs").insert({
      actor_user_id: callerId, event_key: event, entity_table: "auth.users",
      entity_id: targetId, reason,
    });
    if (error) throw error;
  };

  if (action === "create_user") {
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const displayName = typeof body.display_name === "string" ? body.display_name.trim() : "";
    const password = typeof body.temporary_password === "string" ? body.temporary_password : "";
    const allowedRoles = ["ketua_rt", "bendahara", "sekretaris", "admin_petugas"];
    const role = typeof body.role === "string" ? body.role : "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !displayName || displayName.length > 100) {
      return respond(400, { error: "Email or display name is invalid" });
    }
    if (password.length < 12 || password.length > 72) return respond(400, { error: "Temporary password must be 12–72 characters" });
    if (!allowedRoles.includes(role)) return respond(400, { error: "Role is not assignable" });

    const { data, error } = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { display_name: displayName },
    });
    if (error || !data.user) return respond(400, { error: error?.message ?? "Could not create account" });
    const userId = data.user.id;
    const { error: insertProfileError } = await callerClient.from("profiles").upsert({
      id: userId, display_name: displayName, is_active: true,
    }, { onConflict: "id" });
    if (insertProfileError) {
      await admin.auth.admin.deleteUser(userId);
      return respond(500, { error: "Could not create user profile" });
    }
    const { error: insertRoleError } = await callerClient.from("user_roles").insert({
      user_id: userId, role, assigned_by: callerId,
    });
    if (insertRoleError) {
      await admin.auth.admin.deleteUser(userId);
      return respond(500, { error: "Could not assign user role" });
    }
    try { await audit("admin.auth_user_created", userId, `Created account for ${email} with role ${role}`); }
    catch { return respond(500, { error: "Account created, but audit logging failed. Check audit log immediately." }); }
    return respond(200, { user: { id: userId, email, display_name: displayName, role } });
  }

  if (action === "assign_role") {
    const userId = typeof body.user_id === "string" ? body.user_id : "";
    const targetRole = typeof body.role === "string" ? body.role : "";
    const allowedRoles = ["super_admin", "ketua_rt", "bendahara", "sekretaris", "admin_petugas"];
    if (!userId || !allowedRoles.includes(targetRole)) return respond(400, { error: "User ID or role is invalid" });
    const { data: target, error: targetError } = await callerClient.from("profiles")
      .select("id,is_active").eq("id", userId).maybeSingle();
    if (targetError || !target) return respond(404, { error: "User not found" });
    if (!target.is_active) return respond(400, { error: "Cannot assign a role to an inactive account" });
    const { data: existing, error: existingError } = await callerClient.from("user_roles")
      .select("role").eq("user_id", userId).eq("role", targetRole).maybeSingle();
    if (existingError) return respond(500, { error: "Unable to verify existing role" });
    if (existing) return respond(409, { error: "User already has this role" });
    const { error: insertError } = await callerClient.from("user_roles").insert({
      user_id: userId, role: targetRole, assigned_by: callerId,
    });
    if (insertError) return respond(500, { error: "Could not assign user role" });
    try { await audit("admin.user_role_assigned", userId, `Assigned role ${targetRole}`); }
    catch { return respond(500, { error: "Role assigned, but audit logging failed. Check audit log immediately." }); }
    return respond(200, { success: true, user_id: userId, role: targetRole });
  }

  if (action === "revoke_role") {
    const userId = typeof body.user_id === "string" ? body.user_id : "";
    const targetRole = typeof body.role === "string" ? body.role : "";
    const allowedRoles = ["super_admin", "ketua_rt", "bendahara", "sekretaris", "admin_petugas"];
    if (!userId || !allowedRoles.includes(targetRole)) return respond(400, { error: "User ID or role is invalid" });
    const { data: target, error: targetError } = await callerClient.from("profiles")
      .select("id,is_active").eq("id", userId).maybeSingle();
    if (targetError) return respond(500, { error: "Unable to verify target account" });
    if (!target) return respond(404, { error: "User not found" });
    if (userId === callerId) return respond(400, { error: "You cannot revoke a role from your own account here" });
    const { data: existingRole, error: existingRoleError } = await callerClient.from("user_roles")
      .select("role").eq("user_id", userId).eq("role", targetRole).maybeSingle();
    if (existingRoleError) return respond(500, { error: "Unable to verify target role" });
    if (!existingRole) return respond(404, { error: "User does not have this role" });
    if (targetRole === "super_admin") {
      const { data: activeAdmins, error: adminsError } = await callerClient.from("user_roles")
        .select("user_id").eq("role", "super_admin");
      if (adminsError) return respond(500, { error: "Unable to verify Super Admin accounts" });
      const ids = [...new Set((activeAdmins ?? []).map((row) => row.user_id))];
      const { data: activeProfiles, error: profilesError } = await callerClient.from("profiles")
        .select("id").eq("is_active", true).in("id", ids);
      if (profilesError) return respond(500, { error: "Unable to verify active Super Admin accounts" });
      if (target.is_active && (activeProfiles ?? []).length <= 1) {
        return respond(400, { error: "The last active Super Admin role cannot be revoked" });
      }
    }
    const { error: deleteError } = await callerClient.from("user_roles").delete()
      .eq("user_id", userId).eq("role", targetRole);
    if (deleteError) return respond(500, { error: "Could not revoke user role" });
    try { await audit("admin.user_role_revoked", userId, `Revoked role ${targetRole}`); }
    catch { return respond(500, { error: "Role revoked, but audit logging failed. Check audit log immediately." }); }
    return respond(200, { success: true, user_id: userId, role: targetRole });
  }

  if (action === "reset_password") {
    const userId = typeof body.user_id === "string" ? body.user_id : "";
    const password = typeof body.temporary_password === "string" ? body.temporary_password : "";
    if (!userId || password.length < 12 || password.length > 72) {
      return respond(400, { error: "User ID or temporary password is invalid" });
    }
    if (userId === callerId) return respond(400, { error: "Use the profile security screen to change your own password" });
    const { data: target, error: targetError } = await callerClient.from("profiles")
      .select("id,is_active").eq("id", userId).maybeSingle();
    if (targetError || !target) return respond(404, { error: "User not found" });
    const { error } = await admin.auth.admin.updateUserById(userId, { password });
    if (error) return respond(400, { error: error.message });
    try { await audit("admin.auth_password_reset", userId, "Password reset by Super Admin"); }
    catch { return respond(500, { error: "Password reset, but audit logging failed. Check audit log immediately." }); }
    return respond(200, { success: true, user_id: userId });
  }


  if (action === "set_user_active") {
    const userId = typeof body.user_id === "string" ? body.user_id : "";
    const active = body.active;
    if (!userId || typeof active !== "boolean") return respond(400, { error: "User ID or active status is invalid" });
    if (userId === callerId) return respond(400, { error: "The active Super Admin cannot deactivate their own account" });
    const { data: target, error: targetError } = await callerClient.from("profiles")
      .select("id,is_active").eq("id", userId).maybeSingle();
    if (targetError || !target) return respond(404, { error: "User not found" });
    const { data: targetRoles, error: targetRoleError } = await callerClient.from("user_roles")
      .select("role").eq("user_id", userId);
    if (targetRoleError) return respond(500, { error: "Unable to verify target roles" });
    if (!active && target.is_active && targetRoles?.some((r) => r.role === "super_admin")) {
      const { data: activeAdmins, error: adminRoleError } = await callerClient.from("user_roles")
        .select("user_id").eq("role", "super_admin");
      if (adminRoleError) return respond(500, { error: "Unable to verify Super Admin accounts" });
      const activeSuperAdminIds = new Set((activeAdmins ?? []).map((row) => row.user_id));
      const { data: activeProfiles, error: activeProfileError } = await callerClient.from("profiles")
        .select("id").eq("is_active", true).in("id", [...activeSuperAdminIds]);
      if (activeProfileError) return respond(500, { error: "Unable to verify active Super Admin accounts" });
      if ((activeProfiles ?? []).length <= 1) return respond(400, { error: "The last active Super Admin cannot be deactivated" });
    }

    const { error: profileUpdateError } = await callerClient.from("profiles")
      .update({ is_active: active }).eq("id", userId);
    if (profileUpdateError) return respond(500, { error: "Could not update account access status" });

    // Ban/unban refresh access in Auth. Database RLS also denies inactive profiles immediately.
    const { error: authUpdateError } = await admin.auth.admin.updateUserById(userId, {
      ban_duration: active ? "none" : "876000h",
    });
    if (authUpdateError) {
      await callerClient.from("profiles").update({ is_active: target.is_active }).eq("id", userId);
      return respond(500, { error: "Could not update Auth ban status; profile status was rolled back" });
    }
    try { await audit(active ? "admin.auth_user_activated" : "admin.auth_user_deactivated", userId, active ? "Account activated" : "Account deactivated"); }
    catch { return respond(500, { error: "Account status changed, but audit logging failed. Check audit log immediately." }); }
    return respond(200, { success: true, user_id: userId, is_active: active });
  }

  return respond(400, { error: "Unsupported action" });
});
