import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import KeluargaPage from "./pages/KeluargaPage";
import IuranPage from "./pages/IuranPage";
import PembayaranPage from "./pages/PembayaranPage";
import BukuKasPage from "./pages/BukuKasPage";

const modules = [
  { title: "Keluarga", description: "Data kepala keluarga, blok, nomor rumah, dan status hunian" },
  { title: "Iuran", description: "Jenis iuran, periode, penerima, tagihan, dan tunggakan" },
  { title: "Pembayaran", description: "Pencatatan pembayaran dan riwayat kuitansi" },
  { title: "Buku Kas", description: "Pemasukan, pengeluaran, dan kategori kas" },
  { title: "Laporan", description: "Ringkasan dan ekspor laporan keuangan" },
  { title: "Arsip", description: "Dokumen RT dan undangan kegiatan" },
];

type ProfileSummary = { display_name: string | null; role: string | null; is_active: boolean };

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
      if (sessionError) setError("Sesi tidak dapat diperiksa. Silakan muat ulang halaman.");
      setSession(data.session);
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
    if (!supabase || !session?.user.id) {
      setProfile(null);
      return;
    }
    const client = supabase;

    let alive = true;
    const loadProfile = async () => {
      const [profileResult, roleResult] = await Promise.all([
        client.from("profiles").select("display_name,is_active").eq("id", session.user.id).maybeSingle(),
        client.from("user_roles").select("role").eq("user_id", session.user.id).maybeSingle(),
      ]);

      if (!alive) return;
      if (profileResult.error || roleResult.error || !profileResult.data) {
        setError("Profil atau peran akun belum dapat dibaca. Hubungi Super Admin untuk pemeriksaan akses.");
        setProfile({ display_name: session.user.email ?? "Pengurus", role: null, is_active: false });
        return;
      }
      setProfile({
        display_name: profileResult.data.display_name ?? session.user.email ?? "Pengurus",
        role: roleResult.data?.role ?? null,
        is_active: profileResult.data.is_active,
      });
    };

    void loadProfile();
    return () => { alive = false; };
  }, [session]);

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setSubmitting(true);
    setError("");
    setNotice("");
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setSubmitting(false);
    if (signInError) {
      setError("Email atau kata sandi tidak sesuai, atau akun belum diaktifkan.");
      return;
    }
    setPassword("");
    setNotice("Berhasil masuk. Memuat ruang kerja…");
  }

  async function handleSignOut() {
    if (!supabase) return;
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError("Keluar belum berhasil. Silakan coba kembali.");
    else {
      setProfile(null);
      setNotice("Anda sudah keluar dengan aman.");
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

  if (activeModule === "Keluarga" || activeModule === "Iuran" || activeModule === "Pembayaran" || activeModule === "Buku Kas") {
    if (!profile) return <main className="app-shell"><Brand /><section className="auth-card"><p className="muted">Memeriksa hak akses pengurus…</p></section></main>;
    if (!profile.is_active || !profile.role) return <main className="app-shell"><Brand /><section className="auth-card"><p className="eyebrow">AKSES DIBATASI</p><h2>{profile.is_active ? "Peran akun belum tersedia." : "Akun belum aktif."}</h2><p className="muted">Akun ini belum memiliki hak akses aktif ke modul RUANG 23. Hubungi Super Admin.</p><button className="signout-button" type="button" onClick={handleSignOut}>Keluar</button></section></main>;
    return <main className="app-shell">{activeModule === "Keluarga" ? <KeluargaPage role={profile.role} onBack={() => setActiveModule("Beranda")} onSignOut={handleSignOut} /> : activeModule === "Iuran" ? <IuranPage role={profile.role} onBack={() => setActiveModule("Beranda")} onSignOut={handleSignOut} /> : activeModule === "Pembayaran" ? <PembayaranPage role={profile.role} onBack={() => setActiveModule("Beranda")} onSignOut={handleSignOut} /> : <BukuKasPage role={profile.role} onBack={() => setActiveModule("Beranda")} onSignOut={handleSignOut} />}</main>;
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <Brand />
        <button className="signout-button" type="button" onClick={handleSignOut}>Keluar</button>
      </header>
      <section className="welcome">
        <p className="eyebrow">RUANG KERJA PENGURUS</p>
        <h2>Administrasi RT, lebih tertata.</h2>
        <p>Selamat datang, {profile?.display_name ?? session.user.email ?? "Pengurus"}.</p>
        <span className="role-chip">{profile?.role ? roleLabel(profile.role) : "Peran belum ditetapkan"}</span>
      </section>
      {error && <p className="alert error" role="alert">{error}</p>}
      {notice && <p className="alert success" role="status">{notice}</p>}
      <section className="module-section" aria-labelledby="module-heading">
        <div className="section-heading">
          <div><p className="eyebrow">RUANG KERJA</p><h2 id="module-heading">Modul aplikasi</h2></div>
          <span className="module-count">6 modul direncanakan</span>
        </div>
        <div className="module-grid">
          {modules.map((module, index) => (
            <button className="module-card module-action" type="button" key={module.title} onClick={() => module.title === "Keluarga" || module.title === "Iuran" || module.title === "Pembayaran" || module.title === "Buku Kas" ? setActiveModule(module.title) : setNotice(`${module.title} sedang disiapkan dan belum dibuka.`)}>
              <span className="module-index">{String(index + 1).padStart(2, "0")}</span>
              <h3>{module.title}</h3>
              <p>{module.description}</p>
              <span className="module-status">{module.title === "Keluarga" || module.title === "Iuran" || module.title === "Pembayaran" || module.title === "Buku Kas" ? "Buka modul" : "Tahap pembangunan"}</span>
            </button>
          ))}
        </div>
      </section>
      <Footer />
    </main>
  );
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

function roleLabel(role: string) {
  const labels: Record<string, string> = {
    super_admin: "Super Admin",
    ketua_rt: "Ketua RT",
    bendahara: "Bendahara",
    sekretaris: "Sekretaris",
    admin_petugas: "Admin / Petugas",
  };
  return labels[role] ?? role;
}
