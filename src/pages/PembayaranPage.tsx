import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";

type BillSummary = { tagihan_iuran_id: string; periode_iuran_id: string; keluarga_id: string; nominal_awal: number; total_dibayar: number; sisa_tagihan: number; jatuh_tempo: string; status_tagihan: string };
type Family = { id: string; kepala_keluarga: string; blok: string; nomor_rumah: number };
type Period = { id: string; nama_periode: string; jenis_iuran: { nama: string; kantong_dana_id: string | null } | null };
type Account = { id: string; nama_tampilan: string; kantong_dana_id: string };
type Payment = { id: string; nomor_kwitansi: string; tanggal_bayar: string; nominal: number; catatan: string | null; pembayaran_iuran_alokasi?: { tagihan_iuran: { keluarga: { kepala_keluarga: string; blok: string; nomor_rumah: number } | null } | null }[] };
const canRecordRole = (role: string | null) => ["super_admin", "ketua_rt", "bendahara"].includes(role ?? "");
const money = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-"); };
const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value + "T00:00:00"));


export default function PembayaranPage({ userId, role, onBack }: { userId: string; role: string | null; onBack: () => void; onSignOut: () => void }) {
  const { can_view: canView, can_add: canAdd, permissionLoading } = useModulePermission("pembayaran", userId, role === "super_admin");
  const [bills, setBills] = useState<BillSummary[]>([]);
  const [families, setFamilies] = useState<Family[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentSearch, setPaymentSearch] = useState("");
  const [paymentHasMore, setPaymentHasMore] = useState(false);
  const [paymentLoadingMore, setPaymentLoadingMore] = useState(false);
  const [selectedBill, setSelectedBill] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(today());
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); setError("Koneksi Supabase belum tersedia. Periksa konfigurasi aplikasi."); return; }
    setLoading(true); setError("");
    try {
      const [billResult, familyResult, periodResult, accountResult, paymentResult] = await Promise.all([
      supabase.from("v_ringkasan_tagihan").select("tagihan_iuran_id,periode_iuran_id,keluarga_id,nominal_awal,total_dibayar,sisa_tagihan,jatuh_tempo,status_tagihan").gt("sisa_tagihan", 0),
      supabase.from("keluarga").select("id,kepala_keluarga,blok,nomor_rumah"),
      supabase.from("periode_iuran").select("id,nama_periode,jenis_iuran(nama,kantong_dana_id)"),
      supabase.from("akun_kas").select("id,nama_tampilan,kantong_dana_id").eq("is_active", true).eq("kanal", "tunai"),
      supabase.from("pembayaran_iuran").select("id,nomor_kwitansi,tanggal_bayar,nominal,catatan,pembayaran_iuran_alokasi!pembayaran_iuran_alokasi_pembayaran_iuran_id_fkey(tagihan_iuran!pembayaran_iuran_alokasi_tagihan_iuran_id_fkey(keluarga(kepala_keluarga,blok,nomor_rumah)))").eq("status", "posted").order("created_at", { ascending: false }).range(0, 49),
    ]);
      const failed = billResult.error || familyResult.error || periodResult.error || accountResult.error || paymentResult.error;
      if (failed) {
        setBills([]); setFamilies([]); setPeriods([]); setAccounts([]); setPayments([]); setPaymentHasMore(false);
        setError("Data pembayaran belum dapat dimuat. Periksa koneksi dan hak akses.");
      } else {
        setBills((billResult.data ?? []) as BillSummary[]);
        setFamilies((familyResult.data ?? []) as Family[]);
        setPeriods((periodResult.data ?? []) as unknown as Period[]);
        setAccounts((accountResult.data ?? []) as Account[]);
        setPayments((paymentResult.data ?? []) as Payment[]);
        setPaymentHasMore((paymentResult.data ?? []).length === 50);
      }
    } catch {
      setBills([]); setFamilies([]); setPeriods([]); setAccounts([]); setPayments([]); setPaymentHasMore(false);
      setError("Koneksi terputus saat memuat pembayaran. Silakan perbarui halaman.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (!permissionLoading && canView) void load(); }, [load, permissionLoading, canView]);
  async function loadMorePayments() {
    if (!supabase || paymentLoadingMore || !paymentHasMore) return;
    setPaymentLoadingMore(true);
    try {
      const { data, error: queryError } = await supabase
        .from("pembayaran_iuran")
        .select("id,nomor_kwitansi,tanggal_bayar,nominal,catatan,pembayaran_iuran_alokasi!pembayaran_iuran_alokasi_pembayaran_iuran_id_fkey(tagihan_iuran!pembayaran_iuran_alokasi_tagihan_iuran_id_fkey(keluarga(kepala_keluarga,blok,nomor_rumah)))")
        .eq("status", "posted")
        .order("created_at", { ascending: false })
        .range(payments.length, payments.length + 49);
      if (queryError) {
        setError("Riwayat berikutnya belum dapat dimuat. Silakan coba lagi.");
      } else {
        const next = (data ?? []) as Payment[];
        setPayments((current) => [...current, ...next]);
        setPaymentHasMore(next.length === 50);
      }
    } catch {
      setError("Koneksi terputus saat memuat riwayat pembayaran.");
    } finally {
      setPaymentLoadingMore(false);
    }
  }

  const visiblePayments = payments.filter((payment) => {
    const q = paymentSearch.trim().toLocaleLowerCase("id");
    return !q || [payment.nomor_kwitansi, payment.tanggal_bayar, payment.catatan ?? "", ...(payment.pembayaran_iuran_alokasi ?? []).flatMap((allocation) => { const family = allocation.tagihan_iuran?.keluarga; return family ? [family.kepala_keluarga, family.blok, String(family.nomor_rumah)] : []; })]
      .some((value) => value.toLocaleLowerCase("id").includes(q));
  });

  const familyMap = useMemo(() => new Map(families.map((item) => [item.id, item])), [families]);
  const periodMap = useMemo(() => new Map(periods.map((item) => [item.id, item])), [periods]);
  const selected = bills.find((item) => item.tagihan_iuran_id === selectedBill) ?? null;
  const selectedFamily = selected ? familyMap.get(selected.keluarga_id) : null;
  const selectedPeriod = selected ? periodMap.get(selected.periode_iuran_id) : null;
  const selectedAccount = accounts.find((account) => account.kantong_dana_id === selectedPeriod?.jenis_iuran?.kantong_dana_id) ?? null;
  const filteredBills = bills.filter((bill) => {
    const family = familyMap.get(bill.keluarga_id);
    const period = periodMap.get(bill.periode_iuran_id);
    const q = search.trim().toLocaleLowerCase("id");
    return !q || [family?.kepala_keluarga ?? "", family?.blok ?? "", String(family?.nomor_rumah ?? ""), period?.nama_periode ?? ""].some((value) => value.toLocaleLowerCase("id").includes(q));
  });

  async function submitPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !canAdd || !canRecordRole(role) || !selected) return;
    const nominal = Number(amount);
    if (!paymentDate || !Number.isSafeInteger(nominal) || nominal <= 0 || nominal > Number(selected.sisa_tagihan)) {
      setError("Nominal harus berupa angka positif dan tidak melebihi sisa tagihan.");
      return;
    }
    if (!selectedAccount) { setError("Akun kas tunai belum tersedia untuk mencatat pembayaran. Hubungi Super Admin."); return; }
    setSaving(true); setError(""); setNotice("");
    try {
      const { data, error: rpcError } = await supabase.rpc("catat_pembayaran_iuran", {
        p_tanggal_bayar: paymentDate,
        p_metode: "tunai",
        p_akun_kas_id: selectedAccount.id,
        p_nominal: nominal,
        p_alokasi: [{ tagihan_iuran_id: selected.tagihan_iuran_id, nominal }],
        p_request_id: crypto.randomUUID(),
        p_catatan: note.trim() || undefined,
      });
      if (rpcError) setError(rpcError.message || "Pembayaran gagal dicatat.");
      else {
        setNotice("Pembayaran berhasil dicatat. Kwitansi telah dibuat: " + String(data));
        setSelectedBill(""); setAmount(""); setNote(""); setPaymentDate(today());
        await load();
      }
  
    } catch {
      setError("Koneksi terputus. Status pembayaran belum dapat dipastikan. Periksa riwayat pembayaran sebelum mencoba lagi.");
    } finally {
      setSaving(false);
    }
  }

  if (permissionLoading || !canView) return <section className="page-section"><div className="page-heading"><button className="back-button" type="button" onClick={onBack}>← Beranda</button><h2>Pembayaran</h2></div><p className={permissionLoading ? "muted" : "alert error"} role={permissionLoading ? "status" : "alert"}>{permissionLoading ? "Memeriksa hak akses…" : "Anda belum memiliki izin melihat modul Pembayaran."}</p></section>;

  return (
    <section className="page-section payment-redesign master-page-layout">
      <div className="payment-titlebar master-page-heading">
        <div className="payment-title-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="6" width="18" height="15" rx="2" />
            <path d="M3 10h18M7 6V4a1 1 0 0 1 1-1h11" />
            <path d="M16 15h2" />
          </svg>
        </div>
        <div className="payment-title-copy">
          <h2>Pembayaran</h2>
          <p>Catat dan pantau pembayaran iuran warga.</p>
        </div>
      </div>
      <div className="family-summary payment-summary">
        <div className="payment-summary-card payment-summary-bills">
          <svg className="payment-summary-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></svg>
          <strong>{bills.length}</strong>
          <span>Tagihan tersisa</span>
        </div>
        <div className="payment-summary-card payment-summary-arrears">
          <svg className="payment-summary-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18v13H3z" /><path d="M3 7V5a2 2 0 0 1 2-2h14M3 11h18M16 15h2" /></svg>
          <strong>{money(bills.reduce((sum, item) => sum + Number(item.sisa_tagihan), 0))}</strong>
          <span>Total tunggakan</span>
        </div>
        <div className="payment-summary-card payment-summary-transactions">
          <svg className="payment-summary-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></svg>
          <strong>{payments.length}</strong>
          <span>Transaksi terbaru</span>
        </div>
      </div>
      {!permissionLoading && !canView && <p className="alert error" role="alert">Anda belum memiliki izin melihat modul Pembayaran.</p>}{error && <p className="alert error" role="alert">{error}</p>}
      {notice && <p className="alert success" role="status">{notice}</p>}

      <section className="period-detail payment-panel">
        <div className="payment-form-heading">
          <div className="payment-form-title">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M7 8h10M7 12h6M7 16h4"/></svg>
            <h3>Catat Pembayaran Iuran</h3>
          </div>
          <span className="small-note">Bendahara / Ketua RT / Super Admin</span>
        </div>
        {!canAdd || !canRecordRole(role) ? <p className="muted">Akun Anda hanya dapat melihat riwayat pembayaran. Pencatatan dilakukan oleh Bendahara, Ketua RT, atau Super Admin.</p> : (
          <form className="payment-form" onSubmit={submitPayment}>
            <label className="payment-field"><span className="payment-field-label"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v5h5M8 12h8M8 16h8"/></svg>Pilih tagihan</span><select value={selectedBill} onChange={(e) => { setSelectedBill(e.target.value); setAmount(""); }} required><option value="">Pilih tagihan warga</option>{filteredBills.map((bill) => { const family = familyMap.get(bill.keluarga_id); const period = periodMap.get(bill.periode_iuran_id); return <option key={bill.tagihan_iuran_id} value={bill.tagihan_iuran_id}>{family?.kepala_keluarga ?? "Keluarga"} · {period?.nama_periode ?? "Periode"} · Sisa {money(Number(bill.sisa_tagihan))}</option>; })}</select></label>
            <label className="payment-search-wrap"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input className="recipient-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Saring nama, blok, nomor rumah, periode…" aria-label="Cari tagihan" /></label>
            {selected && <div className="payment-selected"><strong>{selectedFamily?.kepala_keluarga ?? "Keluarga"}</strong><span>Blok {selectedFamily?.blok ?? "-"} · No. {selectedFamily?.nomor_rumah ?? "-"}</span><span>{selectedPeriod?.nama_periode ?? "Periode"} · {selectedPeriod?.jenis_iuran?.nama ?? "Iuran"}</span><div><small>Tagihan awal</small><b>{money(Number(selected.nominal_awal))}</b><small>Sudah dibayar</small><b>{money(Number(selected.total_dibayar))}</b><small>Sisa tagihan</small><b className="payment-remaining">{money(Number(selected.sisa_tagihan))}</b></div></div>}
            <div className="form-grid">
              <label><span className="payment-field-label"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>Tanggal pembayaran</span><input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} required /></label>
              <label><span className="payment-field-label"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/></svg>Nominal diterima (Rp)</span><input type="number" min="1" max={selected ? Number(selected.sisa_tagihan) : undefined} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Masukkan nominal" required /></label>
              <label className="full-field"><span className="payment-field-label"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M16 14h2"/></svg>Akun kas</span><select value={selectedAccount?.id ?? ""} disabled required><option value="">{selectedAccount ? "Kas Tunai" : (selected ? "Akun kas tunai belum tersedia" : "Pilih tagihan terlebih dahulu")}</option></select></label>
              <label className="full-field"><span className="payment-field-label"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h16v18H4z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>Catatan (opsional)</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Keterangan tambahan" /></label>
            </div>
            <div className="form-actions"><button className="primary-button" type="submit" disabled={saving || !selected || !selectedAccount}>{saving ? "Menyimpan…" : "Simpan pembayaran"}</button></div>
          </form>
        )}
        <p className="small-note">Pembayaran hanya menggunakan tunai pada tahap awal. QRIS belum diaktifkan. Nominal tidak boleh melebihi sisa tagihan.</p>
      </section>

      <section className="payment-history">
        <div className="section-heading"><div><p className="eyebrow">RIWAYAT</p><h3>Riwayat pembayaran</h3></div><span className="small-note">{payments.length} transaksi dimuat</span></div>
        <input className="recipient-search" value={paymentSearch} onChange={(e) => setPaymentSearch(e.target.value)} placeholder="Cari kwitansi, nama kepala keluarga, blok, nomor rumah, tanggal, atau catatan…" aria-label="Cari riwayat pembayaran" />
        {loading ? <div className="empty-state">Memuat pembayaran…</div> : visiblePayments.length === 0 ? <div className="empty-state">{payments.length === 0 ? "Belum ada pembayaran tercatat." : "Tidak ada transaksi yang cocok dengan pencarian."}</div> : visiblePayments.map((payment) => <div className="payment-history-row" key={payment.id}><div><strong>{payment.nomor_kwitansi}</strong><small>{[...new Set((payment.pembayaran_iuran_alokasi ?? []).map((allocation) => allocation.tagihan_iuran?.keluarga?.kepala_keluarga).filter(Boolean))].join(", ") || "Nama keluarga tidak tersedia"} · {dateLabel(payment.tanggal_bayar)}{payment.catatan ? " · " + payment.catatan : ""}</small></div><b>{money(Number(payment.nominal))}</b></div>)}
        {!loading && paymentHasMore && <div className="form-actions"><button className="secondary-button" type="button" onClick={loadMorePayments} disabled={paymentLoadingMore}>{paymentLoadingMore ? "Memuat…" : "Muat 50 transaksi berikutnya"}</button></div>}
      </section>
    </section>
  );
}
