import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Account = { id: string; nama_tampilan: string; kanal: "tunai" | "bank"; kantong_dana_id: string; is_active: boolean; pocket?: string; saldo_akhir?: number; is_initialized?: boolean };
type Pocket = { id: string; nama: string };
type Opening = { id: string; akun_kas_id: string; tanggal_efektif: string; nominal_delta: number; is_initial: boolean; status: string; alasan: string; account?: string };
type Transfer = { id: string; tanggal_transfer: string; akun_asal_id: string; akun_tujuan_id: string; nominal: number; deskripsi: string; status: string };
const canRequest = (role: string | null) => role === "super_admin" || role === "bendahara";
const canReview = (role: string | null) => role === "super_admin" || role === "ketua_rt";
const money = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

export default function CashAccountManager({ role, onChanged }: { role: string | null; onChanged: () => void }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [pending, setPending] = useState<Opening[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [transferDescription, setTransferDescription] = useState("");
  const [openingAccount, setOpeningAccount] = useState("");
  const [openingAmount, setOpeningAmount] = useState("");
  const [openingReason, setOpeningReason] = useState("");
  const [openingDate, setOpeningDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!supabase) return;
    setError("");
    const [accountResult, pocketResult, balanceResult, openingResult, transferResult] = await Promise.all([
      supabase.from("akun_kas").select("id,nama_tampilan,kanal,kantong_dana_id,is_active").order("nama_tampilan"),
      supabase.from("kantong_dana").select("id,nama").eq("is_active", true).order("kode"),
      supabase.from("v_saldo_akun_kas").select("akun_kas_id,saldo_akhir,is_initialized"),
      canReview(role) ? supabase.from("saldo_awal_kas").select("id,akun_kas_id,tanggal_efektif,nominal_delta,is_initial,status,alasan").eq("status", "pending_approval").order("created_at", { ascending: true }) : Promise.resolve({ data: [], error: null } as any),
      supabase.from("transfer_kas").select("id,tanggal_transfer,akun_asal_id,akun_tujuan_id,nominal,deskripsi,status").order("tanggal_transfer", { ascending: false }).limit(30),
    ]);
    if (accountResult.error || pocketResult.error || balanceResult.error || openingResult.error || transferResult.error) {
      setError("Rekening atau saldo belum dapat dimuat. Periksa izin akses akun.");
      return;
    }
    const balances = new Map((balanceResult.data ?? []).map((x: any) => [x.akun_kas_id, x]));
    const pockets = new Map((pocketResult.data ?? []).map((x: Pocket) => [x.id, x.nama]));
    const merged = (accountResult.data ?? []).map((a: any) => {
      const b: any = balances.get(a.id);
      return { ...a, pocket: pockets.get(a.kantong_dana_id) ?? "Kantong tidak aktif", saldo_akhir: Number(b?.saldo_akhir ?? 0), is_initialized: Boolean(b?.is_initialized) } as Account;
    });
    setAccounts(merged);
    setPending((openingResult.data ?? []).map((o: any) => ({ ...o, account: merged.find(a => a.id === o.akun_kas_id)?.nama_tampilan })));
    setTransfers((transferResult.data ?? []) as Transfer[]);
    const preferredSource = merged.find(a => a.id === source && a.is_active) ?? merged.find(a => a.is_active);
    if (!source && preferredSource) setSource(preferredSource.id);
    const preferredTarget = merged.find(a => a.id === target && a.is_active && a.id !== preferredSource?.id && a.kantong_dana_id === preferredSource?.kantong_dana_id)
      ?? merged.find(a => a.is_active && a.id !== preferredSource?.id && a.kantong_dana_id === preferredSource?.kantong_dana_id);
    if (!target || !preferredTarget) setTarget(preferredTarget?.id ?? "");
    if (!openingAccount) setOpeningAccount(merged.find(a => a.is_active && !a.is_initialized)?.id ?? merged.find(a => a.is_active)?.id ?? "");
  }, [role, source, target, openingAccount]);

  useEffect(() => { void load(); }, [load]);

  const active = accounts.filter(a => a.is_active);
  const sourceAccount = active.find(a => a.id === source);
  const targetOptions = active.filter(a => a.id !== source && a.kantong_dana_id === sourceAccount?.kantong_dana_id);
  const openingSelected = active.find(a => a.id === openingAccount);
  const isInitial = !openingSelected?.is_initialized;

  async function submitOpening(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !canRequest(role)) return;
    const value = Number(openingAmount);
    if (!openingSelected || !Number.isSafeInteger(value) || (isInitial ? value < 0 : value === 0) || openingReason.trim().length < 5) {
      setError(isInitial ? "Saldo awal tidak boleh negatif. Isi nominal nol atau lebih dan alasan minimal 5 karakter." : "Penyesuaian harus berupa angka selain nol dan alasan minimal 5 karakter."); return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const { error: rpcError } = await supabase.rpc("ajukan_saldo_awal", {
        p_akun_kas_id: openingSelected.id, p_tanggal_efektif: openingDate,
        p_nominal_delta: value, p_is_initial: isInitial,
        p_alasan: openingReason.trim(), p_request_id: crypto.randomUUID(),
      });
      if (rpcError) throw rpcError;
      setNotice(isInitial && role === "super_admin"
        ? "Saldo awal berhasil ditetapkan langsung oleh Super Admin."
        : "Pengajuan saldo berhasil dikirim untuk persetujuan.");
      setOpeningAmount(""); setOpeningReason(""); await load(); onChanged();
    } catch (e) { setError(e instanceof Error ? e.message : "Pengajuan saldo gagal."); }
    finally { setBusy(false); }
  }

  async function reviewOpening(id: string, approve: boolean) {
    if (!supabase || !canReview(role)) return;
    const note = approve ? "" : (window.prompt("Alasan penolakan (minimal 5 karakter):") ?? "");
    if (!approve && note.trim().length < 5) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { error: rpcError } = await supabase.rpc("review_saldo_awal", { p_saldo_awal_id: id, p_approve: approve, p_catatan: note });
      if (rpcError) throw rpcError;
      setNotice(approve ? "Saldo awal disetujui." : "Pengajuan saldo ditolak.");
      await load(); onChanged();
    } catch (e) { setError(e instanceof Error ? e.message : "Persetujuan saldo gagal."); }
    finally { setBusy(false); }
  }

  async function submitTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !canRequest(role)) return;
    const value = Number(amount);
    if (!sourceAccount || !targetOptions.some(a => a.id === target) || !Number.isSafeInteger(value) || value <= 0 || value > Number(sourceAccount.saldo_akhir ?? 0) || transferDescription.trim().length < 3) {
      setError("Periksa rekening asal/tujuan, nominal (tidak melebihi saldo), dan keterangan."); return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const { error: rpcError } = await supabase.rpc("buat_transfer_kas", {
        p_tanggal: date, p_akun_asal: source, p_akun_tujuan: target,
        p_nominal: value, p_deskripsi: transferDescription.trim(), p_request_id: crypto.randomUUID(),
      });
      if (rpcError) throw rpcError;
      setNotice("Transfer antar-rekening berhasil dicatat.");
      setAmount(""); setTransferDescription(""); await load(); onChanged();
    } catch (e) { setError(e instanceof Error ? e.message : "Transfer gagal diproses."); }
    finally { setBusy(false); }
  }

  return <section className="payment-history cash-ledger">
    <div className="section-heading"><div><p className="eyebrow">REKENING & SALDO</p><h3>Rekening kas</h3></div><button className="text-button" type="button" onClick={() => void load()}>↻ Perbarui</button></div>
    {error && <p className="alert error" role="alert">{error}</p>}{notice && <p className="alert success" role="status">{notice}</p>}
    <div className="dashboard-metrics">{accounts.map(a => <div key={a.id}><span>{a.pocket} · {a.kanal === "bank" ? "Bank" : "Tunai"}</span><strong>{money(Number(a.saldo_akhir ?? 0))}</strong><small>{a.is_active ? (a.is_initialized ? "Saldo awal disahkan" : "Saldo awal belum disahkan") : "Tidak aktif"}</small></div>)}</div>
    {canRequest(role) && <div className="form-grid">
      <form className="family-form cash-form" onSubmit={submitOpening}>
        <h3>{isInitial ? (role === "super_admin" ? "Tetapkan saldo awal" : "Ajukan saldo awal") : "Ajukan penyesuaian saldo"}</h3>
        <label>Rekening<select value={openingAccount} onChange={e => setOpeningAccount(e.target.value)} required>{active.map(a => <option key={a.id} value={a.id}>{a.pocket} · {a.kanal.toUpperCase()}</option>)}</select></label>
        <label>Tanggal efektif<input type="date" value={openingDate} onChange={e => setOpeningDate(e.target.value)} required /></label>
        <label>{isInitial ? "Saldo awal (Rp)" : "Penyesuaian (+ tambah / − kurangi)"}<input type="number" min={isInitial ? "0" : undefined} step="1" value={openingAmount} onChange={e => setOpeningAmount(e.target.value)} required /></label>
        <label>{isInitial && role === "super_admin" ? "Keterangan penetapan" : "Alasan"}<input value={openingReason} onChange={e => setOpeningReason(e.target.value)} minLength={5} required placeholder="Jelaskan sumber atau alasan saldo" /></label>
        <button className="primary-button" type="submit" disabled={busy || !active.length}>{busy ? "Memproses…" : (isInitial && role === "super_admin" ? "Tetapkan saldo awal" : "Kirim pengajuan")}</button>
      </form>
      <form className="family-form cash-form" onSubmit={submitTransfer}>
        <h3>Transfer antar-rekening</h3>
        <label>Rekening asal<select value={source} onChange={e => { setSource(e.target.value); setTarget(""); }} required>{active.map(a => <option key={a.id} value={a.id}>{a.pocket} · {a.kanal.toUpperCase()} · {money(Number(a.saldo_akhir ?? 0))}</option>)}</select></label>
        <label>Rekening tujuan<select value={target} onChange={e => setTarget(e.target.value)} required><option value="">Pilih rekening tujuan</option>{targetOptions.map(a => <option key={a.id} value={a.id}>{a.pocket} · {a.kanal.toUpperCase()}</option>)}</select></label>
        <label>Tanggal transfer<input type="date" value={date} onChange={e => setDate(e.target.value)} required /></label>
        <label>Nominal (Rp)<input type="number" min="1" step="1" value={amount} onChange={e => setAmount(e.target.value)} required /></label>
        <label>Keterangan<input value={transferDescription} onChange={e => setTransferDescription(e.target.value)} minLength={3} required /></label>
        <button className="primary-button" type="submit" disabled={busy || !targetOptions.length}>{busy ? "Memproses…" : "Catat transfer"}</button>
        <p className="small-note">Transfer hanya antar-rekening pada kantong dana yang sama.</p>
      </form>
    </div>}
    {<><h3>Riwayat transfer antar-rekening</h3>{transfers.length ? transfers.map(t => <div className="cash-row" key={t.id}><div><strong>{money(Number(t.nominal))} · {t.status === "reversed" ? "Dibalik" : "Tercatat"}</strong><small>{t.tanggal_transfer} · {accounts.find(a => a.id === t.akun_asal_id)?.pocket ?? "Kantong asal"} ({accounts.find(a => a.id === t.akun_asal_id)?.kanal ?? "—"}) → {accounts.find(a => a.id === t.akun_tujuan_id)?.pocket ?? "Kantong tujuan"} ({accounts.find(a => a.id === t.akun_tujuan_id)?.kanal ?? "—"}) · {t.deskripsi}</small></div></div>) : <p className="empty-state">Belum ada transfer antar-rekening.</p>}</>}
    {canReview(role) && <><h3>Persetujuan saldo awal</h3>{pending.length ? pending.map(p => <div className="cash-row" key={p.id}><div><strong>{p.account ?? "Rekening kas"} · {money(Number(p.nominal_delta))}</strong><small>{p.is_initial ? "Saldo awal" : "Penyesuaian"} · {p.tanggal_efektif} · {p.alasan}</small></div><div className="form-actions"><button className="primary-button" type="button" disabled={busy} onClick={() => void reviewOpening(p.id, true)}>Setujui</button><button className="secondary-button" type="button" disabled={busy} onClick={() => void reviewOpening(p.id, false)}>Tolak</button></div></div>) : <p className="empty-state">Tidak ada pengajuan saldo yang menunggu persetujuan.</p>}</>}
  </section>;
}
