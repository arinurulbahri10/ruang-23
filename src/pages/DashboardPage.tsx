import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";

type Props = { displayName: string; avatarUrl?: string | null; role: string | null; userId: string; notice?: string; onOpenModule: (module: string) => void; onSignOut: () => void };
type ConnectionStatus = "checking" | "connected" | "disconnected";
type ChartTx = { id: string; tanggal_transaksi: string; arah: "income" | "expense"; nominal: number; deskripsi?: string; kategori?: string | null; created_at?: string };
type Summary = { families: number; activeFamilies: number; bills: number; outstanding: number; paid: number; income: number; expense: number; balance: number | null };
const empty: Summary = { families: 0, activeFamilies: 0, bills: 0, outstanding: 0, paid: 0, income: 0, expense: 0, balance: null };
const money = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
const monthStart = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; };
const todayISO = () => new Date().toISOString().slice(0, 10);
const currentMonth = () => todayISO().slice(0, 7);
const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const roleLabel = (role: string | null) => ({ super_admin: "Super Admin", ketua_rt: "Ketua RT", bendahara: "Bendahara", sekretaris: "Sekretaris", admin_petugas: "Admin / Petugas" } as Record<string, string>)[role ?? ""] ?? "Pengurus";

const cards = [
  { title: "Data Warga", module: "Keluarga", icon: "users" as const },
  { title: "Iuran", module: "Iuran", icon: "receipt" as const },
  { title: "Bayar", module: "Pembayaran", icon: "credit-card" as const },
  { title: "Buku Kas", module: "Buku Kas", icon: "wallet" as const },
];

export default function DashboardPage({ displayName, avatarUrl, role, userId, notice, onOpenModule, onSignOut }: Props) {
  const superAdmin = role === "super_admin";
  const keluargaPermission = useModulePermission("keluarga", userId, superAdmin);
  const iuranPermission = useModulePermission("iuran", userId, superAdmin);
  const pembayaranPermission = useModulePermission("pembayaran", userId, superAdmin);
  const kasPermission = useModulePermission("buku_kas", userId, superAdmin);
  const laporanPermission = useModulePermission("laporan", userId, superAdmin);
  const arsipPermission = useModulePermission("arsip", userId, superAdmin);
  const undanganPermission = useModulePermission("undangan", userId, superAdmin);
  const pengaturanPermission = useModulePermission("pengaturan", userId, superAdmin);
  const permissionLoading = [keluargaPermission, iuranPermission, pembayaranPermission, kasPermission, laporanPermission, arsipPermission, undanganPermission, pengaturanPermission].some((p) => p.permissionLoading);
  const [summary, setSummary] = useState<Summary>(empty);
  const [chartRows, setChartRows] = useState<ChartTx[]>([]);
  const [chartPeriod, setChartPeriod] = useState<"month" | "year" | "range">("month");
  const [chartMonth, setChartMonth] = useState(currentMonth());
  const [chartYear, setChartYear] = useState(String(new Date().getFullYear()));
  const [chartFrom, setChartFrom] = useState(`${new Date().getFullYear()}-01-01`);
  const [chartTo, setChartTo] = useState(todayISO());
  const [loading, setLoading] = useState(true);
  const [showBalance, setShowBalance] = useState(false);
  const [error, setError] = useState("");
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("checking");

  useEffect(() => {
    let alive = true;
    const checkConnection = async () => {
      if (!navigator.onLine || !supabase) { if (alive) setConnectionStatus("disconnected"); return; }
      try { const { error: connectionError } = await supabase.auth.getUser(); if (alive) setConnectionStatus(connectionError ? "disconnected" : "connected"); }
      catch { if (alive) setConnectionStatus("disconnected"); }
    };
    const handleOnline = () => { setConnectionStatus("checking"); void checkConnection(); };
    const handleOffline = () => setConnectionStatus("disconnected");
    void checkConnection();
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => { alive = false; window.removeEventListener("online", handleOnline); window.removeEventListener("offline", handleOffline); };
  }, []);

  const load = useCallback(async () => {
    if (!supabase) {
      setSummary(empty);
      setError("Koneksi Supabase belum tersedia. Periksa konfigurasi aplikasi.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const client = supabase;
      if (!client) throw new Error("Koneksi Supabase belum tersedia.");
      const start = monthStart();
      // PostgREST may cap a response at 1,000 rows. Read each permitted dataset
      // in stable, bounded pages so dashboard totals do not silently truncate.
      const loadAll = async <T,>(buildQuery: () => any): Promise<T[]> => {
        const rows: T[] = [];
        const pageSize = 1000;
        for (let offset = 0; ; offset += pageSize) {
          const { data, error } = await buildQuery().range(offset, offset + pageSize - 1);
          if (error) throw error;
          const page = (data ?? []) as T[];
          rows.push(...page);
          if (page.length < pageSize) return rows;
        }
      };
      const [familyRows, billRows, paymentRows, txRows, accountRows] = await Promise.all([
        keluargaPermission.can_view
          ? loadAll<{ id: string; status_pendataan: string }>(() => client.from("keluarga").select("id,status_pendataan").order("id", { ascending: true }))
          : Promise.resolve([]),
        iuranPermission.can_view
          ? loadAll<{ tagihan_iuran_id: string; sisa_tagihan: number; total_dibayar: number }>(() => client.from("v_ringkasan_tagihan").select("tagihan_iuran_id,sisa_tagihan,total_dibayar").order("tagihan_iuran_id", { ascending: true }))
          : Promise.resolve([]),
        pembayaranPermission.can_view
          ? loadAll<{ id: string; nominal: number }>(() => client.from("pembayaran_iuran").select("id,nominal").eq("status", "posted").order("id", { ascending: true }))
          : Promise.resolve([]),
        kasPermission.can_view
          ? loadAll<ChartTx>(() => client.from("v_buku_kas").select("id,tanggal_transaksi,arah,nominal,deskripsi,kategori,created_at").order("tanggal_transaksi", { ascending: true }).order("id", { ascending: true }))
          : Promise.resolve([]),
        kasPermission.can_view
          ? loadAll<{ id: string }>(() => client.from("akun_kas").select("id").eq("is_active", true).order("id", { ascending: true }))
          : Promise.resolve([]),
      ]);
      setChartRows(txRows as ChartTx[]);
      const currentTxRows = txRows.filter((row) => row.tanggal_transaksi >= start);
      let balance: number | null = null;
      const accountIds = accountRows.map((a) => a.id);
      if (kasPermission.can_view && accountIds.length) {
        const balanceResult = await client.from("v_saldo_akun_kas").select("akun_kas_id,saldo_akhir").in("akun_kas_id", accountIds);
        if (balanceResult.error) throw balanceResult.error;
        balance = (balanceResult.data ?? []).reduce((sum, row) => sum + Number(row.saldo_akhir ?? 0), 0);
      }
      setSummary({
        families: familyRows.length,
        activeFamilies: familyRows.filter((row) => row.status_pendataan === "aktif").length,
        bills: billRows.length,
        outstanding: billRows.filter((row) => Number(row.sisa_tagihan ?? 0) > 0).length,
        paid: paymentRows.reduce((sum, row) => sum + Number(row.nominal ?? 0), 0),
        income: currentTxRows.filter((row) => row.arah === "income").reduce((sum, row) => sum + Number(row.nominal ?? 0), 0),
        expense: currentTxRows.filter((row) => row.arah === "expense").reduce((sum, row) => sum + Number(row.nominal ?? 0), 0),
        balance,
      });
    } catch {
      setSummary(empty);
      setChartRows([]);
      setError("Ringkasan belum dapat dimuat. Periksa koneksi dan hak akses, lalu coba perbarui.");
    } finally {
      setLoading(false);
    }
  }, [keluargaPermission.can_view, iuranPermission.can_view, pembayaranPermission.can_view, kasPermission.can_view]);

  useEffect(() => { if (!permissionLoading) void load(); }, [load, permissionLoading]);
  const availableYears = useMemo(() => {
    const years = Array.from(new Set(chartRows.map((row) => row.tanggal_transaksi.slice(0, 4)))).sort((a, b) => Number(b) - Number(a));
    const thisYear = String(new Date().getFullYear());
    return years.includes(thisYear) ? years : [thisYear, ...years];
  }, [chartRows]);

  const chartData = useMemo(() => {
    let from = chartFrom;
    let to = chartTo;
    let buckets: { key: string; label: string }[] = [];
    if (chartPeriod === "month") {
      const [year, month] = chartMonth.split("-").map(Number);
      const days = new Date(year, month, 0).getDate();
      from = `${chartMonth}-01`;
      to = `${chartMonth}-${String(days).padStart(2, "0")}`;
      buckets = Array.from({ length: days }, (_, i) => ({ key: `${chartMonth}-${String(i + 1).padStart(2, "0")}`, label: String(i + 1) }));
    } else if (chartPeriod === "year") {
      from = `${chartYear}-01-01`;
      to = `${chartYear}-12-31`;
      buckets = monthNames.map((label, i) => ({ key: `${chartYear}-${String(i + 1).padStart(2, "0")}`, label }));
    } else {
      const startDate = new Date(`${from}T00:00:00`);
      const endDate = new Date(`${to}T00:00:00`);
      const days = Math.max(1, Math.floor((endDate.getTime() - startDate.getTime()) / 86400000) + 1);
      if (days > 62) {
        const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
        const last = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
        while (cursor <= last) {
          const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
          buckets.push({ key, label: monthNames[cursor.getMonth()] });
          cursor.setMonth(cursor.getMonth() + 1);
        }
      } else {
        for (let i = 0; i < days; i++) {
          const cursor = new Date(startDate);
          cursor.setDate(cursor.getDate() + i);
          const key = cursor.toISOString().slice(0, 10);
          buckets.push({ key, label: String(cursor.getDate()) });
        }
      }
    }
    const scoped = chartRows.filter((row) => row.tanggal_transaksi >= from && row.tanggal_transaksi <= to);
    return buckets.map((bucket) => {
      const matches = scoped.filter((row) => chartPeriod === "year" || (chartPeriod === "range" && bucket.key.length === 7)
        ? row.tanggal_transaksi.startsWith(bucket.key)
        : row.tanggal_transaksi === bucket.key);
      return {
        label: bucket.label,
        income: matches.filter((row) => row.arah === "income").reduce((sum, row) => sum + Number(row.nominal || 0), 0),
        expense: matches.filter((row) => row.arah === "expense").reduce((sum, row) => sum + Number(row.nominal || 0), 0),
      };
    });
  }, [chartRows, chartPeriod, chartMonth, chartYear, chartFrom, chartTo]);

  const financeScope = useMemo(() => {
    let from = chartFrom;
    let to = chartTo;
    if (chartPeriod === "month") {
      const [year, month] = chartMonth.split("-").map(Number);
      from = `${chartMonth}-01`;
      to = `${chartMonth}-${String(new Date(year, month, 0).getDate()).padStart(2, "0")}`;
    } else if (chartPeriod === "year") {
      from = `${chartYear}-01-01`;
      to = `${chartYear}-12-31`;
    }
    return chartRows.filter((row) => row.tanggal_transaksi >= from && row.tanggal_transaksi <= to);
  }, [chartRows, chartPeriod, chartMonth, chartYear, chartFrom, chartTo]);
  const expenseBreakdown = useMemo(() => {
    const totals = new Map<string, number>();
    financeScope.filter((row) => row.arah === "expense").forEach((row) => {
      const category = row.kategori?.trim() || "Tanpa kategori";
      totals.set(category, (totals.get(category) ?? 0) + Number(row.nominal || 0));
    });
    return Array.from(totals, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [financeScope]);
  const totalExpenseScope = expenseBreakdown.reduce((sum, item) => sum + item.value, 0);
  const recentFinanceRows = useMemo(() => [...financeScope]
    .sort((a, b) => (b.tanggal_transaksi || "").localeCompare(a.tanggal_transaksi || "") || (b.created_at || "").localeCompare(a.created_at || ""))
    .slice(0, 8), [financeScope]);
  const donutColors = ["#2563EB", "#172554", "#64748B", "#94A3B8", "#CBD5E1", "#0EA5E9", "#475569", "#A5B4FC"];
  let donutOffset = 0;
  const donutSegments = expenseBreakdown.map((item, index) => {
    const fraction = totalExpenseScope > 0 ? item.value / totalExpenseScope : 0;
    const segment = { ...item, color: donutColors[index % donutColors.length], dash: fraction * 100, offset: donutOffset };
    donutOffset += fraction * 100;
    return segment;
  });

  const chartMax = Math.max(1, ...chartData.flatMap((point) => [point.income, point.expense]));
  const chartPoints = (key: "income" | "expense") => chartData.map((point, index) => {
    const x = chartData.length <= 1 ? 160 : 12 + (index / (chartData.length - 1)) * 296;
    const y = 132 - (point[key] / chartMax) * 112;
    return `${x},${y}`;
  }).join(" ");


  return (
    <main className="dashboard-page">
      <header className="dashboard-topbar">
        <div className="brand">
          <div className="brand-mark">23</div>
          <div className="brand-copy"><h1>RUANG 23</h1><p className="eyebrow">RT 02 · RW 03</p><p className="subtitle">Administrasi &amp; Keuangan RT</p></div>
        </div>
        <div className="dashboard-header-actions" aria-label="Aksi header">
          <span className={`connection-status-dot ${connectionStatus}`} role="status" aria-label={connectionStatus === "connected" ? "Terhubung ke server" : connectionStatus === "checking" ? "Memeriksa koneksi" : "Tidak terhubung ke server"} title={connectionStatus === "connected" ? "Terhubung" : connectionStatus === "checking" ? "Memeriksa koneksi" : "Tidak terhubung"} aria-hidden="false" />
          <button className="header-icon-button" type="button" onClick={() => onOpenModule("Notifikasi")} aria-label="Notifikasi" title="Notifikasi"><HeaderIcon name="bell" /></button>
          <button className="header-icon-button" type="button" onClick={onSignOut} aria-label="Keluar" title="Keluar"><HeaderIcon name="logout" /></button>
        </div>
      </header>

      <section className="dashboard-welcome" aria-label="Sapaan pengguna">
        <div className="dashboard-welcome-main">
          <div className="dashboard-avatar">{avatarUrl ? <img src={avatarUrl} alt="Foto profil" /> : displayName.trim()[0]?.toUpperCase() ?? "P"}</div>
          <div className="dashboard-welcome-copy">
            <div className="dashboard-welcome-heading">
              <h2>Hallo, {displayName}!</h2>
              <span className="role-chip"><HeaderIcon name="shield-check" />{roleLabel(role)}</span>
            </div>
            <p>Administrasi RT, lebih tertata.</p>
          </div>
        </div>
      </section>

      {error && <p className="alert error" role="alert">{error}</p>}{notice && <p className="alert success" role="status">{notice}</p>}

      {kasPermission.can_view && <section className="dashboard-finance" aria-label="Ringkasan keuangan">
        <div className="dashboard-balance">
          <div className="dashboard-balance-heading">
            <div className="dashboard-balance-title">
              <HeaderIcon name="wallet" />
              <div><h2>Total Saldo Kas</h2><span>Saldo kas saat ini</span></div>
            </div>
            <button type="button" className="balance-toggle" onClick={() => setShowBalance((v) => !v)} aria-label={showBalance ? "Sembunyikan saldo" : "Tampilkan saldo"}>
              <HeaderIcon name={showBalance ? "eye-off" : "eye"} />
              <span>{showBalance ? "Sembunyikan" : "Tampilkan"}</span>
            </button>
          </div>
          <strong>{loading ? "Memuat…" : summary.balance === null ? "Belum tersedia" : showBalance ? money(summary.balance) : "••••••••"}</strong>
          <small>Saldo keuangan RT saat ini</small>
          <div className="dashboard-balance-art" aria-hidden="true"><HeaderIcon name="wallet" /></div>
        </div>
        <div className="dashboard-month" aria-label="Ringkasan pemasukan dan pengeluaran">
          <div className="dashboard-month-card dashboard-income-card">
            <div className="dashboard-month-heading">
              <div className="dashboard-month-icon"><HeaderIcon name="arrow-up" /></div>
              <div className="dashboard-month-label"><strong>Pemasukan</strong><span>Total masuk</span></div>
            </div>
            <strong className="dashboard-month-amount">{loading ? "—" : money(summary.income)}</strong>
            <div className="dashboard-month-period"><HeaderIcon name="calendar" /><span>Bulan ini</span></div>
            <div className="dashboard-month-art" aria-hidden="true"><HeaderIcon name="arrow-up" /></div>
          </div>
          <div className="dashboard-month-card dashboard-expense-card">
            <div className="dashboard-month-heading">
              <div className="dashboard-month-icon"><HeaderIcon name="arrow-down" /></div>
              <div className="dashboard-month-label"><strong>Pengeluaran</strong><span>Total keluar</span></div>
            </div>
            <strong className="dashboard-month-amount">{loading ? "—" : money(summary.expense)}</strong>
            <div className="dashboard-month-period"><HeaderIcon name="calendar" /><span>Bulan ini</span></div>
            <div className="dashboard-month-art" aria-hidden="true"><HeaderIcon name="arrow-down" /></div>
          </div>
        </div>
      </section>}

      <section className="dashboard-modules" aria-label="Menu utama">
        <div className="dashboard-module-grid">
          {cards.filter((card) => card.module === "Keluarga" ? keluargaPermission.can_view : card.module === "Iuran" ? iuranPermission.can_view : card.module === "Pembayaran" ? pembayaranPermission.can_view : kasPermission.can_view).map((card) => <button type="button" className="dashboard-module-card" key={card.module} onClick={() => onOpenModule(card.module)} aria-label={card.title}><span className="dashboard-module-content"><span className="dashboard-module-icon"><ModuleIcon name={card.icon} /></span><span className="dashboard-module-label">{card.title}</span></span></button>)}
        </div>

      </section>
      {kasPermission.can_view && <section className="dashboard-trend-card" aria-label="Tren keuangan">
        <div className="dashboard-trend-heading"><div><h2>Tren Keuangan</h2><p>Pemasukan dan pengeluaran</p></div></div>
        <div className="dashboard-trend-filters">
          <div className="dashboard-trend-tabs" role="group" aria-label="Jenis periode">
            <button type="button" className={chartPeriod === "month" ? "active" : ""} aria-pressed={chartPeriod === "month"} onClick={() => setChartPeriod("month")}><TrendFilterIcon type="calendar" />Bulanan</button>
            <button type="button" className={chartPeriod === "year" ? "active" : ""} aria-pressed={chartPeriod === "year"} onClick={() => setChartPeriod("year")}><TrendFilterIcon type="calendar-days" />Tahunan</button>
            <button type="button" className={chartPeriod === "range" ? "active" : ""} aria-pressed={chartPeriod === "range"} onClick={() => setChartPeriod("range")}><TrendFilterIcon type="calendar-range" />Rentang</button>
          </div>
          {chartPeriod === "month" && <label className="dashboard-trend-control">Bulan<span className="dashboard-trend-date-field"><TrendFilterIcon type="calendar" /><input type="month" value={chartMonth} onChange={(e) => setChartMonth(e.target.value)} /></span></label>}
          {chartPeriod === "year" && <label className="dashboard-trend-control">Tahun<span className="dashboard-trend-date-field"><TrendFilterIcon type="calendar-days" /><select value={chartYear} onChange={(e) => setChartYear(e.target.value)}>{availableYears.map((year) => <option key={year} value={year}>{year}</option>)}</select></span></label>}
          {chartPeriod === "range" && <div className="dashboard-trend-range"><label className="dashboard-trend-control">Dari<span className="dashboard-trend-date-field"><TrendFilterIcon type="calendar" /><input type="date" value={chartFrom} max={chartTo} onChange={(e) => setChartFrom(e.target.value)} /></span></label><label className="dashboard-trend-control">Sampai<span className="dashboard-trend-date-field"><TrendFilterIcon type="calendar" /><input type="date" value={chartTo} min={chartFrom} onChange={(e) => setChartTo(e.target.value)} /></span></label></div>}
        </div>
        {loading ? <p className="dashboard-trend-empty">Memuat data transaksi…</p> : chartRows.length === 0 ? <div className="dashboard-trend-chart dashboard-trend-chart-empty">
          <div className="dashboard-trend-empty-illustration"><TrendFilterIcon type="chart" /></div>
          <strong>Grafik belum tersedia</strong>
          <span>Menunggu data transaksi</span>
          <div className="dashboard-trend-legend"><span><i className="income" />Pemasukan</span><span><i className="expense" />Pengeluaran</span></div>
        </div> : <div className="dashboard-trend-chart">
          <div className="dashboard-trend-legend"><span><i className="income" />Pemasukan</span><span><i className="expense" />Pengeluaran</span></div>
          <svg viewBox="0 0 320 150" role="img" aria-label="Grafik garis pemasukan dan pengeluaran">
            <g className="dashboard-trend-grid"><path d="M8 20H312M8 76H312M8 132H312" /></g>
            <polyline points={chartPoints("income")} className="dashboard-trend-line income" />
            <polyline points={chartPoints("expense")} className="dashboard-trend-line expense" />
          </svg>
          <div className="dashboard-trend-axis">{chartData.filter((_, i) => chartData.length <= 8 || i % Math.ceil(chartData.length / 6) === 0 || i === chartData.length - 1).map((point, i) => <span key={i}>{point.label}</span>)}</div>
          <div className="dashboard-trend-totals"><div><span>Total pemasukan</span><strong>{money(chartData.reduce((sum, point) => sum + point.income, 0))}</strong></div><div><span>Total pengeluaran</span><strong>{money(chartData.reduce((sum, point) => sum + point.expense, 0))}</strong></div></div>
        </div>}
      </section>}
      {kasPermission.can_view && <section className="dashboard-breakdown-card" aria-label="Komposisi pengeluaran">
        <div className="dashboard-trend-heading"><div><h2>Komposisi Pengeluaran</h2><p>Berdasarkan kategori pada periode terpilih</p></div></div>
        {loading ? <p className="dashboard-trend-empty">Memuat komposisi…</p> : !totalExpenseScope ? <div className="dashboard-breakdown-content dashboard-breakdown-empty">
          <div className="dashboard-donut dashboard-donut-placeholder" role="img" aria-label="Diagram pengeluaran belum tersedia">
            <svg viewBox="0 0 120 120" aria-hidden="true"><circle className="dashboard-donut-track" cx="60" cy="60" r="43" /></svg>
            <div><TrendFilterIcon type="wallet" /><strong>0 data</strong></div>
          </div>
          <div className="dashboard-breakdown-empty-copy"><strong>Belum ada pengeluaran</strong><span>Rincian kategori akan tampil setelah transaksi tersedia.</span></div>
          <div className="dashboard-breakdown-total"><span>Total pengeluaran</span><strong>{money(totalExpenseScope)}</strong></div>
        </div> : <div className="dashboard-breakdown-content">
          <div className="dashboard-donut" role="img" aria-label={expenseBreakdown.map((item) => `${item.name}: ${money(item.value)}`).join(", ")}>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle className="dashboard-donut-track" cx="60" cy="60" r="43" />
              {donutSegments.map((item) => <circle key={item.name} cx="60" cy="60" r="43" fill="none" stroke={item.color} strokeWidth="15" strokeDasharray={`${item.dash * 2.7018} ${270.18 - item.dash * 2.7018}`} strokeDashoffset={-item.offset * 2.7018} transform="rotate(-90 60 60)" />)}
            </svg>
            <div><strong>{money(totalExpenseScope)}</strong><span>Total keluar</span></div>
          </div>
          <div className="dashboard-breakdown-legend">{donutSegments.map((item) => <div key={item.name}><span className="dashboard-breakdown-name"><i style={{ background: item.color }} />{item.name}</span><strong>{Math.round((item.value / totalExpenseScope) * 100)}%</strong><small>{money(item.value)}</small></div>)}</div>
        </div>}
      </section>}
      {kasPermission.can_view && <section className="dashboard-activity-card" aria-label="Aktivitas keuangan">
        <div className="dashboard-trend-heading dashboard-activity-heading"><div><h2>Aktivitas Keuangan</h2><p>Transaksi terbaru pada periode terpilih</p></div><button type="button" onClick={() => onOpenModule("Buku Kas")}>Lihat semua <span aria-hidden="true">→</span></button></div>
        {loading ? <p className="dashboard-trend-empty">Memuat aktivitas…</p> : !recentFinanceRows.length ? <p className="dashboard-trend-empty">Belum ada aktivitas keuangan pada periode ini.</p> : <div className="dashboard-activity-list">{recentFinanceRows.map((row) => <article className="dashboard-activity-row" key={row.id}>
          <div className={`dashboard-activity-icon ${row.arah}`} aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{row.arah === "income" ? <><path d="M7 17 17 7" /><path d="M7 7h10v10" /></> : <><path d="M7 7 17 17" /><path d="M7 17h10V7" /></>}</svg></div>
          <div className="dashboard-activity-copy"><strong>{row.deskripsi?.trim() || row.kategori || "Transaksi kas"}</strong><span>{new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${row.tanggal_transaksi}T00:00:00`))} · {row.kategori || "Tanpa kategori"}</span></div>
          <strong className={`dashboard-activity-amount ${row.arah}`}>{row.arah === "income" ? "+" : "−"}{money(Number(row.nominal || 0))}</strong>
        </article>)}</div>}
      </section>}
      <footer>RUANG 23 · Kelurahan Pabuaran · Cibinong · Bogor</footer>
    </main>
  );
}



function TrendFilterIcon({ type }: { type: "calendar" | "calendar-days" | "calendar-range" | "chart" | "wallet" }) {
  const common = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  if (type === "wallet") return <svg {...common}><rect x="3" y="6" width="18" height="15" rx="3"/><path d="M3 9V7a3 3 0 0 1 3-3h11"/><path d="M21 12h-5a2 2 0 0 0 0 4h5"/><path d="M16 14h.01"/></svg>;
  if (type === "chart") return <svg {...common} viewBox="0 0 48 48" width={44} height={44}><path d="M5 40V27h7v13M20 40V18h7v22M35 40V8h7v32" fill="currentColor" opacity=".22" stroke="none"/><path d="m6 19 11-8 10 5 14-11M35 5h6v6" strokeWidth="2.5"/></svg>;
  return <svg {...common}><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M16 3v4M8 3v4M3 10h18"/>{type !== "calendar" && <path d="M7 14h3M14 14h3M7 17h3M14 17h3"/>}</svg>;
}

function ModuleIcon({ name }: { name: "users" | "wallet" | "credit-card" | "chart" | "receipt" }) {
  const common = { width: 26, height: 26, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  if (name === "users") return <svg {...common}><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>;
  if (name === "wallet") return <svg {...common}><rect x="3" y="6" width="18" height="15" rx="3"/><path d="M3 9V7a3 3 0 0 1 3-3h11"/><path d="M21 12h-5a2 2 0 0 0 0 4h5"/><path d="M16 14h.01"/></svg>;
  if (name === "credit-card") return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h3"/></svg>;
  if (name === "receipt") return <svg {...common}><path d="M5 3 7 4.5 9 3l3 1.5L15 3l2 1.5L19 3v18l-2-1.5L15 21l-3-1.5L9 21l-2-1.5L5 21z"/><path d="M9 9h6M9 13h6M9 17h4"/></svg>;
  return <svg {...common}><rect x="3" y="6" width="18" height="15" rx="3"/><path d="M3 9V7a3 3 0 0 1 3-3h11"/><path d="M21 12h-5a2 2 0 0 0 0 4h5"/><path d="M16 14h.01"/></svg>;
}

function HeaderIcon({ name }: { name: "bell" | "logout" | "shield-check" | "wallet" | "eye" | "eye-off" | "arrow-up" | "arrow-down" | "calendar" }) {
  const common = { width: 19, height: 19, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  if (name === "bell") return <svg {...common}><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>;
  if (name === "arrow-up") return <svg {...common}><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>;
  if (name === "arrow-down") return <svg {...common}><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>;
  if (name === "calendar") return <svg {...common}><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>;
  if (name === "wallet") return <svg {...common}><rect x="3" y="6" width="18" height="15" rx="3"/><path d="M3 9V7a3 3 0 0 1 3-3h11"/><path d="M21 12h-5a2 2 0 0 0 0 4h5"/><path d="M16 14h.01"/></svg>;
  if (name === "eye") return <svg {...common}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>;
  if (name === "eye-off") return <svg {...common}><path d="m3 3 18 18"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a15.8 15.8 0 0 1-3.1 3.8"/><path d="M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7c1.2 0 2.3-.2 3.3-.6"/></svg>;
  if (name === "shield-check") return <svg {...common}><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></svg>;
  return <svg {...common}><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M12 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-6"/></svg>;
}