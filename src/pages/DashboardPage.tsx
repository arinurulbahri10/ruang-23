import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";
import AppIcon from "../components/AppIcon";

type Props = { displayName: string; avatarUrl?: string | null; role: string | null; userId: string; notice?: string; onOpenModule: (module: string) => void; onSignOut: () => void };
type Summary = { families: number; activeFamilies: number; bills: number; outstanding: number; paid: number; income: number; expense: number; balance: number | null };
type CashChartRow = { tanggal_transaksi: string; arah: "income" | "expense"; nominal: number; kategori: string | null };
type ActivityRow = { id: string; date: string; title: string; detail: string; direction: "income" | "expense"; amount: number };
type UserNotification = { id: string; title: string; message: string; module_key: string | null; created_at: string; read_at: string | null };
const empty: Summary = { families: 0, activeFamilies: 0, bills: 0, outstanding: 0, paid: 0, income: 0, expense: 0, balance: null };
const money = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
const monthStart = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; };
const roleLabel = (role: string | null) => ({ super_admin: "Super Admin", ketua_rt: "Ketua RT", bendahara: "Bendahara", sekretaris: "Sekretaris", admin_petugas: "Admin / Petugas" } as Record<string, string>)[role ?? ""] ?? "Pengurus";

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
  const [trendRange, setTrendRange] = useState<"6m" | "year">("6m");
  const [trendYear, setTrendYear] = useState(new Date().getFullYear());
  const [activities, setActivities] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showBalance, setShowBalance] = useState(false);
  const [timeGreeting, setTimeGreeting] = useState(getTimeGreeting);
  const [error, setError] = useState("");
  const [databaseConnected, setDatabaseConnected] = useState<boolean | null>(null);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationError, setNotificationError] = useState("");

  useEffect(() => {
    const updateGreeting = () => setTimeGreeting(getTimeGreeting());
    updateGreeting();
    const interval = window.setInterval(updateGreeting, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!supabase) return;
    setNotificationLoading(true);
    setNotificationError("");
    try {
      const [listResult, unreadResult] = await Promise.all([
        supabase.from("user_notifications")
          .select("id,title,message,module_key,created_at,read_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(15),
        supabase.from("user_notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .is("read_at", null),
      ]);
      if (listResult.error) throw listResult.error;
      if (unreadResult.error) throw unreadResult.error;
      setNotifications((listResult.data ?? []) as UserNotification[]);
      setUnreadNotifications(unreadResult.count ?? 0);
    } catch {
      setNotificationError("Notifikasi belum dapat dimuat.");
    } finally {
      setNotificationLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    void loadNotifications();
    const channel = client
      .channel("user-notifications-" + userId)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "user_notifications",
        filter: "user_id=eq." + userId,
      }, () => { void loadNotifications(); })
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [loadNotifications, userId]);

  const load = useCallback(async () => {
    if (!supabase) {
      setSummary(empty);
      setDatabaseConnected(false);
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
      const trendDate = new Date();
      if (trendRange === "year") trendDate.setFullYear(trendYear, 0, 1);
      else { trendDate.setDate(1); trendDate.setMonth(trendDate.getMonth() - 5); }
      const trendStart = trendDate.getFullYear() + "-" + String(trendDate.getMonth() + 1).padStart(2, "0") + "-01";
      // Keep current-month rows available for the expense composition card,
      // even when the user is viewing a previous calendar year.
      const chartDataStart = trendStart < monthStart() ? trendStart : monthStart();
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
          ? loadAll<CashChartRow>(() => client.from("v_buku_kas").select("tanggal_transaksi,arah,nominal,kategori").gte("tanggal_transaksi", chartDataStart).order("tanggal_transaksi", { ascending: true }))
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
      setDatabaseConnected(true);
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
      setActivities(activityItems.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5));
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
      setDatabaseConnected(false);
      setSummary(empty);
      setChartRows([]);
      setActivities([]);
      setError("Ringkasan belum dapat dimuat. Periksa koneksi dan hak akses, lalu coba perbarui.");
    } finally {
      setLoading(false);
    }
  }, [keluargaPermission.can_view, iuranPermission.can_view, pembayaranPermission.can_view, kasPermission.can_view, trendRange, trendYear]);

  useEffect(() => { if (!permissionLoading) void load(); }, [load, permissionLoading]);

  const refreshDashboard = () => { void load(); void loadNotifications(); };
  const markNotificationRead = async (item: UserNotification) => {
    if (!item.read_at && supabase) {
      const readAt = new Date().toISOString();
      const { error: updateError } = await supabase.from("user_notifications")
        .update({ read_at: readAt })
        .eq("id", item.id)
        .eq("user_id", userId);
      if (!updateError) {
        setNotifications((current) => current.map((notification) => notification.id === item.id ? { ...notification, read_at: readAt } : notification));
        setUnreadNotifications((count) => Math.max(0, count - 1));
      }
    }
    setNotificationOpen(false);
    const moduleNames: Record<string, string> = {
      keluarga: "Keluarga", iuran: "Iuran", pembayaran: "Pembayaran",
      buku_kas: "Buku Kas", laporan: "Laporan", arsip: "Arsip",
      undangan: "Undangan", pengaturan: "Pengaturan",
    };
    const target = item.module_key ? moduleNames[item.module_key] : null;
    if (target) onOpenModule(target);
  };
  const markAllNotificationsRead = async () => {
    if (!supabase || unreadNotifications === 0) return;
    const readAt = new Date().toISOString();
    const { error: updateError } = await supabase.from("user_notifications")
      .update({ read_at: readAt })
      .eq("user_id", userId)
      .is("read_at", null);
    if (!updateError) {
      setNotifications((current) => current.map((item) => item.read_at ? item : { ...item, read_at: readAt }));
      setUnreadNotifications(0);
    } else {
      setNotificationError("Status notifikasi belum dapat diperbarui.");
    }
  };

  const monthKeys = trendRange === "year"
    ? Array.from({ length: 12 }, (_, i) => trendYear + "-" + String(i + 1).padStart(2, "0"))
    : Array.from({ length: 6 }, (_, i) => {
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
  const chartX = (index: number) => 18 + index * (280 / Math.max(1, trend.length - 1));
  const linePoints = (key: "income" | "expense") => trend.map((item, i) => chartX(i) + "," + (96 - (item[key] / chartMax) * 78)).join(" ");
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
        <div className="dashboard-header-actions">
          <span className="dashboard-header-icon dashboard-role-indicator" role="img" aria-label={"Peran akun: " + roleLabel(role)} title={roleLabel(role)}><AppIcon name="shield-check" size={18} /></span>
          <button className={"dashboard-header-icon dashboard-refresh-button" + (loading ? " is-refreshing" : "")} type="button" onClick={refreshDashboard} aria-label="Perbarui data Dashboard" title="Perbarui data">
            <AppIcon name="refresh-cw" size={19} />
            <span className={"dashboard-database-dot " + (databaseConnected === true ? "is-online" : databaseConnected === false ? "is-offline" : "is-checking")} aria-label={databaseConnected === true ? "Database terhubung" : databaseConnected === false ? "Database terputus" : "Memeriksa koneksi database"} />
          </button>
          <div className="dashboard-notification-wrap">
            <button className="dashboard-header-icon dashboard-notification-button" type="button" onClick={() => { const next = !notificationOpen; setNotificationOpen(next); if (next) void loadNotifications(); }} aria-label={unreadNotifications ? `Notifikasi, ${unreadNotifications} belum dibaca` : "Notifikasi"} aria-expanded={notificationOpen}>
              <AppIcon name="bell" size={20} />
              {unreadNotifications > 0 && <span className="dashboard-notification-badge">{unreadNotifications > 9 ? "9+" : unreadNotifications}</span>}
            </button>
            {notificationOpen && <section className="dashboard-notification-panel" aria-label="Notifikasi akun">
              <div className="dashboard-notification-heading">
                <div><strong>Notifikasi</strong><small>{unreadNotifications ? `${unreadNotifications} belum dibaca` : "Semua sudah dibaca"}</small></div>
                <button type="button" onClick={() => void markAllNotificationsRead()} disabled={unreadNotifications === 0}>Tandai dibaca</button>
              </div>
              {notificationLoading ? <p className="dashboard-notification-empty">Memuat notifikasi…</p>
                : notificationError ? <p className="dashboard-notification-empty">{notificationError}</p>
                : notifications.length === 0 ? <p className="dashboard-notification-empty">Belum ada notifikasi untuk akun ini.</p>
                : <div className="dashboard-notification-list">{notifications.map((item) => <button type="button" className={"dashboard-notification-item" + (item.read_at ? "" : " is-unread")} key={item.id} onClick={() => void markNotificationRead(item)}>
                  <span className="dashboard-notification-indicator" />
                  <span className="dashboard-notification-copy"><strong>{item.title}</strong><span>{item.message}</span><small>{new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.created_at))}</small></span>
                </button>)}</div>}
            </section>}
          </div>
          <button className="dashboard-signout-icon" type="button" onClick={onSignOut} aria-label="Keluar dari RUANG 23" title="Keluar"><AppIcon name="log-out" size={20} /></button>
        </div>
      </header>

      <section className="dashboard-welcome">
        <div className="dashboard-welcome-main"><div className="dashboard-avatar">{avatarUrl ? <img src={avatarUrl} alt="Foto profil" /> : displayName.trim()[0]?.toUpperCase() ?? "P"}</div><div><p className="eyebrow dashboard-greeting-label">{timeGreeting.label} <span aria-hidden="true">{timeGreeting.icon}</span></p><h2>{displayName}</h2><p>{timeGreeting.message}</p></div></div>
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

      <section className="dashboard-quick" aria-label="Pintasan menu">
        <div className="dashboard-shortcuts-grid">
          {keluargaPermission.can_view && <button type="button" className="dashboard-shortcut-card" onClick={() => onOpenModule("Keluarga")}><FinanceIcon name="users" /><span>Data Keluarga</span></button>}
          {iuranPermission.can_view && <button type="button" className="dashboard-shortcut-card" onClick={() => onOpenModule("Iuran")}><FinanceIcon name="receipt" /><span>Iuran</span></button>}
          {pembayaranPermission.can_view && <button type="button" className="dashboard-shortcut-card" onClick={() => onOpenModule("Pembayaran")}><FinanceIcon name="card" /><span>Pembayaran</span></button>}
          {kasPermission.can_view && <button type="button" className="dashboard-shortcut-card" onClick={() => onOpenModule("Buku Kas")}><FinanceIcon name="wallet" /><span>Buku Kas</span></button>}
        </div>
      </section>

      {kasPermission.can_view && <section className="dashboard-charts" aria-label="Grafik keuangan">
        <div className="dashboard-section-title dashboard-trend-title">
          <div><p className="eyebrow">ANALISIS KEUANGAN</p><h2>Tren Keuangan</h2></div>
          <div className="dashboard-trend-controls" role="group" aria-label="Periode tren keuangan">
            <div className="dashboard-trend-segment">
              <button type="button" className={trendRange === "6m" ? "active" : ""} onClick={() => setTrendRange("6m")}>6 Bulan</button>
              <button type="button" className={trendRange === "year" ? "active" : ""} onClick={() => setTrendRange("year")}>Tahunan</button>
            </div>
            {trendRange === "year" && <select aria-label="Pilih tahun grafik" value={trendYear} onChange={(event) => setTrendYear(Number(event.target.value))}>
              {Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i).map((year) => <option key={year} value={year}>{year}</option>)}
            </select>}
          </div>
        </div>
        <div className="dashboard-chart-grid">
          <article className="dashboard-chart-card">
            <div className="dashboard-chart-heading"><strong>Pemasukan &amp; Pengeluaran</strong><small>{trendRange === "year" ? "Januari–Desember " + trendYear : "Enam bulan terakhir"}</small></div>
            {loading ? <p className="empty-state">Memuat grafik…</p> : <svg className="trend-chart" viewBox="0 0 320 128" role="img" aria-label="Grafik tren pemasukan dan pengeluaran enam bulan terakhir">
              {[18, 44, 70, 96].map((y) => <line key={y} x1="18" x2="298" y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="3 4" />)}
              <polyline points={linePoints("income")} fill="none" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points={linePoints("expense")} fill="none" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              {trend.map((item, i) => <g key={item.key}>
                <circle cx={chartX(i)} cy={96 - (item.income / chartMax) * 78} r={trend.length > 8 ? "2.5" : "3.5"} fill="#2563eb" />
                <circle cx={chartX(i)} cy={96 - (item.expense / chartMax) * 78} r={trend.length > 8 ? "2.5" : "3.5"} fill="#f59e0b" />
                <text x={chartX(i)} y="119" textAnchor="middle" fontSize={trend.length > 8 ? "7" : "9"} fill="#64748b">{item.label}</text>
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
        <div className="dashboard-activity-heading">
          <div>
            <p className="eyebrow">TRANSAKSI TERBARU</p>
            <h2>Aktivitas Keuangan</h2>
            <p className="dashboard-activity-subtitle">Ringkasan transaksi kas dan iuran warga.</p>
          </div>
          <button type="button" className="refresh-button" onClick={() => onOpenModule("Buku Kas")}>Lihat Semua <AppIcon name="move-right" size={15} /></button>
        </div>
        <div className="dashboard-activity-list">
          {loading ? <p className="empty-state">Memuat aktivitas keuangan…</p> : activities.length === 0 ? <div className="dashboard-activity-empty"><AppIcon name="receipt-text" size={22} /><strong>Belum ada aktivitas keuangan</strong><span>Transaksi yang tercatat akan muncul di sini.</span></div> : activities.slice(0, 5).map((item) => <div className="dashboard-activity-row" key={item.id}>
            <span className={"activity-direction-icon " + (item.direction === "income" ? "is-income" : "is-expense")} aria-label={item.direction === "income" ? "Pemasukan" : "Pengeluaran"}>
              <AppIcon name={item.direction === "income" ? "arrow-down-left" : "arrow-up-right"} size={19} />
            </span>
            <span className="dashboard-activity-copy">
              <strong>{item.title}</strong>
              <small>{item.detail || "Transaksi kas"}</small>
              <span className={"activity-kind " + (item.direction === "income" ? "is-income" : "is-expense")}>{item.direction === "income" ? "Pemasukan" : "Pengeluaran"}</span>
            </span>
            <span className="dashboard-activity-amount">
              <strong className={item.direction === "income" ? "activity-income" : "activity-expense"}>{item.direction === "income" ? "+" : "−"}{money(item.amount)}</strong>
              <small>{new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(item.date + "T00:00:00"))}</small>
            </span>
          </div>)}
        </div>
        {!loading && activities.length > 0 && <p className="dashboard-activity-footnote"><AppIcon name="circle-alert" size={14} /> Menampilkan {Math.min(activities.length, 5)} aktivitas terbaru</p>}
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
