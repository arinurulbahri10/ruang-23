import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";

type Dir = "income" | "expense";
type Cat = { id: string; nama: string; arah: Dir; is_active: boolean };
type Pocket = { id: string; nama: string; kode: string; is_active: boolean };
type Account = { id: string; nama_tampilan: string; kanal: "tunai" | "bank"; kantong_dana_id: string; is_active: boolean };
type Tx = { id: string; tanggal_transaksi: string; arah: Dir; nominal: number; deskripsi: string; kategori: string | null; nama_pencatat: string | null; kantong_dana: string | null; kanal: "tunai" | "bank" | null; created_at: string };
const canRecordRole = (role: string | null) => ["super_admin", "ketua_rt", "bendahara"].includes(role ?? "");
const money = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); };
const dateLabel = (s: string) => new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(s + "T00:00:00"));

export default function BukuKasPage({ userId, role, onBack, onSignOut }: { userId: string; role: string | null; onBack: () => void; onSignOut: () => void }) {
  const { can_view: canView, can_add: canAdd, permissionLoading } = useModulePermission("buku_kas", userId, role === "super_admin");
  const [rows, setRows] = useState<Tx[]>([]);
  const [cats, setCats] = useState<Cat[]>([]);
  const [pockets, setPockets] = useState<Pocket[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [pocketId, setPocketId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [direction, setDirection] = useState<Dir>("income");
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [description, setDescription] = useState("");
  const [month, setMonth] = useState(today().slice(0, 7));
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!supabase) {
      setRows([]); setCats([]); setPockets([]); setAccounts([]);
      setError("Koneksi Supabase belum tersedia. Periksa konfigurasi aplikasi.");
      setLoading(false);
      return;
    }
    setLoading(true); setError("");
    try {
      const [category, pocket, account] = await Promise.all([
        supabase.from("kategori_kas").select("id,nama,arah,is_active").eq("is_active", true).order("nama"),
        supabase.from("kantong_dana").select("id,nama,kode,is_active").order("nama"),
        supabase.from("akun_kas").select("id,nama_tampilan,kanal,kantong_dana_id,is_active").order("nama_tampilan"),
      ]);
      if (category.error || pocket.error || account.error) throw category.error ?? pocket.error ?? account.error;
      const allRows: Tx[] = [];
      const pageSize = 1000;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error: txError } = await supabase.from("v_buku_kas").select("id,tanggal_transaksi,arah,nominal,deskripsi,kategori,nama_pencatat,kantong_dana,kanal,created_at").order("tanggal_transaksi", { ascending: false }).order("created_at", { ascending: false }).range(offset, offset + pageSize - 1);
        if (txError) throw txError;
        const page = (data ?? []) as Tx[];
        allRows.push(...page);
        if (page.length < pageSize) break;
      }
      setRows(allRows);
      setCats((category.data ?? []) as Cat[]);
      setPockets((pocket.data ?? []) as Pocket[]);
      setAccounts((account.data ?? []) as Account[]);
    } catch {
      setRows([]); setCats([]); setPockets([]); setAccounts([]);
      setError("Koneksi terputus saat memuat Buku Kas. Silakan muat ulang halaman.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { if (!permissionLoading && canView) void load(); }, [load, permissionLoading, canView]);

  const activePockets = pockets.filter((p) => p.is_active && p.kode !== "KAS-RT-UTAMA");
  const pocketAccounts = accounts.filter((a) => a.is_active && a.kantong_dana_id === pocketId);
  const options = cats.filter((c) => c.arah === direction && !c.nama.toLowerCase().includes("pembalikan"));
  const visible = useMemo(() => rows.filter((x) => x.tanggal_transaksi?.startsWith(month)), [rows, month]);
  const income = visible.filter((x) => x.arah === "income").reduce((s, x) => s + Number(x.nominal), 0);
  const expense = visible.filter((x) => x.arah === "expense").reduce((s, x) => s + Number(x.nominal), 0);
  const selectedAccount = pocketAccounts.find((a) => a.id === accountId);

  useEffect(() => {
    if (!activePockets.some((p) => p.id === pocketId)) setPocketId(activePockets[0]?.id ?? "");
  }, [pockets, pocketId]);
  useEffect(() => {
    if (!pocketAccounts.some((a) => a.id === accountId)) setAccountId(pocketAccounts[0]?.id ?? "");
  }, [accounts, pocketId, accountId]);
  useEffect(() => {
    if (!options.some((c) => c.id === categoryId)) setCategoryId(options[0]?.id ?? "");
  }, [direction, cats, categoryId]);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supabase || !canAdd || !canRecordRole(role)) return;
    const nominal = Number(amount);
    if (!date || !Number.isSafeInteger(nominal) || nominal <= 0 || !categoryId || !description.trim() || !selectedAccount) {
      setError("Lengkapi tanggal, kantong dana, rekening, kategori, nominal, dan deskripsi.");
      return;
    }
    setSaving(true); setError(""); setNotice("");
    try {
      const { error: saveError } = await supabase.rpc("catat_transaksi_kas", {
        p_tanggal: date, p_arah: direction, p_nominal: nominal, p_akun_kas_id: selectedAccount.id,
        p_kategori_kas_id: categoryId, p_deskripsi: description.trim(), p_request_id: crypto.randomUUID(),
      });
      if (saveError) setError(saveError.message || "Transaksi gagal disimpan.");
      else {
        setNotice("Transaksi kas berhasil dicatat.");
        setAmount(""); setDescription(""); setDate(today()); setShowForm(false);
        await load();
      }
    } catch {
      setError("Transaksi belum dapat diproses karena koneksi bermasalah. Periksa riwayat sebelum mencoba lagi.");
    } finally { setSaving(false); }
  }

  if (permissionLoading || !canView) return <section className="page-section"><div className="page-heading"><button className="back-button" type="button" onClick={onBack}>← Beranda</button><h2>Buku Kas</h2></div><p className={permissionLoading ? "muted" : "alert error"} role={permissionLoading ? "status" : "alert"}>{permissionLoading ? "Memeriksa hak akses…" : "Anda belum memiliki izin melihat modul Buku Kas."}</p></section>;

  return <section className="page-section">
    <div className="page-heading"><div className="family-page-actions"><button className="back-button" type="button" onClick={onBack}>← Beranda</button><button className="text-button" type="button" onClick={onSignOut}>Keluar</button></div><p className="eyebrow">PENGELOLAAN KEUANGAN</p><h2>Buku Kas</h2><p className="muted">Catatan kas dipisahkan menurut kantong dana dan rekening Tunai atau Bank.</p></div>
    <div className="cash-toolbar"><label>Periode laporan<input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></label>{canAdd && canRecordRole(role) && <button className="primary-button" type="button" onClick={() => { setDirection("income"); setShowForm((v) => !v); }}>+ Catat transaksi</button>}</div>
    <div className="family-summary cash-summary"><div><strong>{money(income)}</strong><span>Total pemasukan semua kantong</span></div><div><strong>{money(expense)}</strong><span>Total pengeluaran semua kantong</span></div><div><strong>{money(income - expense)}</strong><span>Selisih periode</span></div></div>
    {!permissionLoading && !canView && <p className="alert error" role="alert">Anda belum memiliki izin melihat modul Buku Kas.</p>}
    {error && <p className="alert error" role="alert">{error}</p>}{notice && <p className="alert success" role="status">{notice}</p>}
    {showForm && canAdd && canRecordRole(role) && <form className="family-form cash-form" onSubmit={save}>
      <div className="section-heading"><h3>Catat transaksi kas</h3><button className="text-button" type="button" onClick={() => setShowForm(false)}>Tutup</button></div>
      <div className="cash-direction"><button type="button" className={direction === "income" ? "selected" : ""} onClick={() => setDirection("income")}>Pemasukan</button><button type="button" className={direction === "expense" ? "selected" : ""} onClick={() => setDirection("expense")}>Pengeluaran</button></div>
      <div className="form-grid">
        <label>Tanggal transaksi<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        <label>Nominal (Rp)<input type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} required /></label>
        <label className="full-field">Kantong dana<select value={pocketId} onChange={(e) => { setPocketId(e.target.value); setAccountId(""); }} required><option value="">Pilih kantong dana</option>{activePockets.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}</select></label>
        <label className="full-field">Rekening<select value={accountId} onChange={(e) => setAccountId(e.target.value)} required><option value="">Pilih Tunai / Bank</option>{pocketAccounts.map((a) => <option key={a.id} value={a.id}>{a.kanal === "tunai" ? "Tunai" : "Bank"} · {a.nama_tampilan}</option>)}</select></label>
        <label className="full-field">Kategori kas<select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required><option value="">Pilih kategori</option>{options.map((c) => <option key={c.id} value={c.id}>{c.nama}</option>)}</select></label>
        <label className="full-field">Deskripsi<input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Contoh: pembelian alat kebersihan" required /></label>
      </div>
      {!activePockets.length && <p className="small-note">Kantong dana belum aktif. Minta Super Admin menerapkan pembaruan konfigurasi kantong dana.</p>}
      {activePockets.length > 0 && !pocketAccounts.length && <p className="small-note">Rekening Tunai/Bank untuk kantong ini belum aktif.</p>}
      <p className="small-note">Pengeluaran ditolak otomatis jika saldo rekening tidak mencukupi.</p>
      <div className="form-actions"><button className="primary-button" type="submit" disabled={saving || !selectedAccount || !categoryId}>{saving ? "Menyimpan…" : "Simpan transaksi"}</button></div>
    </form>}
    <section className="payment-history cash-ledger"><div className="section-heading"><div><p className="eyebrow">BUKU KAS</p><h3>Riwayat transaksi</h3></div><span className="small-note">{visible.length} transaksi</span></div>
      {loading ? <div className="empty-state">Memuat buku kas…</div> : !visible.length ? <div className="empty-state">Belum ada transaksi pada periode ini.</div> : visible.map((x) => <div className="cash-row" key={x.id}><div><strong>{x.deskripsi}</strong><small>{dateLabel(x.tanggal_transaksi)} · {x.kantong_dana ?? "Kantong belum tercatat"} · {x.kanal === "bank" ? "Bank" : "Tunai"} · {x.kategori ?? "Tanpa kategori"} · {x.nama_pencatat ?? "Pengurus"}</small></div><b className={x.arah === "income" ? "cash-income" : "cash-expense"}>{x.arah === "income" ? "+" : "−"}{money(Number(x.nominal))}</b></div>)}
    </section><p className="small-note">Transaksi pembayaran iuran yang berhasil dibukukan akan masuk otomatis ke rekening sesuai kantong dana iuran.</p>
  </section>;
}
