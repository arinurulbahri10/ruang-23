import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Tx = { id: string; tanggal_transaksi: string; arah: "income" | "expense"; nominal: number; deskripsi: string; source_type: string | null; source_id: string | null; kanal: string | null };
type Opening = { id: string; tanggal_efektif: string; nominal_delta: number; alasan: string };
type Reversal = { id: string; target_type: string; target_id: string; reason: string; status: string; requested_at: string; requested_by: string | null; review_note: string | null };
type Candidate = { id: string; target_type: "payment" | "transaction" | "transfer" | "opening_balance"; label: string; date: string; amount: number; direction: string };
const canRequest = (role: string | null) => role === "super_admin" || role === "bendahara";
const canReview = (role: string | null) => role === "super_admin" || role === "ketua_rt";
const money = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
const statusLabel = (s: string) => ({ pending_approval: "Menunggu persetujuan", rejected: "Ditolak", applied: "Sudah dibalik" } as Record<string, string>)[s] ?? s;
const targetLabel = (s: string) => ({ payment: "Pembayaran iuran", transaction: "Transaksi manual", transfer: "Transfer rekening", opening_balance: "Saldo awal" } as Record<string, string>)[s] ?? s;

export default function FinancialReversalManager({ role, onChanged }: { role: string | null; onChanged: () => void }) {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [reversals, setReversals] = useState<Reversal[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!supabase) return;
    setError("");
    const [txResult, revResult, openingResult] = await Promise.all([
      supabase.from("v_buku_kas").select("id,tanggal_transaksi,arah,nominal,deskripsi,source_type,source_id,kanal").in("source_type", ["manual", "payment", "transfer"]).order("tanggal_transaksi", { ascending: false }).limit(100),
      supabase.from("financial_reversals").select("id,target_type,target_id,reason,status,requested_at,requested_by,review_note").order("requested_at", { ascending: false }).limit(100),
      supabase.from("saldo_awal_kas").select("id,tanggal_efektif,nominal_delta,alasan").eq("status", "approved").order("tanggal_efektif", { ascending: false }).limit(100),
    ]);
    if (txResult.error || revResult.error || openingResult.error) {
      setError("Data pembalikan belum dapat dimuat. Periksa izin Buku Kas.");
      return;
    }
    const revs = (revResult.data ?? []) as Reversal[];
    setReversals(revs);
    const seen = new Set<string>();
    const list: Candidate[] = [];
    for (const row of (txResult.data ?? []) as Tx[]) {
      if (!row.source_id || !["manual", "payment", "transfer"].includes(row.source_type ?? "")) continue;
      const type = row.source_type === "manual" ? "transaction" : row.source_type === "payment" ? "payment" : "transfer";
      const targetId = type === "transaction" ? row.id : row.source_id;
      const key = type + ":" + targetId;
      if (seen.has(key) || revs.some(r => r.target_type === type && r.target_id === targetId && ["pending_approval", "applied"].includes(r.status))) continue;
      seen.add(key);
      list.push({ id: targetId, target_type: type, label: row.deskripsi, date: row.tanggal_transaksi, amount: Number(row.nominal), direction: row.arah });
    }
    for (const opening of (openingResult.data ?? []) as Opening[]) {
      const key = "opening_balance:" + opening.id;
      if (seen.has(key) || revs.some(r => r.target_type === "opening_balance" && r.target_id === opening.id && ["pending_approval", "applied"].includes(r.status))) continue;
      seen.add(key);
      list.push({ id: opening.id, target_type: "opening_balance", label: "Saldo awal · " + opening.alasan, date: opening.tanggal_efektif, amount: Number(opening.nominal_delta), direction: "income" });
    }
    setCandidates(list);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function request(candidate: Candidate) {
    if (!supabase || !canRequest(role)) return;
    const reason = window.prompt("Tuliskan alasan pembalikan (minimal 5 karakter):");
    if (!reason || reason.trim().length < 5) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { error: rpcError } = await supabase.rpc("ajukan_pembalikan", { p_target_type: candidate.target_type, p_target_id: candidate.id, p_alasan: reason.trim(), p_request_id: crypto.randomUUID() });
      if (rpcError) throw rpcError;
      setNotice("Pengajuan pembalikan berhasil dikirim untuk persetujuan.");
      await load(); onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pengajuan pembalikan gagal.");
    } finally { setBusy(false); }
  }

  async function review(id: string, approve: boolean) {
    if (!supabase || !canReview(role)) return;
    const note = approve ? "" : (window.prompt("Alasan penolakan (minimal 5 karakter):") ?? "");
    if (!approve && note.trim().length < 5) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { error: rpcError } = await supabase.rpc("review_pembalikan", { p_reversal_id: id, p_approve: approve, p_catatan: note });
      if (rpcError) throw rpcError;
      setNotice(approve ? "Pembalikan disetujui dan diterapkan." : "Pengajuan pembalikan ditolak.");
      await load(); onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Persetujuan pembalikan gagal.");
    } finally { setBusy(false); }
  }

  return <section className="payment-history cash-ledger">
    <div className="section-heading"><div><p className="eyebrow">KOREKSI & KONTROL</p><h3>Pembatalan transaksi</h3></div><button className="text-button" type="button" onClick={() => void load()}>↻ Perbarui</button></div>
    <p className="small-note">Pembatalan tidak menghapus catatan asli. Sistem membuat transaksi pembalik dan menyimpan jejak persetujuan.</p>
    {error && <p className="alert error" role="alert">{error}</p>}{notice && <p className="alert success" role="status">{notice}</p>}
    {canReview(role) && <><h3>Menunggu persetujuan</h3>{reversals.filter(r => r.status === "pending_approval").length ? reversals.filter(r => r.status === "pending_approval").map(r => <div className="cash-row" key={r.id}><div><strong>{targetLabel(r.target_type)} · {r.reason}</strong><small>Diajukan {new Date(r.requested_at).toLocaleString("id-ID")}</small></div><div className="form-actions"><button className="primary-button" type="button" disabled={busy} onClick={() => void review(r.id, true)}>Setujui</button><button className="secondary-button" type="button" disabled={busy} onClick={() => void review(r.id, false)}>Tolak</button></div></div>) : <p className="empty-state">Tidak ada pengajuan pembalikan yang menunggu.</p>}</>}
    {canRequest(role) && <><h3>Transaksi yang dapat diajukan</h3>{candidates.length ? candidates.map(c => <div className="cash-row" key={c.target_type + ":" + c.id}><div><strong>{c.label}</strong><small>{c.date} · {targetLabel(c.target_type)} · {c.direction === "income" ? "Pemasukan" : "Pengeluaran"} · {money(c.amount)}</small></div><button className="secondary-button" type="button" disabled={busy} onClick={() => void request(c)}>Ajukan pembalikan</button></div>) : <p className="empty-state">Belum ada transaksi yang dapat diajukan untuk pembalikan.</p>}</>}
    <h3>Riwayat pembalikan</h3>
    {reversals.length ? reversals.map(r => <div className="cash-row" key={r.id}><div><strong>{targetLabel(r.target_type)} · {r.reason}</strong><small>{new Date(r.requested_at).toLocaleString("id-ID")} · {r.review_note || "Tidak ada catatan peninjauan"}</small></div><span className="small-note">{statusLabel(r.status)}</span></div>) : <p className="empty-state">Belum ada riwayat pembalikan.</p>}
  </section>;
}
