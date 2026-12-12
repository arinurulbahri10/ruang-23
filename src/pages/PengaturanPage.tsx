import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";
import AppIcon from "../components/AppIcon";
import PWASettings from "../components/PWASettings";

type AppRole = "super_admin" | "ketua_rt" | "bendahara" | "sekretaris" | "admin_petugas";
type Props = { role: string | null; userId: string; onBack: () => void; onOpenAppearance: () => void };
type RTSettings = { nama_portal: string; tagline: string; rt: string; rw: string; kelurahan: string; kecamatan: string; kabupaten: string; provinsi: string; alamat_surat: string | null; kontak_rt: string | null };
type AuditRow = { id: string; event_key: string; entity_table: string; reason: string | null; created_at: string; actor_user_id: string | null; actor_name?: string | null };
type ModuleKey = "keluarga" | "iuran" | "pembayaran" | "buku_kas" | "laporan" | "arsip" | "undangan" | "pengaturan";
type ModulePermission = { module_key: ModuleKey; can_view: boolean; can_add: boolean; can_edit: boolean; can_delete: boolean; can_correct: boolean; can_approve: boolean; can_export: boolean };
const permissionModules: { key: ModuleKey; label: string }[] = [
  { key: "keluarga", label: "Data Keluarga" }, { key: "iuran", label: "Iuran & Tagihan" },
  { key: "pembayaran", label: "Pembayaran" }, { key: "buku_kas", label: "Buku Kas" },
  { key: "laporan", label: "Laporan" }, { key: "arsip", label: "Arsip" },
  { key: "undangan", label: "Undangan" }, { key: "pengaturan", label: "Pengaturan" },
];
const permissionActions = [
  ["can_view", "Lihat"], ["can_add", "Tambah"], ["can_edit", "Ubah"],
  ["can_delete", "Hapus / Batalkan"], ["can_correct", "Koreksi"], ["can_approve", "Setujui / Terbitkan"], ["can_export", "Ekspor"],
] as const;

const sections = [
  { id: "rt", title: "Pengaturan RT", desc: "Identitas portal, wilayah, alamat surat, dan kontak RT.", icon: "building-2" },
  { id: "officers", title: "Susunan Pengurus", desc: "Kelola nama, jabatan, urutan, dan tanda tangan pengurus RT.", icon: "users" },
  { id: "users", title: "Pengguna & Hak Akses", desc: "Daftar akun pengurus, peran, dan status akses.", icon: "shield-check" },
  { id: "audit", title: "Riwayat Aktivitas", desc: "Jejak perubahan administrasi dan aktivitas sistem.", icon: "history" },
  { id: "profile", title: "Profil & Keamanan", desc: "Informasi akun dan penggantian kata sandi.", icon: "user-round" },
  { id: "appearance", title: "Pengaturan Tampilan", desc: "Tema, ukuran teks, dan warna aksen.", icon: "palette" },
  { id: "pwa", title: "Aplikasi & PWA", desc: "Pemasangan RUANG 23, status koneksi, dan pembaruan aplikasi.", icon: "smartphone" },
] as const;

export default function PengaturanPage({ role, userId, onBack, onOpenAppearance }: Props) {
  const [section, setSection] = useState<string>("home");
  const [settings, setSettings] = useState<RTSettings | null>(null);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [users, setUsers] = useState<{ id: string; display_name: string | null; is_active: boolean; roles: AppRole[] }[]>([]);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, AppRole>>({});
  const [officers, setOfficers] = useState<{ id: string; kode_jabatan: string; jabatan: string; nama_pengurus: string; urutan: number; tampil_tanda_tangan: boolean; is_active: boolean }[]>([]);
  const [officerDraft, setOfficerDraft] = useState<{ id?: string; kode_jabatan: string; jabatan: string; nama_pengurus: string; urutan: number; tampil_tanda_tangan: boolean; is_active: boolean }>({ kode_jabatan: "", jabatan: "", nama_pengurus: "", urutan: 1, tampil_tanda_tangan: true, is_active: true });
  const [displayName, setDisplayName] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createName, setCreateName] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createRole, setCreateRole] = useState<AppRole>("admin_petugas");
  const [resetTarget, setResetTarget] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [permissionUserId, setPermissionUserId] = useState("");
  const [modulePermissions, setModulePermissions] = useState<ModulePermission[]>([]);
  const [busy, setBusy] = useState(false);
  const [sectionLoading, setSectionLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const isSuper = role === "super_admin";
  const { can_view: canViewSettings, can_add: canAddSettings, can_edit: canEditSettings, permissionLoading: settingsPermissionLoading } = useModulePermission("pengaturan", userId, isSuper);
  const [permissionsLoading, setPermissionsLoading] = useState(false);
  const [permissionLoadedFor, setPermissionLoadedFor] = useState("");
  const permissionRequestId = useRef(0);

  useEffect(() => {
    if (!supabase) return;
    // Do not issue protected settings queries until the module permission check resolves.
    if ((section === "rt" || section === "officers") && settingsPermissionLoading) return;
    if ((section === "rt" || section === "officers") && !canViewSettings) return;
    if (section === "rt") void loadSettings();
    if (section === "officers") void loadOfficers();
    if (section === "audit") void loadAudit();
    if (section === "users" && isSuper) void loadUsers();
    if (section === "profile") void loadProfile();
  }, [section, canViewSettings, settingsPermissionLoading, isSuper]);

  async function loadSettings() {
    if (!supabase) { setError("Koneksi database belum tersedia."); return; }
    setSectionLoading(true); setSettings(null); setError("");
    try {
      const { data, error } = await supabase.from("pengaturan_rt").select("nama_portal,tagline,rt,rw,kelurahan,kecamatan,kabupaten,provinsi,alamat_surat,kontak_rt").eq("singleton", true).maybeSingle();
      if (error) { setError("Pengaturan RT belum dapat dibaca. Periksa hak akses."); return; }
      if (!data) { setError("Data identitas RT belum tersedia. Hubungi Super Admin."); return; }
      setSettings(data as RTSettings);
    } catch {
      setError("Koneksi terputus saat memuat Pengaturan RT. Silakan coba lagi.");
    } finally { setSectionLoading(false); }
  }
  async function saveSettings() {
    if (!supabase || !settings || !isSuper || !canEditSettings) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const { error } = await supabase.from("pengaturan_rt").update({ ...settings, updated_by: userId, updated_at: new Date().toISOString() }).eq("singleton", true);
      if (error) setError("Perubahan belum tersimpan. Pastikan akun memiliki hak Super Admin.");
      else setMessage("Pengaturan RT berhasil disimpan.");
    } catch {
      setError("Koneksi terputus. Perubahan Pengaturan RT belum dapat dipastikan tersimpan; muat ulang sebelum mencoba lagi.");
    } finally { setBusy(false); }
  }
  async function loadOfficers() {
    if (!supabase) { setError("Koneksi database belum tersedia."); return; }
    setSectionLoading(true); setOfficers([]); setError("");
    try {
      const { data, error } = await supabase.from("susunan_pengurus_rt").select("id,kode_jabatan,jabatan,nama_pengurus,urutan,tampil_tanda_tangan,is_active").order("urutan", { ascending: true });
      if (error) { setError("Susunan pengurus belum dapat dimuat. Periksa hak akses akun."); return; }
      setOfficers((data ?? []) as typeof officers);
    } catch {
      setError("Koneksi terputus saat memuat susunan pengurus. Silakan coba lagi.");
    } finally { setSectionLoading(false); }
  }
  function resetOfficerDraft() {
    setOfficerDraft({ kode_jabatan: "", jabatan: "", nama_pengurus: "", urutan: officers.length + 1, tampil_tanda_tangan: true, is_active: true });
  }
  async function saveOfficer() {
    const canWriteOfficer = isSuper || (role === "sekretaris" && (officerDraft.id ? canEditSettings : canAddSettings));
    if (!supabase || !canWriteOfficer) return;
    if (!officerDraft.kode_jabatan.trim() || !officerDraft.jabatan.trim() || !officerDraft.nama_pengurus.trim()) {
      setError("Kode jabatan, jabatan, dan nama pengurus wajib diisi."); return;
    }
    setBusy(true); setError(""); setMessage("");
    const payload = {
      kode_jabatan: officerDraft.kode_jabatan.trim().toUpperCase(),
      jabatan: officerDraft.jabatan.trim(),
      nama_pengurus: officerDraft.nama_pengurus.trim(),
      urutan: Math.max(1, Number(officerDraft.urutan) || 1),
      tampil_tanda_tangan: officerDraft.tampil_tanda_tangan,
      is_active: officerDraft.is_active,
      updated_by: userId,
    };
    try {
      const result = officerDraft.id
        ? await supabase.from("susunan_pengurus_rt").update(payload).eq("id", officerDraft.id)
        : await supabase.from("susunan_pengurus_rt").insert({ ...payload, created_by: userId });
      if (result.error) { setError("Data pengurus belum tersimpan. Periksa kembali hak akses dan isian."); return; }
      setMessage("Susunan pengurus berhasil disimpan.");
      resetOfficerDraft();
      await loadOfficers();
    } catch {
      setError("Koneksi terputus. Perubahan susunan pengurus belum dapat dipastikan tersimpan.");
    } finally { setBusy(false); }
  }
  async function loadAudit() {
    if (!supabase) return;
    setSectionLoading(true); setAudit([]); setError("");
    try {
      const [logs, people] = await Promise.all([
        supabase.from("audit_logs").select("id,event_key,entity_table,reason,created_at,actor_user_id").order("created_at", { ascending: false }).limit(100),
        supabase.from("profiles").select("id,display_name"),
      ]);
      if (logs.error || people.error) { setError("Riwayat aktivitas tidak dapat dimuat untuk akun ini."); return; }
      const names = new Map((people.data ?? []).map((person) => [person.id, person.display_name]));
      setAudit((logs.data ?? []).map((item) => ({
        ...item,
        actor_name: item.actor_user_id ? names.get(item.actor_user_id) ?? null : null,
      })) as AuditRow[]);
    } catch {
      setError("Koneksi terputus saat memuat riwayat aktivitas. Silakan coba lagi.");
    } finally { setSectionLoading(false); }
  }
  async function loadModulePermissions(targetUserId: string) {
    const requestId = ++permissionRequestId.current;
    if (!supabase || !isSuper || !targetUserId) { setModulePermissions([]); setPermissionLoadedFor(""); setPermissionsLoading(false); return; }
    setPermissionsLoading(true);
    setPermissionLoadedFor("");
    setModulePermissions([]);
    try {
      const db = supabase as any;
      const { data, error } = await db.from("user_module_permissions").select("module_key,can_view,can_add,can_edit,can_delete,can_correct,can_approve,can_export").eq("user_id", targetUserId);
      if (requestId !== permissionRequestId.current) return;
      if (error) { setError("Pengaturan izin modul belum dapat dimuat."); return; }
      const rows = (data ?? []) as unknown as ModulePermission[];
      setModulePermissions(permissionModules.map((m) => rows.find((r) => r.module_key === m.key) ?? ({ module_key: m.key, can_view: false, can_add: false, can_edit: false, can_delete: false, can_correct: false, can_approve: false, can_export: false })));
      setPermissionLoadedFor(targetUserId);
    } catch {
      if (requestId === permissionRequestId.current) setError("Koneksi terputus saat memuat izin modul.");
    } finally {
      if (requestId === permissionRequestId.current) setPermissionsLoading(false);
    }
  }
  async function saveModulePermissions() {
    if (!supabase || !isSuper || !permissionUserId || permissionsLoading || permissionLoadedFor !== permissionUserId || modulePermissions.length !== permissionModules.length) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const payload = modulePermissions.map((p) => ({ ...p, can_view: p.can_view || p.can_add || p.can_edit || p.can_delete || p.can_correct || p.can_approve || p.can_export, user_id: permissionUserId, updated_by: userId, updated_at: new Date().toISOString() }));
      const db = supabase as any;
      const { error } = await db.from("user_module_permissions").upsert(payload, { onConflict: "user_id,module_key" });
      if (error) { setError("Izin modul belum tersimpan. Periksa kebijakan akses database."); return; }
      setModulePermissions(payload.map(({ user_id, updated_by, updated_at, ...permission }) => permission));
      setMessage("Pengaturan izin modul berhasil disimpan.");
    } catch {
      setError("Koneksi terputus. Izin modul belum dapat dipastikan tersimpan; muat ulang sebelum mencoba lagi.");
    } finally { setBusy(false); }
  }
  async function loadUsers() {
    if (!supabase || !isSuper) return;
    setSectionLoading(true); setUsers([]); setError("");
    try {
      const [p, r] = await Promise.all([
        supabase.from("profiles").select("id,display_name,is_active").order("created_at", { ascending: true }),
        supabase.from("user_roles").select("user_id,role"),
      ]);
      if (p.error || r.error) { setError("Daftar pengguna hanya dapat dibaca oleh akun yang berwenang."); return; }
      const roleMap = new Map<string, AppRole[]>();
      (r.data ?? []).forEach((x) => roleMap.set(x.user_id, [...(roleMap.get(x.user_id) ?? []), x.role]));
      setUsers((p.data ?? []).map((x) => ({ ...x, roles: roleMap.get(x.id) ?? [] })));
    } catch {
      setError("Koneksi terputus saat memuat daftar pengguna. Silakan coba lagi.");
    } finally { setSectionLoading(false); }
  }
  async function callAdminUserFunction(payload: Record<string, unknown>) {
    if (!supabase || !isSuper) return false;
    const { data, error } = await supabase.functions.invoke("admin-users", { body: payload });
    if (error || data?.error) { setError(data?.error ?? error?.message ?? "Permintaan admin gagal."); return false; }
    return true;
  }
  async function createUser() {
    if (!createName.trim() || !createEmail.trim() || createPassword.length < 12) { setError("Nama, email, dan kata sandi awal minimal 12 karakter wajib diisi."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const ok = await callAdminUserFunction({ action: "create_user", email: createEmail, display_name: createName, temporary_password: createPassword, role: createRole });
      if (!ok) return;
      setCreateEmail(""); setCreateName(""); setCreatePassword(""); setCreateRole("admin_petugas");
      setMessage("Akun pengurus berhasil dibuat."); await loadUsers();
    } catch {
      setError("Koneksi terputus. Status pembuatan akun belum dapat dipastikan; periksa daftar pengguna sebelum mengulang.");
    } finally { setBusy(false); }
  }
  async function resetUserPassword(targetUserId: string) {
    if (resetPassword.length < 12) { setError("Kata sandi baru minimal 12 karakter."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const ok = await callAdminUserFunction({ action: "reset_password", user_id: targetUserId, temporary_password: resetPassword });
      if (!ok) return;
      setResetTarget(null); setResetPassword(""); setMessage("Kata sandi akun berhasil direset.");
    } catch {
      setError("Koneksi terputus. Status reset kata sandi belum dapat dipastikan; pastikan dengan pengguna sebelum mengulang.");
    } finally { setBusy(false); }
  }

  async function grantRole(targetUserId: string) {
    if (!supabase || !isSuper) return;
    const selectedRole = roleDrafts[targetUserId];
    if (!selectedRole) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const ok = await callAdminUserFunction({ action: "assign_role", user_id: targetUserId, role: selectedRole });
      if (ok) {
        setRoleDrafts((v) => ({ ...v, [targetUserId]: "" as AppRole }));
        setMessage("Peran berhasil ditambahkan.");
        await loadUsers();
      }
    } catch {
      setError("Koneksi terputus. Perubahan peran belum dapat dipastikan; periksa daftar peran sebelum mengulang.");
    } finally { setBusy(false); }
  }
  async function revokeRole(targetUserId: string, targetRole: AppRole) {
    if (!supabase || !isSuper) return;
    if (targetRole === "super_admin" && users.filter((u) => u.is_active && u.roles.includes("super_admin")).length <= 1) {
      setError("Peran Super Admin terakhir pada akun aktif tidak dapat dicabut. Tetapkan Super Admin pengganti terlebih dahulu.");
      return;
    }
    if (targetUserId === userId && targetRole === "super_admin") {
      setError("Peran Super Admin akun yang sedang digunakan tidak dapat dicabut dari halaman ini."); return;
    }
    setBusy(true); setError(""); setMessage("");
    try {
      const ok = await callAdminUserFunction({ action: "revoke_role", user_id: targetUserId, role: targetRole });
      if (ok) { setMessage("Peran berhasil dicabut."); await loadUsers(); }
    } catch {
      setError("Koneksi terputus. Status pencabutan peran belum dapat dipastikan; periksa daftar peran sebelum mengulang.");
    } finally { setBusy(false); }
  }
  async function toggleUserActive(targetUserId: string, active: boolean) {
    if (!supabase || !isSuper) return;
    const target = users.find((u) => u.id === targetUserId);
    if (!active && target?.is_active && target.roles.includes("super_admin") && users.filter((u) => u.is_active && u.roles.includes("super_admin")).length <= 1) {
      setError("Super Admin aktif terakhir tidak dapat dinonaktifkan. Aktifkan akun Super Admin pengganti terlebih dahulu.");
      return;
    }
    if (targetUserId === userId && !active) { setError("Akun yang sedang digunakan tidak dapat dinonaktifkan dari sini."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const ok = await callAdminUserFunction({ action: "set_user_active", user_id: targetUserId, active });
      if (ok) { setMessage(active ? "Akun diaktifkan." : "Akun dinonaktifkan; akses database akun tersebut langsung dibatasi."); await loadUsers(); }
    } catch {
      setError("Koneksi terputus. Status akun belum dapat dipastikan; periksa daftar pengguna sebelum mengulang.");
    } finally { setBusy(false); }
  }
  async function loadProfile() {
    if (!supabase) return;
    setSectionLoading(true); setAvatarUrl(""); setAvatarPath(null); setError("");
    try {
      const [profileResult, authResult] = await Promise.all([
        supabase.from("profiles").select("display_name,avatar_path").eq("id", userId).maybeSingle(),
        supabase.auth.getUser(),
      ]);
      if (profileResult.error || authResult.error || !authResult.data.user) {
        setError("Profil akun belum dapat dimuat. Periksa sesi dan hak akses akun.");
        return;
      }
      setDisplayName(profileResult.data?.display_name ?? "");
      setAccountEmail(authResult.data.user.email ?? "");
      const path = profileResult.data?.avatar_path ?? null;
      setAvatarPath(path);
      if (path) {
        const { data, error: avatarError } = await supabase.storage.from("ruang23-profil").createSignedUrl(path, 3600);
        if (avatarError) setError("Profil berhasil dimuat, tetapi foto profil belum dapat ditampilkan.");
        setAvatarUrl(data?.signedUrl ?? "");
      } else setAvatarUrl("");
    } catch {
      setError("Koneksi terputus saat memuat profil. Silakan coba lagi.");
    } finally { setSectionLoading(false); }
  }
  async function uploadAvatar(file: File) {
    if (!supabase) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Foto harus JPG, PNG, atau WebP."); return; }
    if (file.size > 2 * 1024 * 1024) { setError("Ukuran foto maksimal 2 MB."); return; }
    setBusy(true); setError(""); setMessage("");
    const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const nextPath = userId + "/" + crypto.randomUUID() + "." + extension;
    let uploaded = false;
    try {
      const { error: uploadError } = await supabase.storage.from("ruang23-profil").upload(nextPath, file, { contentType: file.type, upsert: false });
      if (uploadError) { setError("Foto belum berhasil diunggah. Periksa koneksi dan hak akses."); return; }
      uploaded = true;
      const { error: updateError } = await supabase.from("profiles").update({ avatar_path: nextPath }).eq("id", userId);
      if (updateError) {
        const { error: cleanupError } = await supabase.storage.from("ruang23-profil").remove([nextPath]);
        uploaded = Boolean(cleanupError);
        setError(cleanupError ? "Profil gagal diperbarui dan file foto sementara perlu diperiksa." : "Foto terunggah, tetapi profil belum berhasil diperbarui.");
        return;
      }
      uploaded = false;
      let cleanupWarning = false;
      if (avatarPath) {
        const { error: cleanupError } = await supabase.storage.from("ruang23-profil").remove([avatarPath]);
        cleanupWarning = Boolean(cleanupError);
      }
      const { data, error: signedUrlError } = await supabase.storage.from("ruang23-profil").createSignedUrl(nextPath, 3600);
      setAvatarPath(nextPath); setAvatarUrl(data?.signedUrl ?? "");
      if (signedUrlError) setError("Foto tersimpan, tetapi pratinjau belum dapat dimuat. Buka kembali halaman profil.");
      else if (cleanupWarning) setMessage("Foto profil diperbarui. Foto lama belum berhasil dibersihkan dari penyimpanan.");
      else setMessage("Foto profil berhasil diperbarui.");
    } catch {
      setError(uploaded ? "Koneksi terputus setelah unggah. Periksa profil dan penyimpanan sebelum mengulang." : "Foto profil belum dapat diproses karena koneksi bermasalah.");
    } finally { setBusy(false); }
  }
  async function removeAvatar() {
    if (!supabase || !avatarPath) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const oldPath = avatarPath;
      const { error } = await supabase.from("profiles").update({ avatar_path: null }).eq("id", userId);
      if (error) { setError("Foto profil belum berhasil dilepas dari akun."); return; }
      setAvatarPath(null); setAvatarUrl("");
      const { error: storageError } = await supabase.storage.from("ruang23-profil").remove([oldPath]);
      if (storageError) setMessage("Foto sudah dilepas dari profil, tetapi berkas lama belum berhasil dibersihkan dari penyimpanan.");
      else setMessage("Foto profil berhasil dihapus.");
    } catch {
      setError("Koneksi terputus. Periksa kembali foto profil sebelum mengulangi tindakan.");
    } finally { setBusy(false); }
  }

  async function saveProfile() {
    if (!supabase) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const { error } = await supabase.from("profiles").update({ display_name: displayName.trim() }).eq("id", userId);
      if (error) setError("Nama profil belum berhasil diperbarui.");
      else setMessage("Profil berhasil diperbarui.");
    } catch {
      setError("Koneksi terputus. Nama profil belum dapat dipastikan tersimpan.");
    } finally { setBusy(false); }
  }
  async function changePassword() {
    if (!supabase || newPassword.length < 12) { setError("Kata sandi baru minimal 12 karakter."); return; }
    if (newPassword !== confirmPassword) { setError("Konfirmasi kata sandi belum sama."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) setError("Kata sandi belum berhasil diubah. Silakan masuk ulang jika sesi sudah kedaluwarsa.");
      else { setNewPassword(""); setConfirmPassword(""); setMessage("Kata sandi berhasil diperbarui."); }
    } catch {
      setError("Koneksi terputus. Perubahan kata sandi belum dapat dipastikan. Coba masuk ulang sebelum mengulangi.");
    } finally { setBusy(false); }
  }

  const visibleSections = sections.filter((item) => item.id === "profile" || item.id === "appearance" || item.id === "pwa" || (item.id === "users" && isSuper) || (item.id === "audit" && ["super_admin","ketua_rt","bendahara","sekretaris"].includes(role ?? "")) || ((item.id === "rt" || item.id === "officers") && (isSuper || canViewSettings)));
  const current = sections.find((item) => item.id === section);
  return <main className="module-page">
    <header className="module-header"><button className="back-button" type="button" onClick={section === "home" ? onBack : () => { setSection("home"); setError(""); setMessage(""); }}><AppIcon name="arrow-left" size={16} /> {section === "home" ? "Kembali" : "Pengaturan"}</button></header>
    <div className="module-heading"><div className="page-title-row"><span className="page-title-icon" aria-hidden="true"><AppIcon name="settings" size={23} /></span><div><p className="eyebrow">KONFIGURASI RUANG KERJA</p><h2>{current?.title ?? "Pengaturan"}</h2><p className="muted">{current?.desc ?? "Kelola identitas RT, akses pengurus, keamanan, dan preferensi aplikasi."}</p></div></div></div>
    {error && <p className="alert error" role="alert">{error}</p>}{message && <p className="alert success" role="status">{message}</p>}
    {section === "home" && <div className="settings-menu-grid">{visibleSections.map((item) => <button key={item.id} type="button" className="settings-menu-item" onClick={() => { setSection(item.id); setError(""); setMessage(""); }}><span className="settings-menu-number" aria-hidden="true"><AppIcon name={item.icon} size={21} /></span><span><strong>{item.title}</strong><small>{item.desc}</small></span><b>↗</b></button>)}</div>}
    {section === "rt" && <section className="settings-card">{settingsPermissionLoading ? <p className="muted">Memeriksa izin…</p> : !canViewSettings ? <p className="small-note">Akun ini belum memiliki izin melihat Pengaturan RT.</p> : sectionLoading ? <p className="muted">Memuat identitas RT…</p> : <>
      {!isSuper && <p className="small-note">Hanya Super Admin yang dapat mengubah identitas RT. Akun lain dapat melihat pengaturan.</p>}
      {settings ? <div className="settings-form-grid">
        {([["nama_portal","Nama portal"],["tagline","Tagline"],["rt","Nomor RT"],["rw","Nomor RW"],["kelurahan","Kelurahan"],["kecamatan","Kecamatan"],["kabupaten","Kabupaten"],["provinsi","Provinsi"],["alamat_surat","Alamat surat"],["kontak_rt","Kontak RT"]] as const).map(([key,label]) => <label key={key} className="settings-field"><span>{label}</span><input disabled={!isSuper} value={settings[key] ?? ""} onChange={(e) => setSettings((v) => v ? { ...v, [key]: e.target.value } : v)} /></label>)}
      </div> : <p className="muted">Memuat pengaturan RT…</p>}
      {isSuper && <div className="settings-actions"><button className="primary-button" type="button" disabled={busy || !settings} onClick={() => void saveSettings()}><AppIcon name="save" size={17} /> {busy ? "Menyimpan…" : "Simpan Pengaturan RT"}</button></div>}
      <p className="small-note">Susunan nama dan jabatan pengurus tetap dikelola pada data pengurus yang sudah tersedia; perubahan struktur database tidak dilakukan dari halaman ini.</p>
    </> }</section>}
    {section === "officers" && <section className="settings-card">{settingsPermissionLoading ? <p className="muted">Memeriksa izin…</p> : !canViewSettings ? <p className="small-note">Akun ini belum memiliki izin melihat susunan pengurus.</p> : sectionLoading ? <p className="muted">Memuat susunan pengurus…</p> : <>
      {(isSuper || (role === "sekretaris" && (officerDraft.id ? canEditSettings : canAddSettings))) ? <>
        <h3>{officerDraft.id ? "Ubah Pengurus" : "Tambah Pengurus"}</h3>
        <div className="settings-form-grid">
          <label className="settings-field"><span>Kode jabatan</span><input value={officerDraft.kode_jabatan} onChange={(e) => setOfficerDraft((v) => ({ ...v, kode_jabatan: e.target.value }))} placeholder="KETUA_RT" /></label>
          <label className="settings-field"><span>Nama jabatan</span><input value={officerDraft.jabatan} onChange={(e) => setOfficerDraft((v) => ({ ...v, jabatan: e.target.value }))} placeholder="Ketua RT" /></label>
          <label className="settings-field"><span>Nama pengurus</span><input value={officerDraft.nama_pengurus} onChange={(e) => setOfficerDraft((v) => ({ ...v, nama_pengurus: e.target.value }))} placeholder="Nama lengkap" /></label>
          <label className="settings-field"><span>Urutan tampil</span><input type="number" min="1" value={officerDraft.urutan} onChange={(e) => setOfficerDraft((v) => ({ ...v, urutan: Number(e.target.value) }))} /></label>
          <label className="settings-field settings-check"><span><input type="checkbox" checked={officerDraft.tampil_tanda_tangan} onChange={(e) => setOfficerDraft((v) => ({ ...v, tampil_tanda_tangan: e.target.checked }))} /> Tampilkan area tanda tangan</span></label>
          <label className="settings-field settings-check"><span><input type="checkbox" checked={officerDraft.is_active} onChange={(e) => setOfficerDraft((v) => ({ ...v, is_active: e.target.checked }))} /> Pengurus aktif</span></label>
        </div>
        <div className="settings-actions"><button className="primary-button" type="button" disabled={busy} onClick={() => void saveOfficer()}><AppIcon name={officerDraft.id ? "save" : "user-plus"} size={17} /> {busy ? "Menyimpan…" : officerDraft.id ? "Simpan Perubahan" : "Tambah Pengurus"}</button>{officerDraft.id && <button className="secondary-button" type="button" onClick={resetOfficerDraft}><AppIcon name="x" size={16} /> Batal</button>}</div>
      </> : <p className="small-note">Hanya Super Admin dan Sekretaris yang dapat mengubah susunan pengurus.</p>}
      <div className="settings-table-wrap"><table className="settings-table"><thead><tr><th>Urutan</th><th>Jabatan</th><th>Nama</th><th>Status</th><th></th></tr></thead><tbody>{officers.map((o) => <tr key={o.id}><td>{o.urutan}</td><td>{o.jabatan}<small>{o.kode_jabatan}</small></td><td>{o.nama_pengurus}</td><td>{o.is_active ? "Aktif" : "Nonaktif"}</td><td>{(isSuper || (role === "sekretaris" && canEditSettings)) && <button className="text-button" type="button" onClick={() => setOfficerDraft({ ...o })}><AppIcon name="pencil" size={15} /> Ubah</button>}</td></tr>)}</tbody></table></div>
      {!officers.length && <p className="muted">Belum ada susunan pengurus yang tercatat.</p>}
      <p className="small-note">Data ini digunakan sebagai referensi nama dan jabatan pada dokumen resmi. Penghapusan tidak disediakan agar riwayat dokumen tetap aman; nonaktifkan pengurus yang sudah tidak menjabat.</p>
    </> }</section>}
    {section === "users" && <section className="settings-card">{!isSuper ? <p className="small-note">Pengelolaan akun dan hak akses hanya tersedia untuk Super Admin.</p> : sectionLoading ? <p className="muted">Memuat daftar akun pengurus…</p> : <>
      {isSuper && <div className="settings-user-create"><h3>Tambah Akun Pengurus</h3><div className="settings-form-grid"><label className="settings-field"><span>Nama pengurus</span><input value={createName} onChange={(e) => setCreateName(e.target.value)} placeholder="Nama lengkap" /></label><label className="settings-field"><span>Email login</span><input type="email" value={createEmail} onChange={(e) => setCreateEmail(e.target.value)} placeholder="nama@email.com" /></label><label className="settings-field"><span>Kata sandi awal</span><input type="password" autoComplete="new-password" value={createPassword} onChange={(e) => setCreatePassword(e.target.value)} placeholder="Minimal 12 karakter" /></label><label className="settings-field"><span>Peran awal</span><select value={createRole} onChange={(e) => setCreateRole(e.target.value as AppRole)}>{(["ketua_rt","bendahara","sekretaris","admin_petugas"] as AppRole[]).map((r) => <option key={r} value={r}>{r}</option>)}</select></label></div><div className="settings-actions"><button className="primary-button" type="button" disabled={busy || !createName.trim() || !createEmail.trim() || createPassword.length < 12} onClick={() => void createUser()}>{busy ? "Membuat akun…" : "Buat Akun Pengurus"}</button></div><p className="small-note">Akun dibuat aktif. Bagikan kata sandi awal melalui saluran aman.</p></div>}
      {!isSuper && <p className="small-note">Daftar akun hanya dapat dibaca sesuai kebijakan akses database. Perubahan peran dan status hanya tersedia untuk Super Admin.</p>}
      <div className="settings-table-wrap"><table className="settings-table"><thead><tr><th>Nama akun</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{users.map((u) => <tr key={u.id}>
        <td>{u.display_name || "Belum ada nama"}{u.id === userId ? " · Anda" : ""}</td>
        <td><div className="settings-role-list">{u.roles.map((r) => <span key={r}>{r}{isSuper && !(u.id === userId && r === "super_admin") && <button type="button" disabled={busy} aria-label={`Cabut peran ${r}`} onClick={() => void revokeRole(u.id, r)}>×</button>}</span>)}{!u.roles.length && "Belum ditetapkan"}</div>
          {isSuper && <div className="settings-role-add"><select aria-label="Pilih peran" value={roleDrafts[u.id] ?? ""} onChange={(e) => setRoleDrafts((v) => ({ ...v, [u.id]: e.target.value as AppRole }))}><option value="">Tambah peran…</option>{(["super_admin","ketua_rt","bendahara","sekretaris","admin_petugas"] as AppRole[]).filter((r) => !u.roles.includes(r)).map((r) => <option key={r} value={r}>{r}</option>)}</select><button type="button" disabled={busy || !roleDrafts[u.id]} onClick={() => void grantRole(u.id)}>Tambah</button></div>}
        </td>
        <td>{u.is_active ? "Aktif" : "Nonaktif"}</td>
        <td>{isSuper && <div className="settings-user-actions"><button className="text-button" type="button" disabled={busy || u.id === userId} onClick={() => void toggleUserActive(u.id, !u.is_active)}>{u.is_active ? "Nonaktifkan" : "Aktifkan"}</button><button className="text-button" type="button" disabled={busy} onClick={() => { setResetTarget(resetTarget === u.id ? null : u.id); setResetPassword(""); }}>Reset sandi</button>{resetTarget === u.id && <div className="settings-reset-inline"><input type="password" autoComplete="new-password" placeholder="Kata sandi baru (min. 12)" value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} /><button type="button" disabled={busy || resetPassword.length < 12} onClick={() => void resetUserPassword(u.id)}>Simpan</button></div>}</div>}</td>
      </tr>)}</tbody></table></div>
      <p className="small-note">Super Admin dapat menambah atau mencabut peran yang sudah ada dan mengaktifkan/menonaktifkan akun. Akun yang sedang digunakan dilindungi dari penonaktifan dan pencabutan peran Super Admin.</p>
      <p className="small-note">Pembuatan akun dan reset kata sandi menggunakan Edge Function dengan verifikasi JWT dan pemeriksaan Super Admin aktif. Service-role key hanya berada di server. Izin modul ditegakkan oleh kebijakan RLS pada tabel terkait. Hak Super Admin tetap penuh; izin akun lain mengikuti pengaturan per modul.</p>
      {isSuper && <div className="settings-user-create"><h3>Hak Akses per Modul</h3><label className="settings-field"><span>Pilih akun pengurus</span><select value={permissionUserId} disabled={busy} onChange={(e) => { setPermissionUserId(e.target.value); void loadModulePermissions(e.target.value); }}><option value="">Pilih akun…</option>{users.map((u) => <option key={u.id} value={u.id}>{u.display_name || u.id} · {u.roles.join(", ") || "Tanpa peran"}</option>)}</select></label>{permissionUserId && (permissionsLoading ? <p className="small-note">Memuat izin akun…</p> : <><div className="settings-permission-grid">{modulePermissions.map((p) => <div className="settings-permission-row" key={p.module_key}><strong>{permissionModules.find((m) => m.key === p.module_key)?.label}</strong><div>{permissionActions.map(([key,label]) => <label key={key}><input type="checkbox" checked={p[key]} onChange={(e) => setModulePermissions((rows) => rows.map((row) => row.module_key !== p.module_key ? row : key === "can_view" && !e.target.checked ? { ...row, can_view: false, can_add: false, can_edit: false, can_delete: false, can_correct: false, can_approve: false, can_export: false } : { ...row, [key]: e.target.checked, ...(key !== "can_view" && e.target.checked ? { can_view: true } : {}) }))} />{label}</label>)}</div></div>)}</div><div className="settings-actions"><button className="primary-button" type="button" disabled={busy || permissionsLoading || permissionLoadedFor !== permissionUserId || modulePermissions.length !== permissionModules.length} onClick={() => void saveModulePermissions()}>{busy ? "Menyimpan…" : "Simpan Hak Akses"}</button></div><p className="small-note">Izin disimpan per akun dan modul serta ditegakkan oleh RLS pada tabel terkait. Super Admin selalu memiliki akses penuh. Akun non-Super Admin tanpa pengaturan izin modul akan ditolak sampai hak aksesnya ditetapkan oleh Super Admin. Setiap tindakan otomatis mensyaratkan izin Lihat.</p></>)}</div>}
    </> }</section>}
    {section === "audit" && <section className="settings-card">{!["super_admin","ketua_rt","bendahara","sekretaris"].includes(role ?? "") ? <p className="small-note">Akun ini belum memiliki izin melihat riwayat aktivitas.</p> : sectionLoading ? <p className="muted">Memuat riwayat aktivitas…</p> : <><p className="small-note">Menampilkan hingga 100 aktivitas terbaru yang boleh dibaca oleh peran akun ini.</p><div className="settings-audit-list">{audit.map((item) => <article key={item.id}><div><strong>{item.event_key}</strong><small>{item.entity_table}{item.actor_name ? " · oleh " + item.actor_name : ""}{item.reason ? " · " + item.reason : ""}</small></div><time>{new Date(item.created_at).toLocaleString("id-ID")}</time></article>)}{!audit.length && <p className="muted">Belum ada aktivitas yang dapat ditampilkan.</p>}</div></>}</section>}
    {section === "profile" && <section className="settings-card">{sectionLoading ? <p className="muted">Memuat profil akun…</p> : <><h3>Foto Profil</h3><div className="profile-avatar-editor"><div className="profile-avatar-preview">{avatarUrl ? <img src={avatarUrl} alt="Foto profil saat ini" /> : <span>{(displayName.trim()[0] || accountEmail[0] || "P").toUpperCase()}</span>}</div><div className="profile-avatar-actions"><label className="secondary-button profile-upload-button" htmlFor="profile-avatar-file">{busy ? "Memproses…" : avatarPath ? "Ganti Foto" : "Unggah Foto"}</label><input id="profile-avatar-file" className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadAvatar(file); e.currentTarget.value = ""; }} /><small>JPG, PNG, atau WebP · Maksimal 2 MB</small>{avatarPath && <button className="text-button" type="button" disabled={busy} onClick={() => void removeAvatar()}>Hapus foto</button>}</div></div><div className="settings-divider" /><h3>Informasi Akun</h3><label className="settings-field"><span>Email login</span><input value={accountEmail} readOnly disabled /></label><label className="settings-field"><span>Nama tampilan</span><input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Nama lengkap pengurus" maxLength={80} /></label><div className="settings-actions"><button className="primary-button" type="button" disabled={busy || !displayName.trim()} onClick={() => void saveProfile()}>{busy ? "Menyimpan…" : "Simpan Profil"}</button></div><div className="settings-divider" /><h3>Keamanan Akun</h3><label className="settings-field"><span>Kata sandi baru</span><input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Minimal 12 karakter" /></label><label className="settings-field"><span>Ulangi kata sandi baru</span><input type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Ketik ulang kata sandi baru" /></label><div className="settings-actions"><button className="primary-button" type="button" disabled={busy || newPassword.length < 12 || newPassword !== confirmPassword} onClick={() => void changePassword()}>{busy ? "Memproses…" : "Ubah Kata Sandi"}</button></div><p className="small-note">Email login ditampilkan sebagai informasi akun. Untuk keamanan, perubahan email belum disediakan. Kata sandi baru minimal 12 karakter dan harus dikonfirmasi.</p></>}</section>}
    {section === "appearance" && <section className="settings-card"><p>Preferensi tampilan tersedia pada halaman khusus.</p><button className="primary-button" type="button" onClick={onOpenAppearance}>Buka Pengaturan Tampilan</button></section>}
    {section === "pwa" && <PWASettings />}
    <footer>RUANG 23 · Kelurahan Pabuaran · Cibinong · Bogor</footer>
  </main>;
}
