import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";

function FamilyTitleIcon() {
  return <span className="page-title-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/><circle cx="10" cy="7.5" r="3.5" stroke="currentColor" strokeWidth="1.7"/><path d="M16 4.5a3.5 3.5 0 0 1 0 6.8M17 15h1a3 3 0 0 1 3 3v2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg></span>;
}

type FamilyRow = {
  id: string;
  kepala_keluarga: string;
  blok: string;
  nomor_rumah: number;
  jumlah_anggota: number;
  status_hunian: "tetap" | "kontrak";
  status_pendataan: "aktif" | "pindah" | "nonaktif";
  no_hp: string | null;
  created_at: string;
};

type FamilyForm = {
  kepala_keluarga: string;
  blok: string;
  nomor_rumah: string;
  jumlah_anggota: string;
  status_hunian: "tetap" | "kontrak";
  status_pendataan: "aktif" | "pindah" | "nonaktif";
  no_hp: string;
};

const canManageRole = (role: string | null) => ["super_admin", "ketua_rt", "sekretaris", "admin_petugas"].includes(role ?? "");

const emptyForm: FamilyForm = {
  kepala_keluarga: "",
  blok: "",
  nomor_rumah: "",
  jumlah_anggota: "1",
  status_hunian: "tetap",
  status_pendataan: "aktif",
  no_hp: "",
};



export default function KeluargaPage({ userId, role, onBack, onSignOut }: { userId: string; role: string | null; onBack: () => void; onSignOut: () => void }) {
  const { can_view: canView, can_add: canAdd, can_edit: canEdit, permissionLoading } = useModulePermission("keluarga", userId, role === "super_admin");
  const [families, setFamilies] = useState<FamilyRow[]>([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<FamilyForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadFamilies = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      setError("Koneksi Supabase belum tersedia. Periksa konfigurasi aplikasi.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { data, error: queryError } = await supabase
        .from("keluarga")
        .select("id,kepala_keluarga,blok,nomor_rumah,jumlah_anggota,status_hunian,status_pendataan,no_hp,created_at")
        .order("blok", { ascending: true })
        .order("nomor_rumah", { ascending: true });

      if (queryError) throw queryError;
      setFamilies((data ?? []) as FamilyRow[]);
    } catch {
      setError("Data keluarga belum dapat dimuat. Periksa koneksi dan hak akses akun, lalu coba perbarui.");
      setFamilies([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (!permissionLoading && canView) void loadFamilies(); }, [loadFamilies, permissionLoading, canView]);

  const visibleFamilies = families.filter((family) => {
    const needle = search.trim().toLocaleLowerCase("id");
    if (!needle) return true;
    return [family.kepala_keluarga, family.blok, String(family.nomor_rumah)]
      .some((value) => value.toLocaleLowerCase("id").includes(needle));
  });

  function startCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setNotice("");
    setShowForm(true);
  }

  function startEdit(family: FamilyRow) {
    setEditingId(family.id);
    setForm({
      kepala_keluarga: family.kepala_keluarga,
      blok: family.blok,
      nomor_rumah: String(family.nomor_rumah),
      jumlah_anggota: String(family.jumlah_anggota),
      status_hunian: family.status_hunian,
      status_pendataan: family.status_pendataan,
      no_hp: family.no_hp ?? "",
    });
    setError("");
    setNotice("");
    setShowForm(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !canManageRole(role) || !(editingId ? canEdit : canAdd)) return;
    setSaving(true);
    setError("");
    setNotice("");

    const name = form.kepala_keluarga.trim();
    const block = form.blok.trim().toUpperCase();
    const houseNumber = Number(form.nomor_rumah);
    const memberCount = Number(form.jumlah_anggota);

    if (!name || !block || !Number.isInteger(houseNumber) || houseNumber <= 0 || !Number.isInteger(memberCount) || memberCount <= 0) {
      setError("Lengkapi nama kepala keluarga, blok, nomor rumah, dan jumlah anggota dengan benar.");
      setSaving(false);
      return;
    }

    try {
      const { data: sameHouseholds, error: duplicateError } = await supabase
        .from("keluarga")
        .select("id,kepala_keluarga,blok")
        .eq("nomor_rumah", houseNumber);
  
      if (duplicateError) {
        setError("Pemeriksaan data ganda gagal. Data belum disimpan.");
        return;
      }
      if ((sameHouseholds ?? []).some((row) =>
        row.id !== editingId &&
        row.kepala_keluarga.trim().toLocaleLowerCase("id") === name.toLocaleLowerCase("id") &&
        row.blok.trim().toUpperCase() === block
      )) {
        setError("Data dengan nama kepala keluarga, blok, dan nomor rumah yang sama sudah ada.");
        return;
      }
  
      const payload = {
        kepala_keluarga: name,
        blok: block,
        nomor_rumah: houseNumber,
        jumlah_anggota: memberCount,
        status_hunian: form.status_hunian,
        status_pendataan: form.status_pendataan,
        no_hp: form.no_hp.trim() || null,
      };
  
      const result = editingId
        ? await supabase.from("keluarga").update(payload).eq("id", editingId).select("id").maybeSingle()
        : await supabase.from("keluarga").insert(payload).select("id").single();
  
      if (result.error) {
        setError(result.error.code === "23505"
          ? "Data keluarga dengan nama, blok, dan nomor rumah tersebut sudah terdaftar."
          : "Data keluarga gagal disimpan. Periksa hak akses dan validasi database.");
        return;
      }
  
      if (!result.data?.id) {
        setError("Tidak ada data yang berubah. Periksa kembali hak akses akun.");
        return;
      }
  
      setNotice(editingId ? "Data keluarga berhasil diperbarui." : "Data keluarga berhasil ditambahkan.");
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);
      await loadFamilies();
  
    } catch {
      setError("Koneksi terputus. Data keluarga belum dapat dipastikan tersimpan. Muat ulang daftar sebelum mencoba lagi.");
    } finally {
      setSaving(false);
    }
  }

  if (permissionLoading || !canView) return <section className="page-section"><div className="page-heading"><div className="family-page-actions"><button className="back-button" type="button" onClick={onBack}>← Beranda</button></div><div className="page-title-row"><FamilyTitleIcon /><div><h2>Keluarga</h2><p className="muted">Kelola data kepala keluarga dan hunian.</p></div></div></div><p className={permissionLoading ? "muted" : "alert error"} role={permissionLoading ? "status" : "alert"}>{permissionLoading ? "Memeriksa hak akses…" : "Anda belum memiliki izin melihat modul Keluarga."}</p></section>;

  return (
    <section className="page-section">
      <div className="page-heading">
        <div className="family-page-actions"><button className="back-button" type="button" onClick={onBack}>← Beranda</button><button className="text-button" type="button" onClick={onSignOut}>Keluar</button></div>
        <div className="page-title-row"><FamilyTitleIcon /><div><p className="eyebrow">DATA WARGA</p><h2>Keluarga</h2><p className="muted">Kelola kepala keluarga dan data hunian RT 02 RW 03.</p></div></div>
      </div>

      <div className="family-summary">
        <div><strong>{families.length}</strong><span>Total keluarga</span></div>
        <div><strong>{families.filter((item) => item.status_hunian === "tetap" && item.status_pendataan === "aktif").length}</strong><span>Tetap</span></div>
        <div><strong>{families.filter((item) => item.status_hunian === "kontrak" && item.status_pendataan === "aktif").length}</strong><span>Kontrak</span></div>
        <div><strong>{families.filter((item) => item.status_pendataan === "pindah").length}</strong><span>Pindah</span></div>
        <div><strong>{families.filter((item) => item.status_pendataan === "nonaktif").length}</strong><span>Nonaktif</span></div>
      </div>

      <div className="family-toolbar">
        <input aria-label="Cari keluarga" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama, blok, nomor rumah…" />
        {canAdd && canManageRole(role) && <button className="primary-button" type="button" onClick={startCreate}>+ Tambah keluarga</button>}
      </div>

      {error && <p className="alert error" role="alert">{error}</p>}
      {notice && <p className="alert success" role="status">{notice}</p>}

      {showForm && (
        <form className="family-form" onSubmit={handleSubmit}>
          <div className="section-heading"><h3>{editingId ? "Ubah data keluarga" : "Tambah keluarga"}</h3><button className="text-button" type="button" onClick={() => setShowForm(false)}>Tutup</button></div>
          <div className="form-grid">
            <label>Nama kepala keluarga<input value={form.kepala_keluarga} onChange={(event) => setForm({ ...form, kepala_keluarga: event.target.value })} required /></label>
            <label>Blok<input value={form.blok} onChange={(event) => setForm({ ...form, blok: event.target.value })} placeholder="Contoh: A" required /></label>
            <label>Nomor rumah<input type="number" min="1" step="1" value={form.nomor_rumah} onChange={(event) => setForm({ ...form, nomor_rumah: event.target.value })} required /></label>
            <label>Jumlah anggota keluarga<input type="number" min="1" step="1" value={form.jumlah_anggota} onChange={(event) => setForm({ ...form, jumlah_anggota: event.target.value })} required /></label>
            <label>Status hunian<select value={form.status_hunian} onChange={(event) => setForm({ ...form, status_hunian: event.target.value as FamilyForm["status_hunian"] })}><option value="tetap">Tetap</option><option value="kontrak">Kontrak</option></select></label>
            <label>Status pendataan<select value={form.status_pendataan} onChange={(event) => setForm({ ...form, status_pendataan: event.target.value as FamilyForm["status_pendataan"] })}><option value="aktif">Aktif</option><option value="pindah">Pindah</option><option value="nonaktif">Nonaktif</option></select></label>
            <label className="full-field">WhatsApp (opsional)<input type="tel" value={form.no_hp} onChange={(event) => setForm({ ...form, no_hp: event.target.value })} placeholder="08…" /></label>
          </div>
          <p className="small-note">Tidak meminta NIK atau nomor KK. Duplikasi dicegah berdasarkan nama kepala keluarga, blok, dan nomor rumah.</p>
          <div className="form-actions"><button className="secondary-button" type="button" onClick={() => setShowForm(false)}>Batal</button><button className="primary-button" type="submit" disabled={saving}>{saving ? "Menyimpan…" : "Simpan keluarga"}</button></div>
        </form>
      )}

      <div className="family-list">
        <div className="list-heading"><h3>Daftar keluarga</h3><span>{visibleFamilies.length} data</span></div>
        {!loading && visibleFamilies.length > 0 && <div className="family-table-head"><span>Kepala keluarga</span><span>Lokasi</span><span>Anggota</span><span>Status</span><span>Aksi</span></div>}
        {loading ? <p className="empty-state">Memuat data keluarga…</p> : visibleFamilies.length === 0 ? <p className="empty-state">Belum ada data keluarga. Tambahkan data pertama untuk memulai.</p> : visibleFamilies.map((family) => (
          <article className="family-row" key={family.id}>
            <div className="family-main"><strong>{family.kepala_keluarga}</strong><span className="family-meta">{family.status_hunian === "tetap" ? "Tetap" : "Kontrak"} · {family.status_pendataan}</span></div>
            <span className="family-cell-location">Blok {family.blok} · No. {family.nomor_rumah}</span>
            <span className="family-cell-members">{family.jumlah_anggota} orang</span>
            <span className="family-cell-status">{family.status_pendataan === "aktif" ? "Aktif" : family.status_pendataan === "pindah" ? "Pindah" : "Nonaktif"}</span>
            <div className="family-cell-action">{canEdit && canManageRole(role) && <button className="text-button" type="button" onClick={() => startEdit(family)}>Ubah</button>}</div>
          </article>
        ))}
      </div>
    </section>
  );
}
