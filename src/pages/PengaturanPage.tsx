import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Props = { role: string | null; userId: string; onBack: () => void; onSignOut: () => void };
type RTSettings = { nama_portal: string; tagline: string; rt: string; rw: string; kelurahan: string; kecamatan: string; kabupaten: string; provinsi: string; alamat_surat: string | null; kontak_rt: string | null };
type AuditRow = { id: string; event_key: string; entity_table: string; reason: string | null; created_at: string; actor_user_id: string | null };

const sections = [
  { id: "rt", title: "Pengaturan RT", desc: "Identitas portal, wilayah, alamat surat, dan kontak RT.", icon: "01" },
  { id: "users", title: "Pengguna & Hak Akses", desc: "Daftar akun pengurus, peran, dan status akses.", icon: "02" },
  { id: "audit", title: "Riwayat Aktivitas", desc: "Jejak perubahan administrasi dan aktivitas sistem.", icon: "03" },
  { id: "profile", title: "Profil & Keamanan", desc: "Informasi akun dan penggantian kata sandi.", icon: "04" },
  { id: "appearance", title: "Pengaturan Tampilan", desc: "Tema, ukuran teks, dan warna aksen.", icon: "05" },
] as const;

export default function PengaturanPage({ role, userId, onBack, onSignOut }: Props) {
  const [section, setSection] = useState<string>("home");
  const [settings, setSettings] = useState<RTSettings | null>(null);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [users, setUsers] = useState<{ id: string; display_name: string | null; is_active: boolean; role: string | null }[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const isSuper = role === "super_admin";

  useEffect(() => {
    if (!supabase) return;
    if (section === "rt") void loadSettings();
    if (section === "audit") void loadAudit();
    if (section === "users") void loadUsers();
    if (section === "profile") void loadProfile();
  }, [section]);

  async function loadSettings() {
    if (!supabase) return;
    const { data, error } = await supabase.from("pengaturan_rt").select("nama_portal,tagline,rt,rw,kelurahan,kecamatan,kabupaten,provinsi,alamat_surat,kontak_rt").eq("singleton", true).maybeSingle();
    if (error) { setError("Pengaturan RT belum dapat dibaca. Periksa hak akses."); return; }
    if (data) setSettings(data as RTSettings);
  }
  async function saveSettings() {
    if (!supabase || !settings || !isSuper) return;
    setBusy(true); setError(""); setMessage("");
    const { error } = await supabase.from("pengaturan_rt").update({ ...settings, updated_by: userId, updated_at: new Date().toISOString() }).eq("singleton", true);
    setBusy(false);
    if (error) setError("Perubahan belum tersimpan. Pastikan akun memiliki hak Super Admin.");
    else setMessage("Pengaturan RT berhasil disimpan.");
  }
  async function loadAudit() {
    if (!supabase) return;
    const { data, error } = await supabase.from("audit_logs").select("id,event_key,entity_table,reason,created_at,actor_user_id").order("created_at", { ascending: false }).limit(100);
    if (error) setError("Riwayat aktivitas tidak dapat dimuat untuk akun ini.");
    else setAudit((data ?? []) as AuditRow[]);
  }
  async function loadUsers() {
    if (!supabase) return;
    const [p, r] = await Promise.all([
      supabase.from("profiles").select("id,display_name,is_active").order("created_at", { ascending: true }),
      supabase.from("user_roles").select("user_id,role"),
    ]);
    if (p.error || r.error) { setError("Daftar pengguna hanya dapat dibaca oleh akun yang berwenang."); return; }
    const roleMap = new Map((r.data ?? []).map((x) => [x.user_id, x.role]));
    setUsers((p.data ?? []).map((x) => ({ ...x, role: roleMap.get(x.id) ?? null })));
  }
  async function loadProfile() {
    if (!supabase) return;
    const { data } = await supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle();
    setDisplayName(data?.display_name ?? "");
  }
  async function saveProfile() {
    if (!supabase) return;
    setBusy(true); setError(""); setMessage("");
    const { error } = await supabase.from("profiles").update({ display_name: displayName.trim() }).eq("id", userId);
    setBusy(false);
    if (error) setError("Nama profil belum berhasil diperbarui.");
    else setMessage("Profil berhasil diperbarui.");
  }
  async function changePassword() {
    if (!supabase || newPassword.length < 8) { setError("Kata sandi baru minimal 8 karakter."); return; }
    setBusy(true); setError(""); setMessage("");
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setBusy(false);
    if (error) setError("Kata sandi belum berhasil diubah.");
    else { setNewPassword(""); setMessage("Kata sandi berhasil diperbarui."); }
  }

  const current = sections.find((item) => item.id === section);
  return <main className="module-page">
    <header className="module-header"><button className="back-button" type="button" onClick={section === "home" ? onBack : () => { setSection("home"); setError(""); setMessage(""); }}>← {section === "home" ? "Kembali" : "Pengaturan"}</button><div className="module-header-actions"><button className="signout-button" type="button" onClick={onSignOut}>Keluar</button></div></header>
    <div className="module-heading"><p className="eyebrow">KONFIGURASI RUANG KERJA</p><h2>{current?.title ?? "Pengaturan"}</h2><p className="muted">{current?.desc ?? "Kelola identitas RT, akses pengurus, keamanan, dan preferensi aplikasi."}</p></div>
    {error && <p className="alert error" role="alert">{error}</p>}{message && <p className="alert success" role="status">{message}</p>}
    {section === "home" && <div className="settings-menu-grid">{sections.map((item) => <button key={item.id} type="button" className="settings-menu-item" onClick={() => { setSection(item.id); setError(""); setMessage(""); }}><span className="settings-menu-number">{item.icon}</span><span><strong>{item.title}</strong><small>{item.desc}</small></span><b>↗</b></button>)}</div>}
    {section === "rt" && <section className="settings-card">
      {!isSuper && <p className="small-note">Hanya Super Admin yang dapat mengubah identitas RT. Akun lain dapat melihat pengaturan.</p>}
      {settings ? <div className="settings-form-grid">
        {([["nama_portal","Nama portal"],["tagline","Tagline"],["rt","Nomor RT"],["rw","Nomor RW"],["kelurahan","Kelurahan"],["kecamatan","Kecamatan"],["kabupaten","Kabupaten"],["provinsi","Provinsi"],["alamat_surat","Alamat surat"],["kontak_rt","Kontak RT"]] as const).map(([key,label]) => <label key={key} className="settings-field"><span>{label}</span><input disabled={!isSuper} value={settings[key] ?? ""} onChange={(e) => setSettings((v) => v ? { ...v, [key]: e.target.value } : v)} /></label>)}
      </div> : <p className="muted">Memuat pengaturan RT…</p>}
      {isSuper && <div className="settings-actions"><button className="primary-button" type="button" disabled={busy || !settings} onClick={() => void saveSettings()}>{busy ? "Menyimpan…" : "Simpan Pengaturan RT"}</button></div>}
      <p className="small-note">Susunan nama dan jabatan pengurus tetap dikelola pada data pengurus yang sudah tersedia; perubahan struktur database tidak dilakukan dari halaman ini.</p>
    </section>}
    {section === "users" && <section className="settings-card">
      {!isSuper && <p className="small-note">Daftar akun hanya dapat dibaca sesuai kebijakan akses database.</p>}
      <div className="settings-table-wrap"><table className="settings-table"><thead><tr><th>Nama akun</th><th>Peran</th><th>Status</th></tr></thead><tbody>{users.map((u) => <tr key={u.id}><td>{u.display_name || "Belum ada nama"}{u.id === userId ? " · Anda" : ""}</td><td>{u.role ?? "Belum ditetapkan"}</td><td>{u.is_active ? "Aktif" : "Nonaktif"}</td></tr>)}</tbody></table></div>
      <p className="small-note">Pembuatan akun, reset kata sandi pengguna lain, dan izin khusus per modul memerlukan alur administrasi Auth yang aman. Bagian tersebut belum diaktifkan agar tidak melewati RLS atau mengekspos kredensial.</p>
    </section>}
    {section === "audit" && <section className="settings-card"><p className="small-note">Menampilkan hingga 100 aktivitas terbaru yang boleh dibaca oleh peran akun ini.</p><div className="settings-audit-list">{audit.map((item) => <article key={item.id}><div><strong>{item.event_key}</strong><small>{item.entity_table}{item.reason ? " · " + item.reason : ""}</small></div><time>{new Date(item.created_at).toLocaleString("id-ID")}</time></article>)}{!audit.length && <p className="muted">Belum ada aktivitas yang dapat ditampilkan.</p>}</div></section>}
    {section === "profile" && <section className="settings-card"><label className="settings-field"><span>Nama tampilan</span><input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Nama pengurus" /></label><div className="settings-actions"><button className="primary-button" type="button" disabled={busy || !displayName.trim()} onClick={() => void saveProfile()}>Simpan Profil</button></div><div className="settings-divider" /><label className="settings-field"><span>Kata sandi baru</span><input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Minimal 8 karakter" /></label><div className="settings-actions"><button className="primary-button" type="button" disabled={busy || newPassword.length < 8} onClick={() => void changePassword()}>Ubah Kata Sandi</button></div><p className="small-note">Perubahan kata sandi berlaku untuk akun yang sedang masuk.</p></section>}
    {section === "appearance" && <section className="settings-card"><p>Preferensi tampilan tersedia pada halaman khusus.</p><button className="primary-button" type="button" onClick={() => window.dispatchEvent(new CustomEvent("ruang23:open-appearance"))}>Buka Pengaturan Tampilan</button></section>}
    <footer>RUANG 23 · Kelurahan Pabuaran · Cibinong · Bogor</footer>
  </main>;
}
