import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";

type DuesType = { id: string; kode: string; nama: string; tipe: "monthly" | "incidental"; kategori_kas_id: string; kantong_dana_id: string; is_active: boolean };
type CashAccount = { id: string; kantong_dana_id: string };
type Category = { id: string; nama: string };
type Household = { id: string; kepala_keluarga: string; blok: string; nomor_rumah: number; status: string; status_pendataan: string };
type Period = { id: string; jenis_iuran_id: string; nama_periode: string; tanggal_mulai: string; tanggal_akhir: string; jatuh_tempo: string; nominal: number; status: "draft" | "published" | "closed" | "cancelled"; catatan: string | null; jenis_iuran?: { nama: string } | null };
type PeriodForm = { jenis_iuran_id: string; nama_periode: string; tanggal_mulai: string; tanggal_akhir: string; jatuh_tempo: string; nominal: string; catatan: string };
type ContentView = "overview" | "tagihan" | "jenis-menu" | "jenis-create" | "jenis-list" | "periode-form";
const emptyForm: PeriodForm = { jenis_iuran_id: "", nama_periode: "", tanggal_mulai: "", tanggal_akhir: "", jatuh_tempo: "", nominal: "", catatan: "" };

type IuranData = { types: DuesType[]; categories: Category[]; cashAccounts: CashAccount[]; households: Household[]; periods: Period[] };
const iuranDataCache = new Map<string, IuranData>();
const draftRoles = ["super_admin", "ketua_rt", "bendahara", "admin_petugas"];
const publishRoles = ["super_admin", "ketua_rt", "bendahara"];

const money = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value + "T00:00:00"));
const statusLabel: Record<Period["status"], string> = { draft: "Draf", published: "Terbit", closed: "Ditutup", cancelled: "Dibatalkan" };

export default function IuranPage({ userId, role }: { userId: string; role: string | null; onBack: () => void; onSignOut: () => void }) {
  const { can_view: canView, can_add: canAdd, can_edit: canEdit, can_approve: canApprove, permissionLoading } = useModulePermission("iuran", userId, role === "super_admin");
  const cachedData = iuranDataCache.get(userId);
  const [types, setTypes] = useState<DuesType[]>(cachedData?.types ?? []);
  const [categories, setCategories] = useState<Category[]>(cachedData?.categories ?? []);
  const [cashAccounts, setCashAccounts] = useState<CashAccount[]>(cachedData?.cashAccounts ?? []);
  const [households, setHouseholds] = useState<Household[]>(cachedData?.households ?? []);
  const [periods, setPeriods] = useState<Period[]>(cachedData?.periods ?? []);
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);
  const [selectedHouseholds, setSelectedHouseholds] = useState<string[]>([]);
  const [form, setForm] = useState<PeriodForm>(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(!cachedData);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingType, setEditingType] = useState<string | null>(null);
  const [contentView, setContentView] = useState<ContentView>("tagihan");
  const [newTypeForm, setNewTypeForm] = useState({ kode: "", nama: "", tipe: "monthly" as "monthly" | "incidental", kategori_kas_id: "", kantong_dana_id: "" });
  const [typeForm, setTypeForm] = useState({ nama: "", tipe: "monthly" as "monthly" | "incidental", kategori_kas_id: "", is_active: true });
  const recipientRequest = useRef(0);

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); setError("Koneksi Supabase belum tersedia. Periksa konfigurasi aplikasi."); return; }
    const hasCachedData = iuranDataCache.has(userId);
    if (!hasCachedData) setLoading(true);
    setError("");
    try {
      const [typeResult, categoryResult, familyResult, periodResult, accountResult] = await Promise.all([
        supabase.from("jenis_iuran").select("id,kode,nama,tipe,kategori_kas_id,kantong_dana_id,is_active").order("nama"),
        supabase.from("kategori_kas").select("id,nama").eq("arah", "income").eq("is_active", true).order("nama"),
        supabase.from("keluarga").select("id,kepala_keluarga,blok,nomor_rumah,status,status_pendataan").eq("status", "active").eq("status_pendataan", "aktif").order("blok").order("nomor_rumah"),
        supabase.from("periode_iuran").select("id,jenis_iuran_id,nama_periode,tanggal_mulai,tanggal_akhir,jatuh_tempo,nominal,status,catatan,jenis_iuran(nama)").order("created_at", { ascending: false }),
        supabase.from("akun_kas").select("id,kantong_dana_id").eq("kanal", "tunai").eq("is_active", true),
      ]);
      const failed = typeResult.error || categoryResult.error || familyResult.error || periodResult.error || accountResult.error;
      if (failed) throw failed;
      const nextData: IuranData = {
        types: (typeResult.data ?? []) as DuesType[],
        categories: (categoryResult.data ?? []) as Category[],
        households: (familyResult.data ?? []) as Household[],
        periods: (periodResult.data ?? []) as Period[],
        cashAccounts: (accountResult.data ?? []) as CashAccount[],
      };
      iuranDataCache.set(userId, nextData);
      setTypes(nextData.types);
      setCategories(nextData.categories);
      setHouseholds(nextData.households);
      setPeriods(nextData.periods);
      setCashAccounts(nextData.cashAccounts);
    } catch {
      setError(hasCachedData
        ? "Pembaruan data gagal. Data terakhir yang berhasil dimuat tetap ditampilkan."
        : "Data Iuran belum dapat dimuat. Periksa koneksi dan hak akses pengurus, lalu coba perbarui.");
    } finally { setLoading(false); }
  }, [userId]);

  useEffect(() => {
    if (!permissionLoading && canView && !iuranDataCache.has(userId)) void load();
  }, [load, permissionLoading, canView, userId]);

  const activePeriod = periods.find((item) => item.id === selectedPeriod) ?? null;
  const activeTypes = types.filter((item) => item.is_active);
  const filteredHouseholds = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("id");
    if (!needle) return households;
    return households.filter((item) => [item.kepala_keluarga, item.blok, String(item.nomor_rumah)].some((v) => v.toLocaleLowerCase("id").includes(needle)));
  }, [households, search]);

  async function openPeriod(period: Period) {
    const requestId = ++recipientRequest.current;
    setSelectedPeriod(period.id);
    setSelectedHouseholds([]);
    setShowForm(false);
    setError("");
    setNotice("");
    if (!supabase) { setError("Koneksi Supabase belum tersedia."); return; }
    try {
      const { data, error: queryError } = await supabase.from("periode_iuran_penerima").select("keluarga_id").eq("periode_iuran_id", period.id);
      if (requestId !== recipientRequest.current) return;
      if (queryError) throw queryError;
      setSelectedHouseholds((data ?? []).map((row) => row.keluarga_id));
    } catch {
      if (requestId !== recipientRequest.current) return;
      setError("Daftar penerima periode belum dapat dimuat. Periksa koneksi dan hak akses, lalu coba lagi.");
      setSelectedHouseholds([]);
    }
  }

  function startCreate() {
    recipientRequest.current += 1;
    setSelectedPeriod(null);
    setSelectedHouseholds(households.map((item) => item.id));
    setForm({ ...emptyForm, jenis_iuran_id: activeTypes[0]?.id ?? "" });
    setShowForm(true);
    setError("");
    setNotice("");
  }

  function startEdit(period: Period) {
    if (period.status !== "draft") return;
    recipientRequest.current += 1;
    setSelectedPeriod(period.id);
    setForm({ jenis_iuran_id: period.jenis_iuran_id, nama_periode: period.nama_periode, tanggal_mulai: period.tanggal_mulai, tanggal_akhir: period.tanggal_akhir, jatuh_tempo: period.jatuh_tempo, nominal: String(period.nominal), catatan: period.catatan ?? "" });
    setShowForm(true);
    setContentView("periode-form");
    setError("");
  }

  function toggleHousehold(id: string, checked: boolean) {
    setSelectedHouseholds((current) => checked ? [...new Set([...current, id])] : current.filter((value) => value !== id));
  }

  function startEditType(item: DuesType) {
    setEditingType(item.id);
    setTypeForm({ nama: item.nama, tipe: item.tipe, kategori_kas_id: item.kategori_kas_id, is_active: item.is_active });
    setError("");
    setNotice("");
  }

  async function saveType(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !canEdit || !["super_admin", "bendahara"].includes(role ?? "") || !editingType) return;
    if (!typeForm.nama.trim() || !typeForm.kategori_kas_id) { setError("Nama jenis dan kategori kas wajib diisi."); return; }
    setSaving(true); setError(""); setNotice("");
    try {
      const { error: updateError } = await supabase.from("jenis_iuran").update({ nama: typeForm.nama.trim(), tipe: typeForm.tipe, kategori_kas_id: typeForm.kategori_kas_id, is_active: typeForm.is_active }).eq("id", editingType);
      if (updateError) setError(updateError.message || "Jenis iuran gagal diperbarui.");
      else { setNotice("Jenis iuran berhasil diperbarui."); setEditingType(null); await load(); }
    } catch {
      setError("Koneksi terputus. Perubahan jenis iuran belum dapat dipastikan tersimpan.");
    } finally { setSaving(false); }
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !draftRoles.includes(role ?? "") || !(selectedPeriod ? canEdit : canAdd)) return;
    const amount = Number(form.nominal);
    if (!form.jenis_iuran_id || !form.nama_periode.trim() || !form.tanggal_mulai || !form.tanggal_akhir || !form.jatuh_tempo || !Number.isSafeInteger(amount) || amount <= 0) {
      setError("Lengkapi jenis, nama periode, rentang tanggal, jatuh tempo, dan nominal yang valid.");
      return;
    }
    if (form.tanggal_akhir < form.tanggal_mulai || form.jatuh_tempo < form.tanggal_mulai) {
      setError("Tanggal akhir dan jatuh tempo tidak boleh lebih awal dari tanggal mulai.");
      return;
    }
    if (selectedHouseholds.length === 0) {
      setError("Pilih minimal satu keluarga penerima tagihan.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
    const payload = { jenis_iuran_id: form.jenis_iuran_id, nama_periode: form.nama_periode.trim(), tanggal_mulai: form.tanggal_mulai, tanggal_akhir: form.tanggal_akhir, jatuh_tempo: form.jatuh_tempo, nominal: amount, catatan: form.catatan.trim() || null };
    let periodId = selectedPeriod;
    if (periodId) {
      const { error: updateError } = await supabase.from("periode_iuran").update(payload).eq("id", periodId).eq("status", "draft");
      if (updateError) {
        setError("Perubahan draf gagal disimpan. Pastikan periode masih berstatus draf.");
        setSaving(false);
        return;
      }
    } else {
      const { data, error: insertError } = await supabase.from("periode_iuran").insert(payload).select("id").single();
      if (insertError || !data) {
        setError("Draf periode gagal dibuat. Periksa hak akses dan kemungkinan periode ganda.");
        setSaving(false);
        return;
      }
      periodId = data.id;
    }
    const { error: deleteError } = await supabase.from("periode_iuran_penerima").delete().eq("periode_iuran_id", periodId);
    if (deleteError) {
      setError("Draf tersimpan, tetapi daftar penerima lama belum dapat diperbarui. Muat ulang sebelum mencoba lagi.");
      setSaving(false);
      await load();
      return;
    }
    const rows = selectedHouseholds.map((keluarga_id) => ({ periode_iuran_id: periodId as string, keluarga_id }));
    const { error: recipientError } = await supabase.from("periode_iuran_penerima").insert(rows);
    if (recipientError) {
      setError("Draf tersimpan, tetapi daftar penerima gagal disimpan. Periksa kembali sebelum menerbitkan.");
      setSaving(false);
      await load();
      return;
    }
    setNotice("Draf periode dan daftar penerima berhasil disimpan.");
    setShowForm(false);
    setContentView("tagihan");
    setSelectedPeriod(periodId);
    await load();
    } catch {
      setError("Koneksi terputus. Draf atau daftar penerima mungkin sudah berubah. Muat ulang periode sebelum mengulangi.");
    } finally { setSaving(false); }
  }

  async function publishPeriod(period: Period) {
    if (!supabase || !publishRoles.includes(role ?? "") || !canApprove) return;
    const duesType = types.find((item) => item.id === period.jenis_iuran_id);
    if (!duesType?.is_active) { setError("Jenis iuran sudah tidak aktif. Aktifkan kembali sebelum menerbitkan tagihan."); return; }
    if (!categories.some((item) => item.id === duesType.kategori_kas_id)) { setError("Kategori kas pemasukan untuk jenis iuran ini tidak aktif atau tidak valid. Periksa pengaturan jenis iuran."); return; }
    if (!cashAccounts.some((account) => account.kantong_dana_id === duesType.kantong_dana_id)) { setError("Akun kas tunai aktif untuk jenis iuran ini belum tersedia. Periksa pengaturan akun kas sebelum menerbitkan tagihan."); return; }
    if (!window.confirm(`Terbitkan tagihan untuk periode “${period.nama_periode}” kepada ${selectedHouseholds.length} keluarga? Setelah diterbitkan, daftar penerima tidak dapat diubah melalui draf.`)) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { error: publishError } = await supabase.rpc("publish_periode_iuran", { p_periode_id: period.id });
      if (publishError) setError(publishError.message || "Periode gagal diterbitkan.");
      else {
        setNotice("Tagihan berhasil diterbitkan. Tagihan dibuat satu kali untuk setiap keluarga penerima.");
        setSelectedPeriod(null);
        setSelectedHouseholds([]);
        await load();
      }
    } catch {
      setError("Koneksi terputus. Status penerbitan belum dapat dipastikan. Muat ulang periode sebelum mencoba lagi.");
    } finally { setSaving(false); }
  }

  async function closePeriod(period: Period) {
    if (!supabase || !publishRoles.includes(role ?? "") || !canApprove) return;
    if (!window.confirm(`Tutup periode “${period.nama_periode}”? Pastikan seluruh proses penagihan periode ini sudah selesai.`)) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const { error: closeError } = await supabase.rpc("tutup_periode_iuran", { p_periode_id: period.id });
      if (closeError) setError(closeError.message || "Periode gagal ditutup.");
      else { setNotice("Periode berhasil ditutup."); setSelectedPeriod(null); await load(); }
    } catch {
      setError("Koneksi terputus. Status penutupan periode belum dapat dipastikan. Muat ulang sebelum mengulangi.");
    } finally { setSaving(false); }
  }

  const typeName = (id: string) => types.find((item) => item.id === id)?.nama ?? "Jenis iuran";
  const categoryName = (id: string) => categories.find((item) => item.id === id)?.nama ?? "Kategori tidak ditemukan";

  if (permissionLoading || !canView) return <section className="page-section iuran-page-redesign master-page-layout"><div className="family-titlebar iuran-titlebar master-page-heading"><div className="family-title-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 1 4 16.5z"/><path d="M4 6h13M8 10h8M8 13h6M4 19v-2.5A2.5 2.5 0 0 1 6.5 14H20"/></svg></div><div className="family-title-copy"><h2>Iuran</h2><p>Kelola jenis iuran, periode penagihan, dan keluarga penerima.</p></div></div><p className={permissionLoading ? "muted" : "alert error"} role={permissionLoading ? "status" : "alert"}>{permissionLoading ? "Memeriksa hak akses…" : "Anda belum memiliki izin melihat modul Iuran."}</p></section>;

  return (
    <section className="page-section iuran-page-redesign master-page-layout">
      <div className="family-titlebar iuran-titlebar master-page-heading">
        <div className="family-title-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 1 4 16.5z"/><path d="M4 6h13M8 10h8M8 13h6M4 19v-2.5A2.5 2.5 0 0 1 6.5 14H20"/></svg></div>
        <div className="family-title-copy"><h2>Iuran</h2><p>Kelola jenis iuran, periode penagihan, dan keluarga penerima.</p></div>
        <button className="iuran-refresh-button" type="button" onClick={() => void load()} disabled={loading} aria-label={loading ? "Sedang memperbarui data" : "Perbarui data"} title={loading ? "Sedang memperbarui data" : "Perbarui data"}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2"/></svg>
        </button>
      </div>
      <div className="family-summary iuran-summary">
        <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg><strong>{activeTypes.length}</strong><span>Jenis aktif</span></div>
        <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5 9.5 17 19 7.5"/></svg><strong>{periods.filter((p) => p.status === "published").length}</strong><span>Terbit</span></div>
        <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 3h8l4 4v14H5V3z"/><path d="M14 3v5h5M8 13h8M8 17h5"/></svg><strong>{periods.filter((p) => p.status === "draft").length}</strong><span>Draf</span></div>
        <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg><strong>{households.length}</strong><span>Keluarga aktif</span></div>
      </div>

      {!permissionLoading && !canView && <p className="alert error" role="alert">Anda belum memiliki izin melihat modul Iuran.</p>}{error && <p className="alert error" role="alert">{error}</p>}
      {notice && <p className="alert success" role="status">{notice}</p>}

      <div className="iuran-action-grid" aria-label="Aksi iuran">
        <button type="button" className={`iuran-action-button ${contentView === "tagihan" ? "is-active" : ""}`} aria-pressed={contentView === "tagihan"} onClick={() => { setContentView("tagihan"); setShowForm(false); setEditingType(null); }}>
          <IuranActionIcon name="receipt" active={contentView === "tagihan"} /><span>Tagihan Iuran</span>
        </button>
        <button type="button" className={`iuran-action-button ${contentView.startsWith("jenis-") ? "is-active" : ""}`} aria-pressed={contentView.startsWith("jenis-")} onClick={() => { setContentView("jenis-menu"); setShowForm(false); setEditingType(null); }}>
          <IuranActionIcon name="layers" active={contentView.startsWith("jenis-")} /><span>Jenis Iuran</span>
        </button>
        <button type="button" className={`iuran-action-button ${contentView === "periode-form" ? "is-active" : ""}`} aria-pressed={contentView === "periode-form"} onClick={() => { startCreate(); setContentView("periode-form"); }} disabled={!canAdd || !draftRoles.includes(role ?? "") || activeTypes.length === 0}>
          <IuranActionIcon name="calendar" active={contentView === "periode-form"} /><span>Buat Periode</span>
        </button>
      </div>

      {contentView === "overview" && <>
      <section id="iuran-periods" className="iuran-content-panel iuran-periods-panel">
        <div className="iuran-content-heading">
          <div className="iuran-heading-title">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h3M8 17h7"/></svg>
            <h3>Periode / Jenis Iuran Terbit</h3>
          </div>
          <span>{periods.filter((p) => p.status === "published").length} Terbit</span>
        </div>

      {!loading && activeTypes.length === 0 && <p className="alert error">Belum ada jenis iuran aktif. Aktifkan jenis iuran terlebih dahulu.</p> }
      {loading ? <div className="empty-state">Memuat data iuran…</div> : periods.length === 0 ? <div className="empty-state">Belum ada periode iuran. Buat draf periode pertama untuk memulai.</div> : (
        <div className="period-list">{periods.map((period) => (
          <button key={period.id} className={`period-card ${selectedPeriod === period.id ? "selected" : ""}`} type="button" onClick={() => void openPeriod(period)}>
            <span className={`period-status status-${period.status}`}>{statusLabel[period.status]}</span>
            <strong>{period.nama_periode}</strong><span>{typeName(period.jenis_iuran_id)} · {money(period.nominal)}</span>
            <small>{dateLabel(period.tanggal_mulai)} – {dateLabel(period.tanggal_akhir)} · Jatuh tempo {dateLabel(period.jatuh_tempo)}</small>
          </button>
        ))}</div>
      )}
      </section>

      <section className="iuran-content-panel iuran-residents-panel">
        <div className="iuran-content-heading">
          <div className="iuran-heading-title">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6M23 11h-6"/></svg>
            <h3>Daftar Warga Tertagih</h3>
          </div>
          <span>{activePeriod ? selectedHouseholds.length + " KK" : "Belum dipilih"}</span>
        </div>
        <label className="iuran-period-picker">
          <span>Pilih Periode</span>
          <select value={selectedPeriod ?? ""} onChange={(event) => {
            const nextPeriod = periods.find((period) => period.id === event.target.value);
            if (nextPeriod) void openPeriod(nextPeriod);
            else {
              recipientRequest.current += 1;
              setSelectedPeriod(null);
              setSelectedHouseholds([]);
              setError("");
              setNotice("");
            }
          }}>
            <option value="">Pilih periode iuran</option>
            {periods.map((period) => <option key={period.id} value={period.id}>{period.nama_periode} · {typeName(period.jenis_iuran_id)} · {statusLabel[period.status]}</option>)}
          </select>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </label>
        <label className="iuran-resident-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama, blok, atau no. rumah..." aria-label="Cari warga tertagih" />
        </label>
        {!activePeriod ? <div className="iuran-resident-empty">Pilih periode iuran untuk melihat keluarga penerima tagihan.</div> : (
          <div className="iuran-resident-list">
            {households.filter((item) => selectedHouseholds.includes(item.id) && [item.kepala_keluarga, item.blok, String(item.nomor_rumah)].some((v) => v.toLocaleLowerCase("id").includes(search.trim().toLocaleLowerCase("id")))).map((item) => (
              <div className="iuran-resident-row" key={item.id}>
                <span className="iuran-resident-id">KK</span>
                <span className="iuran-resident-person"><strong>{item.kepala_keluarga}</strong><small>Blok {item.blok} / {item.nomor_rumah}</small></span>
                <strong className="iuran-resident-amount">{money(activePeriod.nominal)}</strong>
                <span className={activePeriod.status === "published" ? "iuran-resident-status published" : "iuran-resident-status draft"}>{activePeriod.status === "published" ? "Tagihan Terbit" : "Masih Draf"}</span>
              </div>
            ))}
            {households.filter((item) => selectedHouseholds.includes(item.id) && [item.kepala_keluarga, item.blok, String(item.nomor_rumah)].some((v) => v.toLocaleLowerCase("id").includes(search.trim().toLocaleLowerCase("id")))).length === 0 && <div className="iuran-resident-empty">Tidak ada keluarga yang cocok dengan pencarian.</div>}
          </div>
        )}
      </section>


      </>}
      {contentView === "tagihan" && <>
      <section id="iuran-periods" className="iuran-content-panel iuran-periods-panel">
        <div className="iuran-content-heading">
          <div className="iuran-heading-title">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h3M8 17h7"/></svg>
            <h3>Periode / Jenis Iuran Terbit</h3>
          </div>
        </div>

      {!loading && activeTypes.length === 0 && <p className="alert error">Belum ada jenis iuran aktif. Aktifkan jenis iuran terlebih dahulu.</p> }
      {loading ? <div className="empty-state">Memuat data iuran…</div> : periods.length === 0 ? <div className="empty-state">Belum ada periode iuran. Buat draf periode pertama untuk memulai.</div> : (
        <div className="period-list">{periods.map((period) => (
          <button key={period.id} className={`period-card ${selectedPeriod === period.id ? "selected" : ""}`} type="button" onClick={() => void openPeriod(period)}>
            <span className={`period-status status-${period.status}`}>{statusLabel[period.status]}</span>
            <strong>{period.nama_periode}</strong><span>{typeName(period.jenis_iuran_id)} · {money(period.nominal)}</span>
            <small>{dateLabel(period.tanggal_mulai)} – {dateLabel(period.tanggal_akhir)} · Jatuh tempo {dateLabel(period.jatuh_tempo)}</small>
          </button>
        ))}</div>
      )}
      </section>

      <section className="iuran-content-panel iuran-residents-panel">
        <div className="iuran-content-heading"><h3>Daftar Warga Tertagih</h3><span>{activePeriod ? selectedHouseholds.length + " KK" : "Pilih periode"}</span></div>
        <label className="iuran-resident-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama, blok, atau no. rumah..." aria-label="Cari warga tertagih" />
        </label>
        {!activePeriod ? <div className="iuran-resident-empty">Pilih periode iuran untuk melihat keluarga penerima tagihan.</div> : (
          <div className="iuran-resident-list">
            {households.filter((item) => selectedHouseholds.includes(item.id) && [item.kepala_keluarga, item.blok, String(item.nomor_rumah)].some((v) => v.toLocaleLowerCase("id").includes(search.trim().toLocaleLowerCase("id")))).map((item) => (
              <div className="iuran-resident-row" key={item.id}>
                <span className="iuran-resident-id">KK</span>
                <span className="iuran-resident-person"><strong>{item.kepala_keluarga}</strong><small>Blok {item.blok} / {item.nomor_rumah}</small></span>
                <strong className="iuran-resident-amount">{money(activePeriod.nominal)}</strong>
                <span className={activePeriod.status === "published" ? "iuran-resident-status published" : "iuran-resident-status draft"}>{activePeriod.status === "published" ? "Tagihan Terbit" : "Masih Draf"}</span>
              </div>
            ))}
            {households.filter((item) => selectedHouseholds.includes(item.id) && [item.kepala_keluarga, item.blok, String(item.nomor_rumah)].some((v) => v.toLocaleLowerCase("id").includes(search.trim().toLocaleLowerCase("id")))).length === 0 && <div className="iuran-resident-empty">Tidak ada keluarga yang cocok dengan pencarian.</div>}
          </div>
        )}
      </section>


      </>}
      {contentView === "jenis-menu" && <section className="iuran-content-panel iuran-submenu-panel">
        <div className="iuran-content-heading">
          <div className="iuran-heading-title">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></svg>
            <h3>Menu Jenis Iuran</h3>
          </div>
        </div>
        <div className="iuran-type-menu">
          <button type="button" onClick={() => { setNewTypeForm({ kode: "", nama: "", tipe: "monthly", kategori_kas_id: categories[0]?.id ?? "", kantong_dana_id: cashAccounts[0]?.kantong_dana_id ?? "" }); setContentView("jenis-create"); }}>
            <span className="iuran-menu-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span><span><strong>Buat Jenis Iuran</strong><small>Tambahkan jenis iuran baru</small></span><svg className="iuran-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
          </button>
          <button type="button" onClick={() => setContentView("jenis-list")}>
            <span className="iuran-menu-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg></span><span><strong>Daftar &amp; Pengaturan</strong><small>Lihat dan ubah jenis iuran</small></span><svg className="iuran-menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        </div>
      </section>}
      {contentView === "jenis-create" && <form className="family-form iuran-form" onSubmit={async (event) => {
        event.preventDefault();
        if (!supabase || !canAdd || !["super_admin", "bendahara"].includes(role ?? "")) return;
        if (!newTypeForm.kode.trim() || !newTypeForm.nama.trim() || !newTypeForm.kategori_kas_id || !newTypeForm.kantong_dana_id) { setError("Lengkapi seluruh data jenis iuran."); return; }
        setSaving(true); setError(""); setNotice("");
        try {
          const { error: insertError } = await supabase.from("jenis_iuran").insert({ kode: newTypeForm.kode.trim().toUpperCase(), nama: newTypeForm.nama.trim(), tipe: newTypeForm.tipe, kategori_kas_id: newTypeForm.kategori_kas_id, kantong_dana_id: newTypeForm.kantong_dana_id, is_active: true });
          if (insertError) setError(insertError.message || "Jenis iuran gagal dibuat.");
          else { setNotice("Jenis iuran berhasil dibuat."); setContentView("jenis-list"); await load(); }
        } catch { setError("Koneksi terputus. Status penyimpanan belum dapat dipastikan."); }
        finally { setSaving(false); }
      }}>
        <div className="section-heading iuran-subpage-heading"><div className="iuran-heading-title"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></svg><h3>Buat Jenis Iuran</h3></div></div>
        <div className="form-grid">
          <label>Kode<input value={newTypeForm.kode} onChange={(e) => setNewTypeForm({ ...newTypeForm, kode: e.target.value })} required /></label>
          <label>Nama jenis<input value={newTypeForm.nama} onChange={(e) => setNewTypeForm({ ...newTypeForm, nama: e.target.value })} required /></label>
          <label>Tipe<select value={newTypeForm.tipe} onChange={(e) => setNewTypeForm({ ...newTypeForm, tipe: e.target.value as "monthly" | "incidental" })}><option value="monthly">Bulanan</option><option value="incidental">Insidental</option></select></label>
          <label>Kategori kas<select value={newTypeForm.kategori_kas_id} onChange={(e) => setNewTypeForm({ ...newTypeForm, kategori_kas_id: e.target.value })} required><option value="">Pilih kategori kas</option>{categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.nama}</option>)}</select></label>
          <label className="full-field">Kantong dana<select value={newTypeForm.kantong_dana_id} onChange={(e) => setNewTypeForm({ ...newTypeForm, kantong_dana_id: e.target.value })} required><option value="">Pilih kantong dana</option>{[...new Set(cashAccounts.map((item) => item.kantong_dana_id))].map((id) => <option key={id} value={id}>{id}</option>)}</select></label>
        </div>
        <div className="form-actions"><button className="secondary-button" type="button" onClick={() => setContentView("jenis-menu")}>Batal</button><button className="primary-button" type="submit" disabled={saving}>{saving ? "Menyimpan…" : "Simpan jenis iuran"}</button></div>
      </form>}
      {contentView === "jenis-list" && <section id="iuran-types" className="period-detail dues-type-panel">
        <div className="iuran-content-heading">
          <div className="iuran-heading-title"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg><h3>Daftar &amp; Pengaturan Jenis Iuran</h3></div>
        </div>
<div className="dues-type-list">{types.map((item) => <div className="dues-type-row" key={item.id}><div><strong>{item.nama}</strong><small>{item.tipe === "monthly" ? "Bulanan" : "Insidental"} · {categoryName(item.kategori_kas_id)}</small></div><span className={item.is_active ? "type-active" : "type-inactive"}>{item.is_active ? "Aktif" : "Nonaktif"}</span>{canEdit && ["super_admin", "bendahara"].includes(role ?? "") && <button className="text-button" type="button" onClick={() => startEditType(item)}>Ubah</button>}</div>)}</div>
        {editingType && <form className="type-edit-form" onSubmit={saveType}><h4>Ubah jenis iuran</h4><label>Nama jenis<input value={typeForm.nama} onChange={(e) => setTypeForm({ ...typeForm, nama: e.target.value })} required /></label><div className="form-grid"><label>Tipe<select value={typeForm.tipe} onChange={(e) => setTypeForm({ ...typeForm, tipe: e.target.value as "monthly" | "incidental" })}><option value="monthly">Bulanan</option><option value="incidental">Insidental</option></select></label><label>Kategori kas<select value={typeForm.kategori_kas_id} onChange={(e) => setTypeForm({ ...typeForm, kategori_kas_id: e.target.value })} required>{categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.nama}</option>)}</select></label></div><label className="type-active-toggle"><input type="checkbox" checked={typeForm.is_active} onChange={(e) => setTypeForm({ ...typeForm, is_active: e.target.checked })} /> Jenis iuran aktif</label><div className="form-actions"><button className="secondary-button" type="button" onClick={() => setEditingType(null)}>Batal</button><button className="primary-button" type="submit" disabled={saving}>{saving ? "Menyimpan…" : "Simpan perubahan"}</button></div></form>}
      
      </section>}
      {contentView === "periode-form" && showForm && (
        <form className="family-form iuran-form iuran-period-form" onSubmit={handleSave}>
          <section className="iuran-period-details">
            <div className="iuran-form-section-heading">
              <div className="iuran-form-section-title">
                <span className="iuran-form-section-icon" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg></span>
                <h4>{selectedPeriod ? "Ubah Draf Periode" : "Buat Periode Baru"}</h4>
              </div>
            </div>
            <div className="form-grid">
              <label><span className="iuran-field-label"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></svg>Jenis Iuran</span><select value={form.jenis_iuran_id} onChange={(e) => setForm({ ...form, jenis_iuran_id: e.target.value })} required><option value="">Pilih jenis iuran</option>{activeTypes.map((item) => <option key={item.id} value={item.id}>{item.nama} · {item.tipe === "monthly" ? "Bulanan" : "Insidental"}</option>)}</select></label>
              <label><span className="iuran-field-label"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h9l5 5v13H5z"/><path d="M14 3v5h5M8 13h8M8 17h5"/></svg>Nama Periode</span><input value={form.nama_periode} onChange={(e) => setForm({ ...form, nama_periode: e.target.value })} placeholder="Contoh: Januari 2027" required /></label>
              <label><span className="iuran-field-label"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>Tanggal Mulai</span><input type="date" value={form.tanggal_mulai} onChange={(e) => setForm({ ...form, tanggal_mulai: e.target.value })} required /></label>
              <label><span className="iuran-field-label"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>Tanggal Akhir</span><input type="date" value={form.tanggal_akhir} onChange={(e) => setForm({ ...form, tanggal_akhir: e.target.value })} required /></label>
              <label><span className="iuran-field-label"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>Jatuh Tempo</span><input type="date" value={form.jatuh_tempo} onChange={(e) => setForm({ ...form, jatuh_tempo: e.target.value })} required /></label>
              <label><span className="iuran-field-label"><svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v5c0 1.7 3.6 3 8 3 1.2 0 2.4-.1 3.4-.4M4 11v5c0 1.7 3.6 3 8 3 1.5 0 2.9-.2 4-.6M20 10v8M17 13h6M17 16h6"/></svg>Nominal/Keluarga (Rp)</span><input type="number" min="1" step="1" value={form.nominal} onChange={(e) => setForm({ ...form, nominal: e.target.value })} placeholder="Contoh: 50.000" required /></label>
              <label className="full-field iuran-notes-field"><span className="iuran-field-label"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m16 4 4 4M4 20l4-.8L19 8a2.8 2.8 0 0 0-4-4L4 15z"/></svg>Catatan (Opsional)</span><textarea value={form.catatan} onChange={(e) => setForm({ ...form, catatan: e.target.value })} placeholder="Tulis catatan bila diperlukan..." rows={3} /></label>
            </div>
          </section>
          <section className="iuran-recipient-card">
            <div className="iuran-recipient-heading">
              <div className="iuran-recipient-heading-icon" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg></div>
              <div><h3>Pilih Keluarga Penerima</h3><p>{selectedHouseholds.length} dari {households.length} keluarga aktif dipilih.</p></div>
              <button className="iuran-select-results" type="button" onClick={() => setSelectedHouseholds(filteredHouseholds.map((item) => item.id))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>Pilih Hasil</button>
            </div>
            <label className="iuran-recipient-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama, blok, nomor rumah..." aria-label="Cari keluarga penerima" /></label>
            <div className="recipient-list iuran-period-recipient-list">{filteredHouseholds.map((item) => <label key={item.id} className="recipient-row iuran-period-recipient-row"><input type="checkbox" checked={selectedHouseholds.includes(item.id)} onChange={(e) => toggleHousehold(item.id, e.target.checked)} /><span className="iuran-recipient-person-icon" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg></span><span className="iuran-recipient-person"><strong>{item.kepala_keluarga}</strong><small>Blok {item.blok} · No. {item.nomor_rumah}</small></span></label>)}</div>
          </section>
          <div className="iuran-period-submit"><button className="primary-button" type="submit" disabled={saving}>{saving ? "Menyimpan…" : <><span className="iuran-save-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h12l4 4v14H3V3z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/></svg></span>Simpan Draf Periode</>}</button></div>
        </form>
      )}
      {(contentView === "overview" || contentView === "tagihan") && activePeriod && !showForm && (
        <section className="period-detail">
          <div className="section-heading"><div><p className="eyebrow">DETAIL PERIODE</p><h3>{activePeriod.nama_periode}</h3></div>{activePeriod.status === "draft" && canEdit && draftRoles.includes(role ?? "") && <button className="text-button" type="button" onClick={() => startEdit(activePeriod)}>Ubah draf</button>}</div>
          <div className="period-facts"><div><span>Jenis</span><strong>{typeName(activePeriod.jenis_iuran_id)}</strong></div><div><span>Nominal</span><strong>{money(activePeriod.nominal)}</strong></div><div><span>Penerima dipilih</span><strong>{selectedHouseholds.length} keluarga</strong></div><div><span>Kategori kas</span><strong>{categoryName(types.find((item) => item.id === activePeriod.jenis_iuran_id)?.kategori_kas_id ?? "")}</strong></div></div>
          {activePeriod.status === "draft" && canApprove && publishRoles.includes(role ?? "") && <button className="primary-button publish-button" type="button" disabled={saving || selectedHouseholds.length === 0} onClick={() => void publishPeriod(activePeriod)}>Terbitkan tagihan</button>}
          {activePeriod.status === "published" && canApprove && publishRoles.includes(role ?? "") && <button className="secondary-button publish-button" type="button" disabled={saving} onClick={() => void closePeriod(activePeriod)}>Tutup periode</button>}
        </section>
      )}
      <p className="small-note">Penerbitan tagihan dibatasi untuk Super Admin, Ketua RT, dan Bendahara. Setiap keluarga hanya memperoleh satu tagihan dalam satu periode. QRIS belum diaktifkan; pembayaran awal menggunakan tunai.</p>
    </section>
  );
}


function IuranActionIcon({ name, active }: { name: "receipt" | "layers" | "calendar"; active: boolean }) {
  if (active && name === "receipt") return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 2.5h12.2L21 6.3v15.2l-3-1.7-3 1.7-3-1.7-3 1.7-4-1.7V4a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="M8 8.5h8M8 12.5h8M8 16.5h5" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round"/></svg>;
  if (active && name === "layers") return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2.5 10 5.4-10 5.4L2 7.9l10-5.4Zm-8 9.2 8 4.3 8-4.3 2 1.1-10 5.4-10-5.4 2-1.1Zm0 5 8 4.3 8-4.3 2 1.1-10 5.4-10-5.4 2-1.1Z"/></svg>;
  if (active && name === "calendar") return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2" fill="currentColor"/><path d="M8 2v5M16 2v5M3 10h18M8 14h3M8 17h8" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round"/></svg>;
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "receipt") return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="M7 3h8l4 4v14H5V3z"/><path d="M14 3v5h5M8 13h8M8 17h5"/></svg>;
  if (name === "layers") return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M12 14v5M9.5 16.5h5"/></svg>;
}
