import SessionGate from './components/SessionGate'
import { supabase } from './lib/supabase'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  CircleHelp,
  FileText,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  Plus,
  Search,
  Settings2,
  Users,
  Wallet,
} from 'lucide-react'

const currentDate = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date())

const navigation = [
  { label: 'Beranda', icon: LayoutDashboard, active: true },
  { label: 'Keluarga', icon: Users },
  { label: 'Iuran', icon: CalendarDays },
  { label: 'Buku Kas', icon: Wallet },
  { label: 'Lainnya', icon: MoreHorizontal },
]

const funds = [
  { name: 'Dana Iuran Warga', amount: '—', tone: 'blue', mark: 'IW' },
  { name: 'Dana Iuran Warung', amount: '—', tone: 'violet', mark: 'IW' },
  { name: 'Dana Operasional', amount: '—', tone: 'amber', mark: 'OP' },
  { name: 'Dana Sosial', amount: '—', tone: 'green', mark: 'SO' },
]

function Dashboard() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="RUANG 23 Beranda">
          <span className="brand-mark">23</span>
          <span className="brand-copy">
            <strong>RUANG 23</strong>
            <small>Administrasi & Keuangan RT</small>
          </span>
        </a>

        <div className="side-section-label">MENU UTAMA</div>
        <nav className="side-nav" aria-label="Navigasi utama">
          {navigation.map(({ label, icon: Icon, active }) => (
            <a className={active ? 'side-link active' : 'side-link'} href="#" key={label}>
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {active && <span className="active-dot" />}
            </a>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <a className="side-link" href="#"><Settings2 size={18} />Pengaturan</a>
          <a className="side-link" href="#"><CircleHelp size={18} />Bantuan</a>
          <div className="profile-mini">
            <div className="avatar">A</div>
            <div><strong>Administrator</strong><small>Pengurus RT</small></div>
            <LogOut size={16} className="muted-icon" />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">RUANG 23 <span>/</span> Beranda</div>
          <div className="top-actions">
            <span className="date-label">{currentDate}</span>
            <button className="icon-button" aria-label="Cari"><Search size={18} /></button>
            <button className="icon-button notification-button" aria-label="Notifikasi"><Bell size={18} /><i /></button>
            <button className="avatar top-avatar account-button" title="Keluar dari portal" aria-label="Keluar dari portal" onClick={() => void supabase?.auth.signOut()}>A</button>
          </div>
        </header>

        <div className="page-wrap">
          <section className="welcome-row">
            <div>
              <p className="eyebrow">RT 02 · RW 03</p>
              <h1>Selamat datang di RUANG 23</h1>
              <p className="subheading">Ringkasan administrasi dan keuangan lingkungan.</p>
              <span className="preview-pill">Pratinjau awal · data belum terhubung</span>
            </div>
            <button className="primary-button"><Plus size={17} /> Catat Transaksi</button>
          </section>

          <section className="balance-card">
            <div className="balance-top">
              <div>
                <span className="balance-label">TOTAL SALDO KAS</span>
                <div className="balance-value">Belum tersedia</div>
                <div className="balance-note"><span className="status-dot" /> Saldo gabungan seluruh kantong dana</div>
              </div>
              <div className="balance-icon"><Wallet size={22} /></div>
            </div>
            <div className="balance-divider" />
            <div className="balance-stats">
              <div className="balance-stat income">
                <ArrowDownLeft size={16} />
                <div><small>Total Pemasukan</small><strong>—</strong></div>
              </div>
              <div className="balance-stat expense">
                <ArrowUpRight size={16} />
                <div><small>Total Pengeluaran</small><strong>—</strong></div>
              </div>
            </div>
          </section>

          <section className="section-block">
            <div className="section-heading">
              <div><h2>Kantong Dana</h2><p>Saldo terpisah untuk setiap peruntukan.</p></div>
              <a href="#">Lihat buku kas <ChevronRight size={15} /></a>
            </div>
            <div className="fund-grid">
              {funds.map((fund) => (
                <article className="fund-card" key={fund.name}>
                  <div className={`fund-mark ${fund.tone}`}>{fund.mark}</div>
                  <span className="fund-name">{fund.name}</span>
                  <strong>{fund.amount}</strong>
                  <span className="fund-detail">Tunai & Bank</span>
                </article>
              ))}
            </div>
          </section>

          <section className="summary-grid">
            <article className="summary-card">
              <div className="summary-icon blue"><Users size={18} /></div>
              <span>Data Keluarga</span><strong>—</strong><small>Jumlah KK terdaftar</small>
            </article>
            <article className="summary-card">
              <div className="summary-icon green"><CalendarDays size={18} /></div>
              <span>Iuran Berjalan</span><strong>—</strong><small>Periode aktif</small>
            </article>
            <article className="summary-card">
              <div className="summary-icon violet"><BookOpen size={18} /></div>
              <span>Tagihan Belum Lunas</span><strong>—</strong><small>Menunggu data database</small>
            </article>
            <article className="summary-card">
              <div className="summary-icon amber"><FileText size={18} /></div>
              <span>Arsip Dokumen</span><strong>—</strong><small>Dokumen tersimpan</small>
            </article>
          </section>

          <section className="activity-card">
            <div className="section-heading">
              <div><h2>Aktivitas Terbaru</h2><p>Transaksi dan perubahan data terakhir.</p></div>
              <a href="#">Lihat semua <ChevronRight size={15} /></a>
            </div>
            <div className="empty-state">
              <div className="empty-icon"><FileText size={21} /></div>
              <strong>Belum ada aktivitas</strong>
              <span>Aktivitas akan tampil di sini setelah data mulai dicatat.</span>
            </div>
          </section>

          <footer className="page-footer">RUANG 23 <span>·</span> Administrasi & Keuangan RT 02 RW 03</footer>
        </div>
      </main>

      <nav className="mobile-nav" aria-label="Navigasi bawah">
        {navigation.map(({ label, icon: Icon, active }) => (
          <a className={active ? 'mobile-link active' : 'mobile-link'} href="#" key={label}>
            <Icon size={19} strokeWidth={1.8} /><span>{label}</span>
          </a>
        ))}
      </nav>
    </div>
  )
}


export default function App() {
  return <SessionGate><Dashboard /></SessionGate>
}
