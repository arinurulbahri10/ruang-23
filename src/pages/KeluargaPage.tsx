import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";
import "./KeluargaPage.css";

type FamilyRow = {
  id: string;
  kode_kk: string;
  kepala_keluarga: string;
  blok: string;
  nomor_rumah: number;
  alamat: string | null;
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
  alamat: string;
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
  alamat: "",
  jumlah_anggota: "1",
  status_hunian: "tetap",
  status_pendataan: "aktif",
  no_hp: "",
};



export default function KeluargaPage({ userId, role, onBack }: { userId: string; role: string | null; onBack: () => void; onSignOut: () => void }) {
  const { can_view: canView, can_add: canAdd, can_edit: canEdit, can_delete: canDelete, permissionLoading } = useModulePermission("keluarga", userId, role === "super_admin");
  const [families, setFamilies] = useState<FamilyRow[]>([]);
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [statusFilter, setStatusFilter] = useState("semua");
  const [form, setForm] = useState<FamilyForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [viewingFamily, setViewingFamily] = useState<FamilyRow | null>(null);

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
        .select("id,kode_kk,kepala_keluarga,blok,nomor_rumah,alamat,jumlah_anggota,status_hunian,status_pendataan,no_hp,created_at")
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
    const matchesSearch = !needle || [family.kode_kk, family.kepala_keluarga, family.blok, String(family.nomor_rumah), family.alamat ?? ""]
      .some((value) => value.toLocaleLowerCase("id").includes(needle));
    const matchesStatus = statusFilter === "semua" || family.status_pendataan === statusFilter;
    return matchesSearch && matchesStatus;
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
      alamat: family.alamat ?? "",
      jumlah_anggota: String(family.jumlah_anggota),
      status_hunian: family.status_hunian,
      status_pendataan: family.status_pendataan,
      no_hp: family.no_hp ?? "",
    });
    setError("");
    setNotice("");
    setShowForm(true);
  }

  async function handleDelete(family: FamilyRow) {
    if (!supabase || !canDelete) return;
    const confirmed = window.confirm(`Hapus data keluarga ${family.kepala_keluarga} (Blok ${family.blok}, No. ${family.nomor_rumah})? Data yang dihapus tidak dapat dipulihkan.`);
    if (!confirmed) return;
    setError("");
    setNotice("");
    const { data, error: deleteError } = await supabase.from("keluarga").delete().eq("id", family.id).select("id").maybeSingle();
    if (deleteError) {
      setError("Data keluarga gagal dihapus. Pastikan akun memiliki izin hapus dan data tidak sedang digunakan.");
      return;
    }
    if (!data?.id) {
      setError("Data tidak terhapus. Periksa kembali hak akses akun.");
      return;
    }
    setNotice(`Data keluarga ${family.kepala_keluarga} berhasil dihapus.`);
    await loadFamilies();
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
        alamat: form.alamat.trim() || null,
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

  if (permissionLoading || !canView) return <section className="page-section"><div className="page-heading"><button className="back-button" type="button" onClick={onBack}>← Beranda</button><h2>Keluarga</h2></div><p className={permissionLoading ? "muted" : "alert error"} role={permissionLoading ? "status" : "alert"}>{permissionLoading ? "Memeriksa hak akses…" : "Anda belum memiliki izin melihat modul Keluarga."}</p></section>;

  return (
    <section className="page-section family-redesign">
      <div className="family-titlebar">
        <div className="family-title-icon" aria-hidden="true"><FamilyIcon name="users" /></div>
        <div className="family-title-copy">
          <h2>Data Warga</h2>
          <p>Data warga RT 02 RW 03.</p>
        </div>
        <div className="family-title-illustration" aria-hidden="true">
          <svg viewBox="0 0 120 76" fill="none">
            <path d="M17 36 59 7l42 29v32H17V36Z" fill="#DBEAFE"/>
            <path d="m10 37 49-34 49 34" stroke="#3B82F6" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M39 68V43h19v25M72 43h17v15H72z" fill="#fff" stroke="#60A5FA" strokeWidth="3" strokeLinejoin="round"/>
            <path d="M52 68V49h13v19" fill="#93C5FD"/>
            <path d="M8 68h104" stroke="#64748B" strokeWidth="3" strokeLinecap="round"/>
            <circle cx="15" cy="52" r="9" fill="#A7F3D0"/><path d="M15 61v7" stroke="#059669" strokeWidth="2"/>
            <circle cx="105" cy="51" r="10" fill="#A7F3D0"/><path d="M105 61v7" stroke="#059669" strokeWidth="2"/>
          </svg>
        </div>
      </div>

      <div className="family-summary family-summary-redesign" aria-label="Ringkasan data warga">
        <div className="summary-total"><FamilyIcon name="users" /><strong>{families.length}</strong><span>Total keluarga</span></div>
        <div className="summary-fixed"><FamilyIcon name="home" /><strong>{families.filter((item) => item.status_hunian === "tetap" && item.status_pendataan === "aktif").length}</strong><span>Tetap</span></div>
        <div className="summary-rent"><FamilyIcon name="house" /><strong>{families.filter((item) => item.status_hunian === "kontrak" && item.status_pendataan === "aktif").length}</strong><span>Kontrak</span></div>
        <div className="summary-moved"><FamilyIcon name="move" /><strong>{families.filter((item) => item.status_pendataan === "pindah").length}</strong><span>Pindah</span></div>
        <div className="summary-inactive"><FamilyIcon name="minus" /><strong>{families.filter((item) => item.status_pendataan === "nonaktif").length}</strong><span>Nonaktif</span></div>
      </div>

      <div className="family-toolbar family-toolbar-redesign">
        <label className="family-search">
          <FamilyIcon name="search" />
          <input aria-label="Cari keluarga" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama, ID KK, blok, nomor rumah…" />
        </label>
        <button className={showFilters ? "family-filter-button active" : "family-filter-button"} type="button" aria-label="Tampilkan filter" aria-expanded={showFilters} onClick={() => setShowFilters((value) => !value)}><FamilyIcon name="filter" /></button>
        {canAdd && canManageRole(role) && <button className="primary-button family-add-button" type="button" onClick={startCreate}><span aria-hidden="true">+</span> Tambah</button>}
      </div>

      {showFilters && <div className="family-filter-panel"><label htmlFor="family-status-filter">Status pendataan</label><select id="family-status-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="semua">Semua status</option><option value="aktif">Aktif</option><option value="pindah">Pindah</option><option value="nonaktif">Nonaktif</option></select></div>}
      {error && <p className="alert error" role="alert">{error}</p>}
      {notice && <p className="alert success" role="status">{notice}</p>}

      {showForm && (
        <form className="family-form family-form-modern" onSubmit={handleSubmit}>
          <div className="family-form-header">
            <div className="family-form-heading-icon"><FamilyIcon name="users" /></div>
            <div className="family-form-heading-copy">
              <h3>{editingId ? "Ubah Data Keluarga" : "Tambah Data Keluarga"}</h3>
              <p>{editingId ? "Perbarui informasi keluarga dengan benar." : "Lengkapi informasi keluarga dengan benar."}</p>
            </div>
            <button className="family-form-close" type="button" onClick={() => setShowForm(false)}>Tutup</button>
          </div>

          <div className="family-form-section">
            <div className="family-form-section-title"><FamilyIcon name="user" /><h4>Identitas Keluarga</h4></div>
            <label>Nama Kepala Keluarga <span className="required-mark">*</span>
              <div className="family-input-wrap"><FamilyIcon name="user" /><input value={form.kepala_keluarga} onChange={(event) => setForm({ ...form, kepala_keluarga: event.target.value })} placeholder="Masukkan nama kepala keluarga" required /></div>
            </label>
          </div>

          <div className="family-form-section">
            <div className="family-form-section-title"><FamilyIcon name="pin" /><h4>Lokasi Rumah</h4></div>
            <div className="family-form-two-columns">
              <label>Blok <span className="required-mark">*</span>
                <div className="family-input-wrap"><FamilyIcon name="list" /><input value={form.blok} onChange={(event) => setForm({ ...form, blok: event.target.value })} placeholder="Contoh: A" required /></div>
              </label>
              <label>Nomor Rumah <span className="required-mark">*</span>
                <div className="family-input-wrap"><FamilyIcon name="home" /><input type="number" min="1" step="1" value={form.nomor_rumah} onChange={(event) => setForm({ ...form, nomor_rumah: event.target.value })} placeholder="Nomor" required /></div>
              </label>
            </div>
            <label>Alamat (opsional)
              <div className="family-input-wrap family-textarea-wrap"><FamilyIcon name="pin" /><textarea rows={2} value={form.alamat} onChange={(event) => setForm({ ...form, alamat: event.target.value })} placeholder="Masukkan alamat lengkap" /></div>
            </label>
          </div>

          <div className="family-form-section">
            <div className="family-form-section-title"><FamilyIcon name="users" /><h4>Informasi Keluarga</h4></div>
            <label>Jumlah Anggota Keluarga <span className="required-mark">*</span>
              <div className="family-input-wrap"><FamilyIcon name="users" /><input type="number" min="1" step="1" value={form.jumlah_anggota} onChange={(event) => setForm({ ...form, jumlah_anggota: event.target.value })} required /></div>
            </label>
          </div>

          <div className="family-form-section">
            <div className="family-form-section-title"><FamilyIcon name="shield" /><h4>Status Keluarga</h4></div>
            <div className="family-form-two-columns">
              <label>Status Hunian <span className="required-mark">*</span>
                <div className="family-input-wrap"><FamilyIcon name="home" /><select value={form.status_hunian} onChange={(event) => setForm({ ...form, status_hunian: event.target.value as FamilyForm["status_hunian"] })}><option value="tetap">Tetap</option><option value="kontrak">Kontrak</option></select></div>
              </label>
              <label>Status Pendataan <span className="required-mark">*</span>
                <div className="family-input-wrap"><FamilyIcon name="shield" /><select value={form.status_pendataan} onChange={(event) => setForm({ ...form, status_pendataan: event.target.value as FamilyForm["status_pendataan"] })}><option value="aktif">Aktif</option><option value="pindah">Pindah</option><option value="nonaktif">Nonaktif</option></select></div>
              </label>
            </div>
          </div>

          <div className="family-form-section">
            <div className="family-form-section-title"><FamilyIcon name="phone" /><h4>Kontak</h4></div>
            <label>WhatsApp (opsional)
              <div className="family-input-wrap"><FamilyIcon name="phone" /><input type="tel" value={form.no_hp} onChange={(event) => setForm({ ...form, no_hp: event.target.value })} placeholder="08xxxxxxxxxx" /></div>
            </label>
          </div>

          <p className="family-form-note"><FamilyIcon name="info" /> <span>Tidak meminta NIK atau nomor KK. Duplikasi dicegah berdasarkan nama kepala keluarga, blok, dan nomor rumah.</span></p>
          <div className="form-actions family-form-actions"><button className="secondary-button" type="button" onClick={() => setShowForm(false)}><FamilyIcon name="close" /> Batal</button><button className="primary-button" type="submit" disabled={saving}><FamilyIcon name="save" /> {saving ? "Menyimpan…" : editingId ? "Simpan Perubahan" : "Simpan Keluarga"}</button></div>
        </form>
      )}

      {viewingFamily && <div className="family-detail-backdrop" role="presentation" onClick={() => setViewingFamily(null)}><section className="family-detail-sheet family-detail-modern" role="dialog" aria-modal="true" aria-labelledby="family-detail-title" onClick={(event) => event.stopPropagation()}>
        <div className="family-detail-heading">
          <div className="family-detail-heading-icon"><FamilyIcon name="users" /></div>
          <div className="family-detail-heading-copy"><h3 id="family-detail-title">Detail Data Warga</h3><p>Informasi lengkap data keluarga.</p></div>
          <button type="button" className="family-detail-close" aria-label="Tutup detail" onClick={() => setViewingFamily(null)}><FamilyIcon name="close" /></button>
        </div>
        <div className="family-detail-person">
          <span className="family-detail-person-icon"><FamilyIcon name="user" /></span>
          <strong>{viewingFamily.kepala_keluarga}</strong>
          <span className={viewingFamily.status_pendataan === "aktif" ? "family-detail-badge active" : "family-detail-badge other"}><i />{viewingFamily.status_pendataan === "aktif" ? "Aktif" : viewingFamily.status_pendataan === "pindah" ? "Pindah" : "Nonaktif"}</span>
        </div>
        <dl className="family-detail-list">
          <div><dt><FamilyIcon name="id-card" />ID KK</dt><dd>{viewingFamily.kode_kk}</dd></div>
          <div><dt><FamilyIcon name="home" />Status Hunian</dt><dd><span className={viewingFamily.status_hunian === "tetap" ? "family-detail-value fixed" : "family-detail-value rent"}>{viewingFamily.status_hunian === "tetap" ? "Tetap" : "Kontrak"}</span></dd></div>
          <div><dt><FamilyIcon name="shield" />Status Pendataan</dt><dd><span className={viewingFamily.status_pendataan === "aktif" ? "family-detail-value fixed" : "family-detail-value neutral"}>{viewingFamily.status_pendataan === "aktif" ? "Aktif" : viewingFamily.status_pendataan === "pindah" ? "Pindah" : "Nonaktif"}</span></dd></div>
          <div><dt><FamilyIcon name="users" />Jumlah Anggota</dt><dd>{viewingFamily.jumlah_anggota} orang</dd></div>
          <div><dt><FamilyIcon name="pin" />Lokasi</dt><dd>Blok {viewingFamily.blok} · No. {viewingFamily.nomor_rumah}</dd></div>
          <div><dt><FamilyIcon name="map" />Alamat</dt><dd className="family-detail-address">{viewingFamily.alamat || "Belum diisi"}</dd></div>
          <div><dt><FamilyIcon name="whatsapp" />WhatsApp</dt><dd className={!viewingFamily.no_hp ? "family-detail-muted" : ""}>{viewingFamily.no_hp || "Belum diisi"}</dd></div>
        </dl>
        <div className="family-detail-footer"><button type="button" className="primary-button family-detail-done" onClick={() => setViewingFamily(null)}><FamilyIcon name="close" />Tutup</button></div>
      </section></div>}

      <div className="family-list family-list-redesign">
        <div className="list-heading family-list-heading">
          <div className="family-list-heading-title"><FamilyIcon name="users" /><h3>Daftar Warga</h3></div>
        </div>
        {loading ? <p className="empty-state">Memuat data keluarga…</p> : visibleFamilies.length === 0 ? <p className="empty-state">Belum ada data keluarga. Tambahkan data pertama untuk memulai.</p> : (
          <div className="family-cards-list">
            {visibleFamilies.map((family) => (
              <article className="family-resident-card" key={family.id}>
                <div className="family-resident-id" title={family.kode_kk}>{family.kode_kk}</div>
                <div className="family-resident-divider" aria-hidden="true" />
                <div className="family-resident-details">
                  <strong className="family-resident-name">{family.kepala_keluarga}</strong>
                  <div className="family-resident-status-row">
                    <span className={family.status_hunian === "tetap" ? "family-status-chip status-fixed" : "family-status-chip status-rent"}><FamilyIcon name="house" />{family.status_hunian === "tetap" ? "Tetap" : "Kontrak"}</span>
                    <span className={family.status_pendataan === "aktif" ? "family-active-state" : "family-other-state"}><i />{family.status_pendataan === "aktif" ? "Aktif" : family.status_pendataan === "pindah" ? "Pindah" : "Nonaktif"}</span>
                  </div>
                  <div className="family-resident-meta">
                    <span><FamilyIcon name="users" />{family.jumlah_anggota} anggota</span>
                    <i aria-hidden="true" />
                    <span><FamilyIcon name="pin" />Blok {family.blok} · No. {family.nomor_rumah}</span>
                  </div>
                </div>
                <div className="family-row-actions" aria-label={`Aksi ${family.kepala_keluarga}`}>{canEdit && canManageRole(role) && <button className="family-row-action edit" type="button" aria-label={`Ubah ${family.kepala_keluarga}`} title="Edit" onClick={() => startEdit(family)}><FamilyIcon name="edit" /></button>}{canDelete && <button className="family-row-action delete" type="button" aria-label={`Hapus ${family.kepala_keluarga}`} title="Hapus" onClick={() => void handleDelete(family)}><FamilyIcon name="trash" /></button>}<button className="family-row-action view" type="button" aria-label={`Lihat ${family.kepala_keluarga}`} title="Lihat detail" onClick={() => setViewingFamily(family)}><FamilyIcon name="eye" /></button></div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}


function FamilyIcon({ name }: { name: "users" | "home" | "house" | "move" | "minus" | "search" | "list" | "filter" | "pin" | "edit" | "trash" | "eye" | "user" | "shield" | "phone" | "info" | "close" | "save" | "id-card" | "map" | "whatsapp" }) {
  const props = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  if (name === "users") return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
  if (name === "home" || name === "house") return <svg {...props}><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9" />{name === "home" && <path d="M9 20v-6h6v6" />}</svg>;
  if (name === "move") return <svg {...props}><path d="M4 12h15" /><path d="m13 5 7 7-7 7" /></svg>;
  if (name === "minus") return <svg {...props}><circle cx="12" cy="12" r="9" /><path d="M8 12h8" /></svg>;
  if (name === "search") return <svg {...props}><circle cx="10.8" cy="10.8" r="7.2" /><path d="m16.2 16.2 4.3 4.3" /></svg>;
  if (name === "filter") return <svg {...props}><path d="M4 7h16M7 12h10M10 17h4" /><circle cx="8" cy="7" r="2" fill="white" /><circle cx="15" cy="12" r="2" fill="white" /></svg>;
  if (name === "pin") return <svg {...props}><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>;
  if (name === "edit") return <svg {...props}><path d="m15 5 4 4M4 20l4.2-.9L19 8.3a2.1 2.1 0 0 0-3-3L5.2 16.1 4 20Z" /></svg>;
  if (name === "trash") return <svg {...props}><path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 13h11l1-13M9 7V4h6v3" /></svg>;
  if (name === "eye") return <svg {...props}><path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>;
  if (name === "user") return <svg {...props}><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg>;
  if (name === "shield") return <svg {...props}><path d="M12 3 20 6v5c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10V6l8-3Z"/><path d="m9 12 2 2 4-4"/></svg>;
  if (name === "phone") return <svg {...props}><path d="M5 4h3l2 5-2 2a15 15 0 0 0 5 5l2-2 5 2v3c0 1-1 2-2 2C10 20 4 14 3 6c0-1 1-2 2-2Z"/></svg>;
  if (name === "info") return <svg {...props}><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>;
  if (name === "close") return <svg {...props}><path d="m6 6 12 12M18 6 6 18"/></svg>;
  if (name === "save") return <svg {...props}><path d="M5 3h12l4 4v14H3V3h2Z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/></svg>;
  if (name === "id-card") return <svg {...props}><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8" cy="11" r="2"/><path d="M5.5 16c.7-1.7 4.3-1.7 5 0M13 10h5M13 14h5"/></svg>;
  if (name === "map") return <svg {...props}><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15M15 6v15"/></svg>;
  if (name === "whatsapp") return <svg {...props}><path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.7A8.5 8.5 0 1 1 20.5 11.5Z"/><path d="M8 8.2c.4 3 2.5 5.1 5.5 6l1.2-1.3 2 .9c-.2 1.5-1.2 2.2-2.5 2.1-3.8-.5-7.2-3.8-7.6-7.5C6.5 7.2 7.2 6.2 8.7 6l.9 2-1.6.2Z"/></svg>;
  return <svg {...props}><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="3.5" cy="6" r=".8" /><circle cx="3.5" cy="12" r=".8" /><circle cx="3.5" cy="18" r=".8" /></svg>;
}
