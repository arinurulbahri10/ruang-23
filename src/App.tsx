import { useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'
import SessionGate from './components/SessionGate'
import HouseholdsPage from './pages/HouseholdsPage'
import DuesPage from './pages/DuesPage'
import PaymentsPage from './pages/PaymentsPage'
import CashBookPage from './pages/CashBookPage'
import ReportsPage from './pages/ReportsPage'
import ArchivePage from './pages/ArchivePage'
import SettingsPage from './pages/SettingsPage'
import OfficersPage from './pages/OfficersPage'
import AnnouncementsPage from './pages/AnnouncementsPage'
import {
  ArrowDownLeft, ArrowUpRight, Bell, BookOpen, CalendarDays, ChevronRight,
  CircleHelp, Eye, EyeOff, FileText, LayoutDashboard, LogOut, MoreHorizontal, Plus,
  Search, Settings2, Users, Wallet,
} from 'lucide-react'

const currentDate = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta',
}).format(new Date())

const navigation = [
  { label: 'Beranda', icon: LayoutDashboard, active: true },
  { label: 'Keluarga', icon: Users },
  { label: 'Iuran', icon: CalendarDays },
  { label: 'Bayar', icon: Wallet },
  { label: 'Lainnya', icon: MoreHorizontal },
]

const fundStyles: Record<string, { tone: string; mark: string }> = {
  'DANA-IURAN-WARGA': { tone: 'blue', mark: 'IW' },
  'DANA-IURAN-WARUNG': { tone: 'violet', mark: 'WR' },
  'DANA-OPERASIONAL': { tone: 'amber', mark: 'OP' },
  'DANA-SOSIAL': { tone: 'green', mark: 'SO' },
}

type DashboardData = {
  displayName: string
  funds: Array<{
    id: string; kode: string; nama: string; saldo: number; initialized: boolean
    tunai: number; bank: number; tunaiInitialized: boolean; bankInitialized: boolean
  }>
  income: number
  expense: number
  familyCount: number
  activePeriodCount: number
  unpaidCount: number
  archiveCount: number
  activities: Array<{
    id: string; tanggal_transaksi: string; arah: 'income' | 'expense'; nominal: number
    deskripsi: string; kategori: string | null; kantong_dana: string; nama_pencatat: string | null
  }>
}

const rupiah = (value: number) => new Intl.NumberFormat('id-ID', {
  style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
}).format(value)

const dateLabel = (value: string) => new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta',
}).format(new Date(value + 'T00:00:00+07:00'))

function Dashboard() {
  const [currentPage, setCurrentPage] = useState('Beranda')
  const [showBalance, setShowBalance] = useState(false)
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function loadDashboard() {
      if (!supabase) return
      setLoading(true)
      setError('')
      const [
        profileResult, pocketResult, accountResult, ledgerResult, summaryResult,
        familyResult, periodResult, billResult, archiveResult,
      ] = await Promise.all([
        supabase.from('profiles').select('display_name').eq('id', (await supabase.auth.getUser()).data.user?.id ?? '').maybeSingle(),
        supabase.from('v_ringkasan_kantong_dana').select('kantong_dana_id,kode,nama,saldo_akhir,is_initialized').order('kode'),
        supabase.from('v_saldo_akun_kas').select('akun_kas_id,kantong_dana_id,kanal,saldo_akhir,is_initialized'),
        supabase.from('v_buku_kas').select('id,tanggal_transaksi,arah,nominal,deskripsi,kategori,kantong_dana,nama_pencatat,created_at').order('tanggal_transaksi', { ascending: false }).order('created_at', { ascending: false }).limit(6),
        supabase.from('v_ringkasan_mutasi_kas').select('total_pemasukan,total_pengeluaran').maybeSingle(),
        supabase.from('keluarga').select('id', { count: 'exact', head: true }).eq('status', 'active'),
        supabase.from('periode_iuran').select('id', { count: 'exact', head: true }).eq('status', 'published'),
        supabase.from('v_ringkasan_tagihan').select('status_tagihan'),
        supabase.from('arsip_dokumen').select('id', { count: 'exact', head: true }),
      ])
      if (!active) return
      const results = [profileResult, pocketResult, accountResult, ledgerResult, summaryResult, familyResult, periodResult, billResult, archiveResult]
      const failed = results.find(result => result.error)
      if (failed?.error) {
        setError('Sebagian ringkasan belum dapat dimuat. Periksa koneksi dan hak akses database.')
      }
      const pockets = pocketResult.data ?? []
      const accounts = accountResult.data ?? []
      const funds = pockets.map(pocket => {
        const cash = accounts.find(account => account.kantong_dana_id === pocket.kantong_dana_id && account.kanal === 'tunai')
        const bank = accounts.find(account => account.kantong_dana_id === pocket.kantong_dana_id && account.kanal === 'bank')
        return {
          id: pocket.kantong_dana_id, kode: pocket.kode, nama: pocket.nama,
          saldo: Number(pocket.saldo_akhir ?? 0), initialized: Boolean(pocket.is_initialized),
          tunai: Number(cash?.saldo_akhir ?? 0), bank: Number(bank?.saldo_akhir ?? 0),
          tunaiInitialized: Boolean(cash?.is_initialized), bankInitialized: Boolean(bank?.is_initialized),
        }
      })
      const allMovements = ledgerResult.data ?? []
      const totalIncome = Number(summaryResult.data?.total_pemasukan ?? 0)
      const totalExpense = Number(summaryResult.data?.total_pengeluaran ?? 0)
      setData({
        displayName: profileResult.data?.display_name ?? 'Pengurus',
        funds, income: totalIncome, expense: totalExpense,
        familyCount: familyResult.count ?? 0, activePeriodCount: periodResult.count ?? 0,
        unpaidCount: (billResult.data ?? []).filter(row => row.status_tagihan !== 'Lunas' && row.status_tagihan !== 'Dibatalkan' && row.status_tagihan !== 'Tidak Berlaku').length,
        archiveCount: archiveResult.count ?? 0,
        activities: allMovements,
      })
      setLoading(false)
    }
    void loadDashboard()
    return () => { active = false }
  }, [])

  const totalBalance = useMemo(() => data?.funds.reduce((sum, fund) => sum + fund.saldo, 0) ?? 0, [data])
  const allInitialized = Boolean(data?.funds.length && data.funds.every(fund => fund.initialized))
  const firstName = data?.displayName.split(' ')[0] ?? 'Pengurus'

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="RUANG 23 Beranda">
          <span className="brand-mark">23</span>
          <span className="brand-copy"><strong>RUANG 23</strong><small>Administrasi & Keuangan RT</small></span>
        </a>
        <div className="side-section-label">MENU UTAMA</div>
        <nav className="side-nav" aria-label="Navigasi utama">
          {navigation.map(({ label, icon: Icon }) => {
            const selected = label === currentPage || (label === 'Lainnya' && ['Buku Kas','Laporan','Arsip Dokumen','Pengurus','Pengaturan','Pengumuman'].includes(currentPage))
            return <a className={selected ? 'side-link active' : 'side-link'} href="#" key={label} onClick={event => { event.preventDefault(); setCurrentPage(label) }}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>{selected && <span className="active-dot" />}
            </a>
          })}
        </nav>
        <div className="sidebar-bottom">
          <a className={currentPage === 'Pengaturan' ? 'side-link active' : 'side-link'} href="#" onClick={event => { event.preventDefault(); setCurrentPage('Pengaturan') }}><Settings2 size={18} />Pengaturan</a>
          <a className="side-link" href="#"><CircleHelp size={18} />Bantuan</a>
          <div className="profile-mini">
            <div className="avatar">{firstName.slice(0, 1).toUpperCase()}</div>
            <div><strong>{data?.displayName ?? 'Pengurus'}</strong><small>Pengurus RT</small></div>
            <button className="plain-icon" title="Keluar" aria-label="Keluar" onClick={() => void supabase?.auth.signOut()}><LogOut size={16} /></button>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">RUANG 23 <span>/</span> {currentPage}</div>
          <div className="top-actions">
            <span className="date-label">{currentDate}</span>
            <button className="icon-button" aria-label="Cari"><Search size={18} /></button>
            <button className="icon-button notification-button" aria-label="Notifikasi"><Bell size={18} /><i /></button>
            <button className="avatar top-avatar account-button" title="Keluar dari portal" aria-label="Keluar dari portal" onClick={() => void supabase?.auth.signOut()}>{firstName.slice(0, 1).toUpperCase()}</button>
          </div>
        </header>

        <div className="page-wrap">
          {currentPage === 'Keluarga' ? <HouseholdsPage /> : currentPage === 'Iuran' ? <DuesPage /> : currentPage === 'Bayar' ? <PaymentsPage /> : currentPage === 'Buku Kas' ? <CashBookPage /> : currentPage === 'Laporan' ? <ReportsPage /> : currentPage === 'Arsip Dokumen' ? <ArchivePage /> : currentPage === 'Pengaturan' ? <SettingsPage /> : currentPage === 'Pengurus' ? <OfficersPage /> : currentPage === 'Pengumuman' ? <AnnouncementsPage /> : currentPage === 'Beranda' ? <>
          <section className="welcome-row">
            <div>
              <p className="eyebrow">RT 02 · RW 03</p>
              <h1>Selamat datang, {firstName}</h1>
              <p className="subheading">Ringkasan administrasi dan keuangan lingkungan.</p>
              <span className="preview-pill live-pill">{loading ? 'Memuat data Supabase…' : error ? 'Sebagian data perlu diperiksa' : 'Terhubung ke database RUANG 23'}</span>
            </div>
            <button className="primary-button" onClick={() => window.location.hash = '#catat-transaksi'}><Plus size={17} /> Catat Transaksi</button>
          </section>
          {error && <div className="dashboard-alert" role="status">{error}</div>}

          <section className="balance-card">
            <div className="balance-top">
              <div>
                <div className="balance-label-row"><span className="balance-label">TOTAL SALDO KAS</span><button className="balance-visibility" onClick={() => setShowBalance(value => !value)} aria-label={showBalance ? 'Sembunyikan saldo' : 'Tampilkan saldo'}>{showBalance ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div>
                <div className="balance-value">{loading ? 'Memuat…' : allInitialized ? (showBalance ? rupiah(totalBalance) : '••••••••') : 'Belum diinisialisasi'}</div>
                <div className="balance-note"><span className="status-dot" /> {allInitialized ? 'Saldo gabungan seluruh kantong dana' : 'Saldo awal belum disahkan untuk seluruh akun kas'}</div>
              </div>
              <div className="balance-icon"><Wallet size={22} /></div>
            </div>
            <div className="balance-divider" />
            <div className="balance-stats">
              <div className="balance-stat income"><ArrowDownLeft size={16} /><div><small>Total Pemasukan</small><strong>{loading ? '—' : showBalance ? rupiah(data?.income ?? 0) : '••••••'}</strong></div></div>
              <div className="balance-stat expense"><ArrowUpRight size={16} /><div><small>Total Pengeluaran</small><strong>{loading ? '—' : showBalance ? rupiah(data?.expense ?? 0) : '••••••'}</strong></div></div>
            </div>
          </section>

          <section className="section-block">
            <div className="section-heading"><div><h2>Kantong Dana</h2><p>Saldo terpisah untuk setiap peruntukan.</p></div><a href="#">Lihat buku kas <ChevronRight size={15} /></a></div>
            <div className="fund-grid">
              {(data?.funds ?? []).map(fund => {
                const style = fundStyles[fund.kode] ?? { tone: 'blue', mark: '23' }
                const initialized = fund.initialized
                return <article className="fund-card" key={fund.id}>
                  <div className={`fund-mark ${style.tone}`}>{style.mark}</div>
                  <span className="fund-name">{fund.nama}</span>
                  <strong>{loading ? '—' : initialized ? (showBalance ? rupiah(fund.saldo) : '••••••') : 'Belum diatur'}</strong>
                  <span className="fund-detail">{showBalance ? (fund.tunaiInitialized ? `Tunai ${rupiah(fund.tunai)}` : 'Tunai belum diatur') + ' · ' + (fund.bankInitialized ? `Bank ${rupiah(fund.bank)}` : 'Bank belum diatur') : 'Tunai ••• · Bank •••'}</span>
                </article>
              })}
            </div>
          </section>

          <section className="summary-grid">
            <article className="summary-card"><div className="summary-icon blue"><Users size={18} /></div><span>Data Keluarga</span><strong>{loading ? '—' : data?.familyCount ?? 0}</strong><small>Jumlah KK aktif</small></article>
            <article className="summary-card"><div className="summary-icon green"><CalendarDays size={18} /></div><span>Iuran Berjalan</span><strong>{loading ? '—' : data?.activePeriodCount ?? 0}</strong><small>Periode diterbitkan</small></article>
            <article className="summary-card"><div className="summary-icon violet"><BookOpen size={18} /></div><span>Tagihan Belum Lunas</span><strong>{loading ? '—' : data?.unpaidCount ?? 0}</strong><small>Termasuk pembayaran sebagian</small></article>
            <article className="summary-card"><div className="summary-icon amber"><FileText size={18} /></div><span>Arsip Dokumen</span><strong>{loading ? '—' : data?.archiveCount ?? 0}</strong><small>Dokumen tersimpan</small></article>
          </section>

          <section className="activity-card">
            <div className="section-heading"><div><h2>Aktivitas Terbaru</h2><p>Transaksi kas terakhir yang tercatat.</p></div><a href="#">Lihat semua <ChevronRight size={15} /></a></div>
            {loading ? <div className="empty-state"><strong>Memuat aktivitas…</strong></div> : data?.activities.length ? (
              <div className="activity-list">
                {data.activities.map(item => <div className="activity-row" key={item.id}>
                  <div className={item.arah === 'income' ? 'activity-symbol income-symbol' : 'activity-symbol expense-symbol'}>{item.arah === 'income' ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}</div>
                  <div className="activity-copy"><strong>{item.deskripsi}</strong><span>{item.kategori ?? 'Transfer internal'} · {item.kantong_dana} · {dateLabel(item.tanggal_transaksi)}</span></div>
                  <strong className={item.arah === 'income' ? 'activity-amount income-text' : 'activity-amount'}>{item.arah === 'income' ? '+' : '−'}{rupiah(Number(item.nominal))}</strong>
                </div>)}
              </div>
            ) : <div className="empty-state"><div className="empty-icon"><FileText size={21} /></div><strong>Belum ada aktivitas</strong><span>Aktivitas akan tampil di sini setelah transaksi dicatat.</span></div>}
          </section>
          <footer className="page-footer">RUANG 23 <span>·</span> Administrasi & Keuangan RT 02 RW 03</footer>
          </> : currentPage === 'Lainnya' ? <section className="more-menu"><p className="eyebrow">MENU TAMBAHAN</p><h2>Administrasi RUANG 23</h2><div className="more-menu-grid"><button onClick={() => setCurrentPage('Buku Kas')}><Wallet size={20}/><strong>Buku Kas</strong><small>Saldo dan transaksi</small></button><button onClick={() => setCurrentPage('Laporan')}><FileText size={20}/><strong>Laporan</strong><small>Rekap dan ekspor</small></button><button onClick={() => setCurrentPage('Arsip Dokumen')}><FileText size={20}/><strong>Arsip Dokumen</strong><small>Surat dan undangan</small></button><button onClick={() => setCurrentPage('Pengurus')}><Users size={20}/><strong>Pengurus</strong><small>Susunan pengurus RT</small></button><button onClick={() => setCurrentPage('Pengumuman')}><Bell size={20}/><strong>Pengumuman</strong><small>Informasi dan kegiatan RT</small></button><button onClick={() => setCurrentPage('Pengaturan')}><Settings2 size={20}/><strong>Pengaturan</strong><small>Identitas portal</small></button></div></section> : <section className="module-placeholder"><div className="empty-icon"><CalendarDays size={21} /></div><h2>Modul {currentPage}</h2><p>Modul ini sedang disiapkan mengikuti blueprint RUANG 23.</p><button className="secondary-button" onClick={() => setCurrentPage('Beranda')}>Kembali ke Beranda</button></section>}
        </div>
      </main>

      <nav className="mobile-nav" aria-label="Navigasi bawah">
        {navigation.map(({ label, icon: Icon }) => { const selected = label === currentPage || (label === 'Lainnya' && ['Buku Kas','Laporan','Arsip Dokumen','Pengurus','Pengaturan'].includes(currentPage)); return <a className={selected ? 'mobile-link active' : 'mobile-link'} href="#" key={label} onClick={event => { event.preventDefault(); setCurrentPage(label) }}><Icon size={19} strokeWidth={1.8} /><span>{label}</span></a> })}
      </nav>
    </div>
  )
}

export default function App() {
  return <SessionGate><Dashboard /></SessionGate>
}
