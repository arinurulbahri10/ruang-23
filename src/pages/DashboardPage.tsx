import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";
import AppIcon from "../components/AppIcon";

type Props = { displayName: string; avatarUrl?: string | null; role: string | null; userId: string; notice?: string; onOpenModule: (module: string) => void; onSignOut: () => void };
type Summary = { families: number; activeFamilies: number; bills: number; outstanding: number; paid: number; income: number; expense: number; balance: number | null };
type CashChartRow = { tanggal_transaksi: string; arah: "income" | "expense"; nominal: number; kategori: string | null };
type ActivityRow = { id: string; date: string; title: string; detail: string; direction: "income" | "expense"; amount: number };
const empty: Summary = { families: 0, activeFamilies: 0, bills: 0, outstanding: 0, paid: 0, income: 0, expense: 0, balance: null };
const money = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
const monthStart = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; };
const roleLabel = (role: string | null) => ({ super_admin: "Super Admin", ketua_rt: "Ketua RT", bendahara: "Bendahara", sekretaris: "Sekretaris", admin_petugas: "Admin / Petugas" } as Record<string, string>)[role ?? ""] ?? "Pengurus";

const cards = [
  { title: "Data Keluarga", description: "Kelola kepala keluarga dan status hunian.", module: "Keluarga", icon: "01" },
  { title: "Pembayaran", description: "Catat pembayaran dan lihat tunggakan.", module: "Pembayaran", icon: "02" },
  { title: "Buku Kas", description: "Pantau pemasukan dan pengeluaran RT.", module: "Buku Kas", icon: "03" },
  { title: "Laporan", description: "Rekap dan ekspor laporan keuangan.", module: "Laporan", icon: "04" },
];

const getTimeGreeting = () => {
  const hour = Number(new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(new Date()));
  if (hour >= 5 && hour < 11) return { label: "SELAMAT PAGI", icon: "☀️", message: "Semoga aktivitas hari ini lancar." };
  if (hour >= 11 && hour < 15) return { label: "SELAMAT SIANG", icon: "🌤️", message: "Semoga aktivitas siang ini berjalan lancar." };
  if (hour >= 15 && hour < 18) return { label: "SELAMAT SORE", icon: "🌇", message: "Selamat melanjutkan aktivitas." };
  return { label: "SELAMAT MALAM", icon: "🌙", message: "Terima kasih telah mengelola administrasi RT." };
};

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
  const [chartRows, setChartRows] = useState<CashChartRow[]>([]);
  const [activities, setActivities] = useState<ActivityRow[]>([]);
  const [activityFilter, setActivityFilter] = useState<"all" | "income" | "expense">("all");
  const [loading, setLoading] = useState(true);
  const [showBalance, setShowBalance] = useState(false);
  const [timeGreeting, setTimeGreeting] = useState(getTimeGreeting);
  const [error, setError] = useState("");

  useEffect(() => {
    const updateGreeting = () => setTimeGreeting(getTimeGreeting());
    updateGreeting();
    const interval = window.setInterval(updateGreeting, 60_000);
    return () => window.clearInterval(interval);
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
      const trendDate = new Date(); trendDate.setDate(1); trendDate.setMonth(trendDate.getMonth() - 5);
      const trendStart = trendDate.getFullYear() + "-" + String(trendDate.getMonth() + 1).padStart(2, "0") + "-01";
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
      const [familyRows, billRows, paymentRows, txRows, accountRows, chartDataRows, duesTypes, duesCategories, activityPayments] = await Promise.all([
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
          ? loadAll<{ id: string; tanggal_transaksi: string; arah: string; nominal: number }>(() => client.from("v_buku_kas").select("id,tanggal_transaksi,arah,nominal").gte("tanggal_transaksi", start).order("id", { ascending: true }))
          : Promise.resolve([]),
        kasPermission.can_view
          ? loadAll<{ id: string }>(() => client.from("akun_kas").select("id").eq("is_active", true).order("id", { ascending: true }))
          : Promise.resolve([]),
        kasPermission.can_view
          ? loadAll<CashChartRow>(() => client.from("v_buku_kas").select("tanggal_transaksi,arah,nominal,kategori").gte("tanggal_transaksi", trendStart).order("tanggal_transaksi", { ascending: true }))
          : Promise.resolve([]),
        iuranPermission.can_view
          ? loadAll<{ kategori_kas_id: string }>(() => client.from("jenis_iuran").select("kategori_kas_id").order("id", { ascending: true }))
          : Promise.resolve([]),
        iuranPermission.can_view
          ? loadAll<{ id: string; nama: string }>(() => client.from("kategori_kas").select("id,nama").eq("arah", "income").order("id", { ascending: true }))
          : Promise.resolve([]),
        pembayaranPermission.can_view && iuranPermission.can_view
          ? loadAll<{ id: string; tanggal_bayar: string; created_at: string; catatan: string | null; pembayaran_iuran_alokasi: { nominal: number; tagihan_iuran: { periode_iuran: { nama_periode: string } | null } | null }[] }>(() => client.from("pembayaran_iuran").select("id,tanggal_bayar,created_at,catatan,pembayaran_iuran_alokasi!pembayaran_iuran_alokasi_pembayaran_iuran_id_fkey(nominal,tagihan_iuran!pembayaran_iuran_alokasi_tagihan_iuran_id_fkey(periode_iuran(nama_periode)))").eq("status", "posted").order("tanggal_bayar", { ascending: false }))
          : Promise.resolve([]),
      ]);
      let balance: number | null = null;
      const accountIds = accountRows.map((a) => a.id);
      if (kasPermission.can_view && accountIds.length) {
        const balanceResult = await client.from("v_saldo_akun_kas").select("akun_kas_id,saldo_akhir").in("akun_kas_id", accountIds);
        if (balanceResult.error) throw balanceResult.error;
        balance = (balanceResult.data ?? []).reduce((sum, row) => sum + Number(row.saldo_akhir ?? 0), 0);
      }
      setChartRows(chartDataRows as CashChartRow[]);
      const duesCategoryIds = new Set((duesTypes as { kategori_kas_id: string }[]).map((item) => item.kategori_kas_id));
      const duesCategoryNames = new Set((duesCategories as { id: string; nama: string }[]).filter((item) => duesCategoryIds.has(item.id)).map((item) => item.nama));
      const activityItems: ActivityRow[] = [];
      if (kasPermission.can_view) {
        const ledgerRows = await loadAll<{ id: string; tanggal_transaksi: string; arah: "income" | "expense"; nominal: number; deskripsi: string; kategori: string | null; kanal: string | null }>(() => client.from("v_buku_kas").select("id,tanggal_transaksi,arah,nominal,deskripsi,kategori,kanal").order("tanggal_transaksi", { ascending: false }).order("id", { ascending: false }));
        ledgerRows.filter((row) => !duesCategoryNames.has(row.kategori ?? "")).forEach((row) => activityItems.push({
          id: row.id, date: row.tanggal_transaksi, title: row.kategori || row.deskripsi || "Transaksi kas",
          detail: [row.deskripsi, row.kanal === "bank" ? "Bank" : row.kanal ? "Tunai" : ""].filter(Boolean).join(" · "),
          direction: row.arah, amount: Number(row.nominal ?? 0),
        }));
      }
      const periodTotals = new Map<string, { date: string; amount: number; notes: Set<string> }>();
      (activityPayments as { id: string; tanggal_bayar: string; created_at: string; catatan: string | null; pembayaran_iuran_alokasi: { nominal: number; tagihan_iuran: { periode_iuran: { nama_periode: string } | null } | null }[] }[]).forEach((payment) => {
        payment.pembayaran_iuran_alokasi.forEach((allocation) => {
          const periodName = allocation.tagihan_iuran?.periode_iuran?.nama_periode;
          if (!periodName) return;
          const current = periodTotals.get(periodName) ?? { date: payment.tanggal_bayar, amount: 0, notes: new Set<string>() };
          current.amount += Number(allocation.nominal ?? 0);
          if (payment.catatan) current.notes.add(payment.catatan);
          if (payment.tanggal_bayar > current.date) current.date = payment.tanggal_bayar;
          periodTotals.set(periodName, current);
        });
      });
      periodTotals.forEach((value, periodName) => activityItems.push({
        id: "iuran-" + periodName, date: value.date, title: "Iuran Warga · " + periodName,
        detail: "Akumulasi pembayaran periode" + (value.notes.size ? " · " + [...value.notes][0] : ""),
        direction: "income", amount: value.amount,
      }));
      setActivities(activityItems.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8));
      setSummary({
        families: familyRows.length,
        activeFamilies: familyRows.filter((row) => row.status_pendataan === "aktif").length,
        bills: billRows.length,
        outstanding: billRows.filter((row) => Number(row.sisa_tagihan ?? 0) > 0).length,
        paid: paymentRows.reduce((sum, row) => sum + Number(row.nominal ?? 0), 0),
        income: txRows.filter((row) => row.arah === "income").reduce((sum, row) => sum + Number(row.nominal ?? 0), 0),
        expense: txRows.filter((row) => row.arah === "expense").reduce((sum, row) => sum + Number(row.nominal ?? 0), 0),
        balance,
      });
    } catch {
      setSummary(empty);
      setChartRows([]);
      setActivities([]);
      setError("Ringkasan belum dapat dimuat. Periksa koneksi dan hak akses, lalu coba perbarui.");
    } finally {
      setLoading(false);
    }
  }, [keluargaPermission.can_view, iuranPermission.can_view, pembayaranPermission.can_view, kasPermission.can_view]);

  useEffect(() => { if (!permissionLoading) void load(); }, [load, permissionLoading]);

  const monthKeys = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i));
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  });
  const trend = monthKeys.map((key) => {
    const rows = chartRows.filter((row) => row.tanggal_transaksi?.startsWith(key));
    return {
      key,
      label: new Intl.DateTimeFormat("id-ID", { month: "short" }).format(new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1)),
      income: rows.filter((row) => row.arah === "income").reduce((sum, row) => sum + Number(row.nominal || 0), 0),
      expense: rows.filter((row) => row.arah === "expense").reduce((sum, row) => sum + Number(row.nominal || 0), 0),
    };
  });
  const chartMax = Math.max(1, ...trend.flatMap((item) => [item.income, item.expense]));
  const linePoints = (key: "income" | "expense") => trend.map((item, i) => (18 + i * 56) + "," + (96 - (item[key] / chartMax) * 78)).join(" ");
  const expenseGroups = new Map<string, number>();
  chartRows.filter((row) => row.arah === "expense" && row.tanggal_transaksi?.startsWith(monthStart())).forEach((row) => {
    const name = row.kategori || "Tanpa kategori";
    expenseGroups.set(name, (expenseGroups.get(name) ?? 0) + Number(row.nominal || 0));
  });
  const donutPalette = ["#2563EB", "#0EA5E9", "#14B8A6", "#F59E0B", "#8B5CF6", "#64748B"];
  const expenseTotal = [...expenseGroups.values()].reduce((sum, value) => sum + value, 0);
  const sortedExpenses = [...expenseGroups.entries()].sort((a, b) => b[1] - a[1]);
  const donutItems = sortedExpenses.slice(0, 4);
  const otherExpenses = sortedExpenses.slice(4).reduce((sum, item) => sum + item[1], 0);
  if (otherExpenses > 0) donutItems.push(["Lainnya", otherExpenses]);
  let donutOffset = 0;
  const donutGradient = donutItems.length
    ? "conic-gradient(" + donutItems.map((entry, i) => {
        const start = donutOffset;
        donutOffset += expenseTotal ? entry[1] / expenseTotal * 100 : 0;
        return donutPalette[i % donutPalette.length] + " " + start + "% " + donutOffset + "%";
      }).join(", ") + ")"
    : "conic-gradient(#e2e8f0 0% 100%)";

  return (
    <main className="dashboard-page">
      <header className="dashboard-topbar">
        <div className="brand"><div className="brand-mark">23</div><div><p className="eyebrow">RT 02 · RW 03</p><h1>RUANG 23</h1><p className="subtitle">Administrasi &amp; Keuangan RT</p></div></div>
        <button className="dashboard-signout-icon" type="button" onClick={onSignOut} aria-label="Keluar dari RUANG 23" title="Keluar"><AppIcon name="log-out" size={20} /></button>
      </header>

      <section className="dashboard-welcome">
        <div className="dashboard-welcome-main"><div className="dashboard-avatar">{avatarUrl ? <img src={avatarUrl} alt="Foto profil" /> : displayName.trim()[0]?.toUpperCase() ?? "P"}</div><div><p className="eyebrow dashboard-greeting-label">{timeGreeting.label} <span aria-hidden="true">{timeGreeting.icon}</span></p><h2>{displayName}</h2><p>{timeGreeting.message}</p></div></div>
        <span className="role-chip">{roleLabel(role)}</span>
      </section>

      {error && <p className="alert error" role="alert">{error}</p>}{notice && <p className="alert success" role="status">{notice}</p>}

      {kasPermission.can_view && <section className="dashboard-finance" aria-label="Ringkasan keuangan">
        <div className="dashboard-balance">
          <div className="dashboard-balance-head"><span className="balance-label"><FinanceIcon name="wallet" />Saldo Kas Saat Ini</span><button type="button" className="balance-toggle" onClick={() => setShowBalance((v) => !v)} aria-label={showBalance ? "Sembunyikan saldo" : "Tampilkan saldo"}><FinanceIcon name={showBalance ? "eye-off" : "eye"} />{showBalance ? "Sembunyikan" : "Lihat saldo"}</button></div>
          <div className="balance-value-row"><strong>{loading ? "Memuat saldo…" : showBalance ? money(summary.balance ?? 0) : "••••••••"}</strong></div>
          <small>{summary.balance === null ? "Belum ada rekening kas aktif · Saldo Rp0" : "Gabungan saldo seluruh rekening kas aktif · Tunai dan Bank"}</small>
        </div>
        <div className="dashboard-month">
          <div className="month-card income-card"><span className="month-icon"><FinanceIcon name="income" /></span><span>Pemasukan Bulan Ini</span><strong>{loading ? "—" : money(summary.income)}</strong></div>
          <div className="month-card expense-card"><span className="month-icon"><FinanceIcon name="expense" /></span><span>Pengeluaran Bulan Ini</span><strong>{loading ? "—" : money(summary.expense)}</strong></div>
        </div>
      </section>}

      <section className="dashboard-quick">
        <div className="dashboard-section-title"><div><p className="eyebrow">RINGKASAN</p><h2>Ikhtisar RT</h2></div><button type="button" className="refresh-button" onClick={() => void load()} disabled={loading}><AppIcon name="refresh-cw" size={16} /> Perbarui</button></div>
        <div className="dashboard-metrics">
          {keluargaPermission.can_view && <div className="metric-card"><span className="metric-icon family-icon"><FinanceIcon name="users" /></span><span>Data Keluarga</span><strong>{loading ? "—" : summary.families}</strong><small>{summary.activeFamilies} keluarga aktif</small></div>}
          {iuranPermission.can_view && <div className="metric-card"><span className="metric-icon bill-icon"><FinanceIcon name="receipt" /></span><span>Total Tagihan</span><strong>{loading ? "—" : summary.bills}</strong><small>{summary.outstanding} masih memiliki sisa</small></div>}
          {pembayaranPermission.can_view && <div className="metric-card"><span className="metric-icon payment-icon"><FinanceIcon name="card" /></span><span>Pembayaran Tercatat</span><strong>{loading ? "—" : money(summary.paid)}</strong><small>Akumulasi pembayaran</small></div>}
        </div>
      </section>

      {kasPermission.can_view && <section className="dashboard-charts" aria-label="Grafik keuangan">
        <div className="dashboard-section-title"><div><p className="eyebrow">ANALISIS KEUANGAN</p><h2>Tren 6 bulan</h2></div></div>
        <div className="dashboard-chart-grid">
          <article className="dashboard-chart-card">
            <div className="dashboard-chart-heading"><strong>Tren pemasukan &amp; pengeluaran</strong><small>Enam bulan terakhir</small></div>
            {loading ? <p className="empty-state">Memuat grafik…</p> : <svg className="trend-chart" viewBox="0 0 320 128" role="img" aria-label="Grafik tren pemasukan dan pengeluaran enam bulan terakhir">
              {[18, 44, 70, 96].map((y) => <line key={y} x1="18" x2="298" y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="3 4" />)}
              <polyline points={linePoints("income")} fill="none" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points={linePoints("expense")} fill="none" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              {trend.map((item, i) => <g key={item.key}>
                <circle cx={18 + i * 56} cy={96 - (item.income / chartMax) * 78} r="3.5" fill="#2563eb" />
                <circle cx={18 + i * 56} cy={96 - (item.expense / chartMax) * 78} r="3.5" fill="#f59e0b" />
                <text x={18 + i * 56} y="119" textAnchor="middle" fontSize="9" fill="#64748b">{item.label}</text>
              </g>)}
            </svg>}
            <div className="chart-legend"><span><i className="legend-income" />Pemasukan</span><span><i className="legend-expense" />Pengeluaran</span></div>
          </article>
          <article className="dashboard-chart-card">
            <div className="dashboard-chart-heading"><strong>Komposisi pengeluaran</strong><small>Bulan ini · berdasarkan kategori</small></div>
            {loading ? <p className="empty-state">Memuat grafik…</p> : <div className="donut-layout">
              <div className="donut-chart" style={{ background: donutGradient }} role="img" aria-label={"Diagram pengeluaran berdasarkan kategori, total " + money(expenseTotal)}>
                <div><strong>{money(expenseTotal)}</strong><small>Total pengeluaran</small></div>
              </div>
              <div className="donut-legend">{donutItems.length ? donutItems.map((entry, i) => <div key={entry[0]}>
                <i style={{ background: donutPalette[i % donutPalette.length] }} /><span>{entry[0]}</span><strong>{expenseTotal ? Math.round(entry[1] / expenseTotal * 100) + "%" : "0%"}</strong>
              </div>) : <p className="empty-state">Belum ada pengeluaran pada bulan ini.</p>}</div>
            </div>}
          </article>
        </div>
      </section>}

      <section className="dashboard-activities" aria-label="Aktivitas keuangan terbaru">
        <div className="dashboard-section-title"><div><p className="eyebrow">RIWAYAT TERBARU</p><h2>Aktivitas Keuangan</h2></div><button type="button" className="refresh-button" onClick={() => onOpenModule("Buku Kas")}>Lihat semua <AppIcon name="move-right" size={15} /></button></div>
        <div className="activity-filters" role="group" aria-label="Filter aktivitas keuangan">
          <button type="button" className={activityFilter === "all" ? "active" : ""} onClick={() => setActivityFilter("all")}>Semua</button>
          <button type="button" className={activityFilter === "income" ? "active" : ""} onClick={() => setActivityFilter("income")}>Pemasukan</button>
          <button type="button" className={activityFilter === "expense" ? "active" : ""} onClick={() => setActivityFilter("expense")}>Pengeluaran</button>
        </div>
        <div className="dashboard-activity-list">
          {loading ? <p className="empty-state">Memuat aktivitas keuangan…</p> : activities.filter((item) => activityFilter === "all" || item.direction === activityFilter).length === 0 ? <p className="empty-state">Belum ada aktivitas keuangan.</p> : activities.filter((item) => activityFilter === "all" || item.direction === activityFilter).map((item) => <div className="dashboard-activity-row" key={item.id}>
            <span className={"activity-direction-icon " + (item.direction === "income" ? "is-income" : "is-expense")}><AppIcon name={item.direction === "income" ? "arrow-down-left" : "arrow-up-right"} size={19} /></span>
            <span className="dashboard-activity-copy"><strong>{item.title}</strong><small>{new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(item.date + "T00:00:00"))} · {item.detail}</small></span>
            <strong className={item.direction === "income" ? "activity-income" : "activity-expense"}>{item.direction === "income" ? "+" : "−"}{money(item.amount)}</strong>
          </div>)}
        </div>
      </section>

      <section className="dashboard-modules">
        <div className="dashboard-section-title"><div><p className="eyebrow">MENU UTAMA</p><h2>Menu Utama</h2></div></div>
        <div className="dashboard-module-grid">
          {cards.filter((card) => card.module === "Keluarga" ? keluargaPermission.can_view : card.module === "Pembayaran" ? pembayaranPermission.can_view : card.module === "Buku Kas" ? kasPermission.can_view : laporanPermission.can_view).map((card) => <button type="button" className="dashboard-module-card" key={card.module} onClick={() => onOpenModule(card.module)}><span><FinanceIcon name={card.module === "Keluarga" ? "users" : card.module === "Pembayaran" ? "card" : card.module === "Buku Kas" ? "chart" : "report"} /></span><div><strong>{card.title}</strong><small>{card.description}</small></div><AppIcon name="move-right" size={18} aria-hidden="true" /></button>)}
        </div>
        <div className="dashboard-secondary-nav">
          {iuranPermission.can_view && <button type="button" onClick={() => onOpenModule("Iuran")}><AppIcon name="calendar-days" size={19} /><span className="dashboard-secondary-copy"><strong>Iuran</strong><small>Kelola periode dan tagihan</small></span><AppIcon name="move-right" size={17} /></button>}
          {arsipPermission.can_view && <button type="button" onClick={() => onOpenModule("Arsip")}><AppIcon name="archive" size={19} /><span className="dashboard-secondary-copy"><strong>Arsip</strong><small>Dokumen penting RT</small></span><AppIcon name="move-right" size={17} /></button>}
          {undanganPermission.can_view && <button type="button" onClick={() => onOpenModule("Undangan")}><AppIcon name="mail" size={19} /><span className="dashboard-secondary-copy"><strong>Undangan</strong><small>Buat surat dan PDF otomatis</small></span><AppIcon name="move-right" size={17} /></button>}
          {pengaturanPermission.can_view && <button type="button" onClick={() => onOpenModule("Pengaturan")}><AppIcon name="settings" size={19} /><span className="dashboard-secondary-copy"><strong>Pengaturan</strong><small>Identitas RT, pengguna, audit, dan keamanan</small></span><AppIcon name="move-right" size={17} /></button>}
        </div>
      </section>
      <footer>RUANG 23 · Kelurahan Pabuaran · Cibinong · Bogor</footer>
    </main>
  );
}


function FinanceIcon({ name }: { name: string }) {
  const iconMap: Record<string, string> = {
    wallet: "wallet",
    eye: "eye",
    "eye-off": "eye-off",
    income: "trending-up",
    expense: "trending-down",
    users: "users",
    receipt: "receipt-text",
    report: "file-text",
    card: "credit-card",
    chart: "chart-no-axes-column",
  };
  return <AppIcon name={iconMap[name] ?? "chart-no-axes-column"} size={22} strokeWidth={1.8} />;
}
