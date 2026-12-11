import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";

type Props = { displayName: string; avatarUrl?: string | null; role: string | null; userId: string; notice?: string; onOpenModule: (module: string) => void; onSignOut: () => void };
type Summary = { families: number; activeFamilies: number; bills: number; outstanding: number; paid: number; income: number; expense: number; balance: number | null };
type CashChartRow = { tanggal_transaksi: string; arah: "income" | "expense"; nominal: number; kategori: string | null };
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
      const [familyRows, billRows, paymentRows, txRows, accountRows, chartDataRows] = await Promise.all([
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
      ]);
      let balance: number | null = null;
      const accountIds = accountRows.map((a) => a.id);
      if (kasPermission.can_view && accountIds.length) {
        const balanceResult = await client.from("v_saldo_akun_kas").select("akun_kas_id,saldo_akhir").in("akun_kas_id", accountIds);
        if (balanceResult.error) throw balanceResult.error;
        balance = (balanceResult.data ?? []).reduce((sum, row) => sum + Number(row.saldo_akhir ?? 0), 0);
      }
      setChartRows(chartDataRows as CashChartRow[]);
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
        <button className="signout-button" type="button" onClick={onSignOut}>Keluar</button>
      </header>

      <section className="dashboard-welcome">
        <div className="dashboard-welcome-main"><div className="dashboard-avatar">{avatarUrl ? <img src={avatarUrl} alt="Foto profil" /> : displayName.trim()[0]?.toUpperCase() ?? "P"}</div><div><p className="eyebrow dashboard-greeting-label">{timeGreeting.label} <span aria-hidden="true">{timeGreeting.icon}</span></p><h2>{displayName}</h2><p>{timeGreeting.message}</p></div></div>
        <span className="role-chip">{roleLabel(role)}</span>
      </section>

      {error && <p className="alert error" role="alert">{error}</p>}{notice && <p className="alert success" role="status">{notice}</p>}

      {kasPermission.can_view && <section className="dashboard-finance" aria-label="Ringkasan keuangan">
        <div className="dashboard-balance">
          <div className="dashboard-balance-head"><span className="balance-label"><FinanceIcon name="wallet" />Saldo Kas Saat Ini</span><button type="button" className="balance-toggle" onClick={() => setShowBalance((v) => !v)} aria-label={showBalance ? "Sembunyikan saldo" : "Tampilkan saldo"}><FinanceIcon name={showBalance ? "eye-off" : "eye"} />{showBalance ? "Sembunyikan" : "Lihat saldo"}</button></div>
          <div className="balance-value-row"><strong>{loading ? "Memuat saldo…" : showBalance ? money(summary.balance ?? 0) : "••••••••"}</strong><FinanceIcon name="wallet-large" /></div>
          <small>{summary.balance === null ? "Belum ada rekening kas aktif · Saldo Rp0" : "Gabungan saldo seluruh rekening kas aktif · Tunai dan Bank"}</small>
        </div>
        <div className="dashboard-month">
          <div className="month-card income-card"><span className="month-icon"><FinanceIcon name="income" /></span><span>Pemasukan Bulan Ini</span><strong>{loading ? "—" : money(summary.income)}</strong></div>
          <div className="month-card expense-card"><span className="month-icon"><FinanceIcon name="expense" /></span><span>Pengeluaran Bulan Ini</span><strong>{loading ? "—" : money(summary.expense)}</strong></div>
        </div>
      </section>}

      <section className="dashboard-quick">
        <div className="dashboard-section-title"><div><p className="eyebrow">RINGKASAN</p><h2>Ikhtisar RT</h2></div><button type="button" className="refresh-button" onClick={() => void load()} disabled={loading}>↻ Perbarui</button></div>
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

      <section className="dashboard-modules">
        <div className="dashboard-section-title"><div><p className="eyebrow">MENU UTAMA</p><h2>Kelola RUANG 23</h2></div></div>
        <div className="dashboard-module-grid">
          {cards.filter((card) => card.module === "Keluarga" ? keluargaPermission.can_view : card.module === "Pembayaran" ? pembayaranPermission.can_view : card.module === "Buku Kas" ? kasPermission.can_view : laporanPermission.can_view).map((card) => <button type="button" className="dashboard-module-card" key={card.module} onClick={() => onOpenModule(card.module)}><span><FinanceIcon name={card.module === "Keluarga" ? "users" : card.module === "Pembayaran" ? "card" : card.module === "Buku Kas" ? "chart" : "report"} /></span><div><strong>{card.title}</strong><small>{card.description}</small></div><b aria-hidden="true">↗</b></button>)}
        </div>
        <div className="dashboard-secondary-nav">
          {iuranPermission.can_view && <button type="button" onClick={() => onOpenModule("Iuran")}>Iuran <span>Kelola periode dan tagihan</span></button>}
          {arsipPermission.can_view && <button type="button" onClick={() => onOpenModule("Arsip")}>Arsip <span>Dokumen penting RT</span></button>}
          {undanganPermission.can_view && <button type="button" onClick={() => onOpenModule("Undangan")}>Undangan <span>Buat surat dan PDF otomatis</span></button>}
          {pengaturanPermission.can_view && <button type="button" onClick={() => onOpenModule("Pengaturan")}>Pengaturan <span>Identitas RT, pengguna, audit, dan keamanan</span></button>}
        </div>
      </section>
      <footer>RUANG 23 · Kelurahan Pabuaran · Cibinong · Bogor</footer>
    </main>
  );
}


function FinanceIcon({ name }: { name: string }) {
  const common = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  if (name === "wallet-large") return <svg {...common} viewBox="0 0 120 88" stroke="none"><path d="M17 21 77 5q8-2 11 6l4 12" fill="#bfdbfe" opacity=".9"/><path d="M12 25h82q8 0 8 8v43H18q-8 0-8-8V33q0-8 2-8Z" fill="#dbeafe"/><path d="M12 31q0-7 8-7h75q7 0 7 7v8H12Z" fill="#93c5fd"/><path d="M72 48h38v25H72q-11 0-11-12.5T72 48Z" fill="#60a5fa"/><path d="M77 54h33v14H77q-6 0-6-7t6-7Z" fill="#eff6ff"/><circle cx="88" cy="61" r="3.5" fill="#2563eb"/></svg>;
  if (name === "wallet") return <svg {...common}><path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h14v14H5a2 2 0 0 1-2-2V7.5Z"/><path d="M3.5 8H20"/><path d="M15 12h5v4h-5a2 2 0 0 1 0-4Z"/><path d="M17.5 14h.01"/></svg>;
  if (name === "eye" || name === "eye-off") return <svg {...common}>{name === "eye" ? <><path d="M2.5 12s3.3-6 9.5-6 9.5 6 9.5 6-3.3 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></> : <><path d="m3 3 18 18"/><path d="M10.6 6.2A10.8 10.8 0 0 1 12 6c6.2 0 9.5 6 9.5 6a16 16 0 0 1-3.1 3.7"/><path d="M6.2 6.3C3.8 8 2.5 12 2.5 12s3.3 6 9.5 6c1 0 2-.2 2.8-.5"/></>}</svg>;
  if (name === "income" || name === "expense") return <svg {...common}><path d={name === "income" ? "M12 16V3m-5 5 5-5 5 5" : "M12 8v13m-5-5 5 5 5-5"}/><path d="M5 14v5h14v-5"/></svg>;
  if (name === "users") return <svg {...common}><path d="M16 20v-1.5a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4V20"/><circle cx="10" cy="7.5" r="3.5"/><path d="M20 20v-1.5a4 4 0 0 0-3-3.8M16 4.2a3.5 3.5 0 0 1 0 6.6"/></svg>;
  if (name === "receipt" || name === "report") return <svg {...common}><path d="M5 3h12l2 2v16l-3-1.5-3 1.5-3-1.5-3 1.5-2-1.5V3Z"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>;
  if (name === "card") return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18m-14 5h4"/></svg>;
  return <svg {...common}><path d="M4 19V11m6 8V6m6 13v-5m5 5V3"/></svg>;
}
