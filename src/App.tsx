import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import KeluargaPage from "./pages/KeluargaPage";
import IuranPage from "./pages/IuranPage";
import PembayaranPage from "./pages/PembayaranPage";
import BukuKasPage from "./pages/BukuKasPage";
import DashboardPage from "./pages/DashboardPage";
import AppHeader from "./components/AppHeader";
import LaporanPage from "./pages/LaporanPage";
import ArsipPage from "./pages/ArsipPage";
import UndanganPage from "./pages/UndanganPage";
import PengaturanTampilanPage from "./pages/PengaturanTampilanPage";
import PengaturanPage from "./pages/PengaturanPage";

type ProfileSummary = { display_name: string | null; role: string | null; is_active: boolean; avatar_url: string | null };

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeModule, setActiveModule] = useState("Beranda");

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let alive = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!alive) return;
      if (sessionError) {
        setError("Sesi tidak dapat diperiksa. Silakan masuk kembali.");
        setSession(null);
      } else setSession(data.session);
      setLoading(false);
    }).catch(() => {
      if (!alive) return;
      setSession(null);
      setError("Koneksi autentikasi gagal diperiksa. Periksa jaringan lalu muat ulang halaman.");
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!alive) return;
      setSession(nextSession);
      if (!nextSession) setProfile(null);
    });

    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session?.user.id) {
      delete document.documentElement.dataset.theme;
      delete document.documentElement.dataset.textSize;
      delete document.documentElement.dataset.accent;
      return;
    }
    let theme = "light", textSize = "normal", accent = "blue";
    try {
      const saved = localStorage.getItem(`ruang23:appearance:${session.user.id}`);
      if (saved) {
        const prefs = JSON.parse(saved) as { theme?: unknown; textSize?: unknown; accent?: unknown };
        theme = prefs.theme === "dark" || prefs.theme === "system" || prefs.theme === "light" ? prefs.theme : theme;
        textSize = prefs.textSize === "small" || prefs.textSize === "normal" || prefs.textSize === "large" ? prefs.textSize : textSize;
        accent = prefs.accent === "navy" || prefs.accent === "sky" || prefs.accent === "blue" ? prefs.accent : accent;
      }
    } catch { /* Keep default preferences if local data is invalid. */ }
    const sync = () => {
      document.documentElement.dataset.theme = theme === "system"
        ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
        : theme;
      document.documentElement.dataset.textSize = textSize;
      document.documentElement.dataset.accent = accent;
    };
    sync();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    if (theme === "system") media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [session?.user.id]);

  useEffect(() => {
    if (!supabase || !session?.user.id) {
      setProfile(null);
      return;
    }
    const client = supabase;

    let alive = true;
    setProfile(null);
    setError("");
    const loadProfile = async () => {
      try {
        const [profileResult, roleResult] = await Promise.all([
          client.from("profiles").select("display_name,is_active,avatar_path").eq("id", session.user.id).maybeSingle(),
          client.from("user_roles").select("role").eq("user_id", session.user.id),
        ]);

        if (!alive) return;
        if (profileResult.error || roleResult.error || !profileResult.data) {
          setError("Profil atau peran akun belum dapat dibaca. Hubungi Super Admin untuk pemeriksaan akses.");
          setProfile({ display_name: session.user.email ?? "Pengurus", role: null, is_active: false, avatar_url: null });
          return;
        }
        const avatarPath = profileResult.data.avatar_path;
        const avatarResult = avatarPath ? await client.storage.from("ruang23-profil").createSignedUrl(avatarPath, 3600) : null;
        if (!alive) return;
        setProfile({
          display_name: profileResult.data.display_name ?? session.user.email ?? "Pengurus",
          avatar_url: avatarResult?.data?.signedUrl ?? null,
          role: ([ "super_admin", "ketua_rt", "bendahara", "sekretaris", "admin_petugas" ] as const).find((candidate) => (roleResult.data ?? []).some((item) => item.role === candidate)) ?? null,
          is_active: profileResult.data.is_active,
        });
        setError("");
      } catch {
        if (!alive) return;
        setError("Koneksi gagal saat memeriksa profil dan peran akun. Akses dibatasi sampai pemeriksaan berhasil.");
        setProfile({ display_name: session.user.email ?? "Pengurus", role: null, is_active: false, avatar_url: null });
      }
    };

    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void loadProfile();
    };
    void loadProfile();
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      alive = false;
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [session]);

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signInError) {
        setError("Email atau kata sandi tidak sesuai, atau akun belum diaktifkan.");
        return;
      }
      setPassword("");
      setNotice("Berhasil masuk. Memuat ruang kerja…");
    } catch {
      setError("Login gagal karena koneksi atau layanan autentikasi bermasalah. Silakan coba kembali.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    if (!supabase) return;
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) setError("Keluar belum berhasil. Silakan coba kembali.");
      else {
        setProfile(null);
        setNotice("Anda sudah keluar dengan aman.");
      }
    } catch {
      setError("Koneksi gagal saat keluar. Periksa jaringan lalu coba kembali.");
    }
  }

  if (!isSupabaseConfigured) {
    return (
      <main className="app-shell">
        <Brand />
        <section className="auth-card">
          <p className="eyebrow">PENYIAPAN KONEKSI</p>
          <h2>RUANG 23 hampir siap.</h2>
          <p className="muted">Aplikasi belum menerima alamat proyek dan publishable key Supabase. Atur variabel lingkungan untuk proyek RUANG 23 sebelum login diuji.</p>
          <div className="setup-list">
            <code>VITE_SUPABASE_URL</code>
            <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>
          </div>
          <p className="small-note">Jangan gunakan service-role key di frontend. Login publik/pendaftaran mandiri tidak disediakan.</p>
        </section>
        <Footer />
      </main>
    );
  }

  if (loading) {
    return <main className="app-shell"><Brand /><section className="auth-card"><p className="muted">Memeriksa sesi pengurus…</p></section></main>;
  }

  if (!session) {
    return (
      <main className="app-shell">
        <Brand />
        <section className="auth-card">
          <p className="eyebrow">AREA PENGURUS</p>
          <h2>Selamat datang kembali.</h2>
          <p className="muted">Masuk menggunakan akun yang dibuat oleh Super Admin.</p>
          <form className="login-form" onSubmit={handleSignIn}>
            <label htmlFor="email">Email pengurus</label>
            <input id="email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@email.com" required />
            <label htmlFor="password">Kata sandi</label>
            <input id="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Masukkan kata sandi" required />
            <button type="submit" disabled={submitting}>{submitting ? "Memeriksa…" : "Masuk ke RUANG 23"}</button>
          </form>
          {error && <p className="alert error" role="alert">{error}</p>}
          {notice && <p className="alert success" role="status">{notice}</p>}
          <p className="small-note">Tidak ada pendaftaran mandiri. Hubungi Super Admin jika belum memiliki akun.</p>
        </section>
        <Footer />
      </main>
    );
  }

  if (activeModule === "Keluarga" || activeModule === "Iuran" || activeModule === "Pembayaran" || activeModule === "Buku Kas" || activeModule === "Laporan" || activeModule === "Arsip" || activeModule === "Undangan" || activeModule === "Pengaturan Tampilan" || activeModule === "Pengaturan" || activeModule === "Lainnya") {
    if (!profile) return <main className="app-shell"><Brand /><section className="auth-card"><p className="muted">Memeriksa hak akses pengurus…</p></section></main>;
    if (!profile.is_active || !profile.role) return <main className="app-shell"><Brand /><section className="auth-card"><p className="eyebrow">AKSES DIBATASI</p><h2>{profile.is_active ? "Peran akun belum tersedia." : "Akun belum aktif."}</h2><p className="muted">Akun ini belum memiliki hak akses aktif ke modul RUANG 23. Hubungi Super Admin.</p><button className="signout-button" type="button" onClick={handleSignOut}>Keluar</button></section></main>;
    return <main className="app-shell app-shell-with-mobile-nav">
      <AppHeader onSignOut={handleSignOut} onNotifications={() => setNotice("Notifikasi sedang disiapkan.")} />
      {activeModule === "Keluarga" ? <KeluargaPage userId={session.user.id} role={profile.role} onBack={() => setActiveModule("Beranda")} onSignOut={handleSignOut} /> : activeModule === "Iuran" ? <IuranPage userId={session.user.id} role={profile.role} onBack={() => setActiveModule("Beranda")} onSignOut={handleSignOut} /> : activeModule === "Pembayaran" ? <PembayaranPage userId={session.user.id} role={profile.role} onBack={() => setActiveModule("Beranda")} onSignOut={handleSignOut} /> : activeModule === "Buku Kas" ? <BukuKasPage userId={session.user.id} role={profile.role} onBack={() => setActiveModule("Beranda")} onSignOut={handleSignOut} /> : activeModule === "Laporan" ? <LaporanPage userId={session.user.id} role={profile.role} onBack={() => setActiveModule("Beranda")} onSignOut={handleSignOut} /> : activeModule === "Arsip" ? <ArsipPage userId={session.user.id} role={profile.role} onBack={() => setActiveModule("Beranda")} onSignOut={handleSignOut} /> : activeModule === "Undangan" ? <UndanganPage userId={session.user.id} role={profile.role} onBack={() => setActiveModule("Beranda")} onSignOut={handleSignOut} /> : activeModule === "Pengaturan" ? <PengaturanPage role={profile.role} userId={session.user.id} onBack={() => setActiveModule("Beranda")} onSignOut={handleSignOut} onOpenAppearance={() => setActiveModule("Pengaturan Tampilan")} /> : activeModule === "Pengaturan Tampilan" ? <PengaturanTampilanPage userId={session.user.id} onBack={() => setActiveModule("Pengaturan")} onSignOut={handleSignOut} /> : <MoreMenu onOpenModule={setActiveModule} />}
      <MobileBottomNav activeModule={activeModule} onNavigate={setActiveModule} />
    </main>;
  }

  if (!profile) return <main className="app-shell"><Brand /><section className="auth-card"><p className="muted">Memeriksa hak akses pengurus…</p></section></main>;
  if (!profile.is_active || !profile.role) return <main className="app-shell"><Brand /><section className="auth-card"><p className="eyebrow">AKSES DIBATASI</p><h2>{profile.is_active ? "Peran akun belum tersedia." : "Akun belum aktif."}</h2><p className="muted">Akun ini belum memiliki hak akses aktif ke modul RUANG 23. Hubungi Super Admin.</p><button className="signout-button" type="button" onClick={handleSignOut}>Keluar</button></section></main>;

  return <div className="app-with-mobile-nav">
    <AppHeader onSignOut={handleSignOut} onNotifications={() => setNotice("Notifikasi sedang disiapkan.")} />
    <DashboardPage displayName={profile.display_name ?? session.user.email ?? "Pengurus"} avatarUrl={profile.avatar_url} role={profile.role} userId={session.user.id} notice={notice} onSignOut={handleSignOut} onOpenModule={(module) => {
      if (["Keluarga", "Iuran", "Pembayaran", "Buku Kas", "Laporan", "Arsip", "Undangan", "Pengaturan", "Pengaturan Tampilan", "Lainnya"].includes(module)) setActiveModule(module);
      else setNotice(`${module} sedang disiapkan dan belum dibuka.`);
    }} />
    <MobileBottomNav activeModule={activeModule} onNavigate={setActiveModule} />
  </div>;
}

function Brand() {
  return (
    <header className="brand">
      <div className="brand-mark">23</div>
      <div><p className="eyebrow">RT 02 · RW 03</p><h1>RUANG 23</h1><p className="subtitle">Administrasi &amp; Keuangan RT</p></div>
    </header>
  );
}

function Footer() {
  return <footer>RUANG 23 · Kelurahan Pabuaran · Cibinong · Bogor</footer>;
}


const mobileNavItems = [
  { id: "Beranda", label: "Beranda", icon: "home" },
  { id: "Keluarga", label: "Keluarga", icon: "users" },
  { id: "Iuran", label: "Iuran", icon: "receipt" },
  { id: "Pembayaran", label: "Bayar", icon: "wallet" },
  { id: "Lainnya", label: "Lainnya", icon: "layers" },
] as const;

function MobileBottomNav({ activeModule, onNavigate }: { activeModule: string; onNavigate: (module: string) => void }) {
  const active = activeModule === "Buku Kas" || activeModule === "Laporan" || activeModule === "Arsip" || activeModule === "Undangan" || activeModule === "Pengaturan" || activeModule === "Pengaturan Tampilan" ? "Lainnya" : activeModule;
  return <nav className="mobile-bottom-nav" aria-label="Navigasi utama">
    {mobileNavItems.map((item) => <button key={item.id} type="button" className={active === item.id ? "mobile-nav-item active" : "mobile-nav-item"} aria-current={active === item.id ? "page" : undefined} onClick={() => onNavigate(item.id)}>
      <NavIcon name={item.icon} active={active === item.id} />
      <span>{item.label}</span>
    </button>)}
  </nav>;
}

function NavIcon({ name, active }: { name: string; active: boolean }) {
  const common = { width: 25, height: 25, viewBox: "0 0 24 24", "aria-hidden": true as const };
  if (active) {
    if (name === "home") return <svg {...common} viewBox="0 0 24 24" fill="currentColor"><path d="M2.8 10.2 11.1 3.4a1.4 1.4 0 0 1 1.8 0l8.3 6.8a1.3 1.3 0 0 1-.8 2.3H19v7a1.5 1.5 0 0 1-1.5 1.5h-3.8v-6h-3.4v6H6.5A1.5 1.5 0 0 1 5 19.5v-7h-1a1.3 1.3 0 0 1-1.2-2.3Z"/></svg>;
    if (name === "users") return <svg {...common} viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="7" r="4"/><path d="M2.5 20v-1.3A5.7 5.7 0 0 1 8.2 13h1.6a5.7 5.7 0 0 1 5.7 5.7V20H2.5Z"/><path d="M16 3.5a3.8 3.8 0 0 1 0 7.2 5.8 5.8 0 0 1 5.5 5.8V20h-3v-1.3a8.6 8.6 0 0 0-3.2-6.7 5.8 5.8 0 0 0 .7-8.5Z"/></svg>;
    if (name === "receipt") return <svg {...common} viewBox="0 0 24 24" fill="currentColor"><path d="M5 2.5h12.2L21 6.3v15.2l-3-1.7-3 1.7-3-1.7-3 1.7-4-1.7V4a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="M8 8.5h8M8 12.5h8M8 16.5h5" fill="none" stroke="#1e40af" strokeWidth="1.7" strokeLinecap="round"/></svg>;
    if (name === "wallet") return <svg {...common} viewBox="0 0 24 24" fill="currentColor"><path d="M5 4h15a1.5 1.5 0 0 1 1.5 1.5V19a1.5 1.5 0 0 1-1.5 1.5H5A3.5 3.5 0 0 1 1.5 17V7.5A3.5 3.5 0 0 1 5 4Z"/><path d="M2.5 8h17v3.5h-5a2.5 2.5 0 0 0 0 5h5" fill="none" stroke="#1e40af" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/><circle cx="15.5" cy="14" r="1" fill="#1e40af"/></svg>;
    return <svg {...common} viewBox="0 0 24 24" fill="currentColor"><path d="m12 2.5 10 5.4-10 5.4L2 7.9l10-5.4Zm-8 9.2 8 4.3 8-4.3 2 1.1-10 5.4-10-5.4 2-1.1Zm0 5 8 4.3 8-4.3 2 1.1-10 5.4-10-5.4 2-1.1Z"/></svg>;
  }
  const outline = { ...common, fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "home") return <svg {...outline}><path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9"/><path d="M9 20v-6h6v6"/></svg>;
  if (name === "users") return <svg {...outline}><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>;
  if (name === "receipt") return <svg {...outline}><path d="M4 3h13l3 3v15l-3-1.5L14 21l-3-1.5L8 21l-4-1.5z"/><path d="M8 9h8M8 13h8M8 17h4"/></svg>;
  if (name === "wallet") return <svg {...outline}><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20v16H5a2 2 0 0 1-2-2V6.5A2.5 2.5 0 0 1 5.5 4"/><path d="M3 8h17v4h-5a2 2 0 0 0 0 4h5"/><path d="M15 14h.01"/></svg>;
  return <svg {...outline}><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></svg>;
}
function MoreMenu({ onOpenModule }: { onOpenModule: (module: string) => void }) {
  const items = [
    { title: "Buku Kas", description: "Catatan pemasukan dan pengeluaran" },
    { title: "Laporan", description: "Rekap dan ekspor laporan keuangan" },
    { title: "Arsip", description: "Dokumen penting RT" },
    { title: "Undangan", description: "Buat surat dan undangan" },
    { title: "Pengaturan", description: "Pengguna, identitas, dan tampilan" },
  ];
  return <section className="more-menu-page">
    <p className="eyebrow">MENU LAINNYA</p>
    <h2>Fitur RUANG 23</h2>
    <p className="muted">Pilih modul yang ingin dibuka.</p>
    <div className="more-menu-list">{items.map((item) => <button type="button" key={item.title} onClick={() => onOpenModule(item.title)}>
      <span><strong>{item.title}</strong><small>{item.description}</small></span><b aria-hidden="true">›</b>
    </button>)}</div>
  </section>;
}
