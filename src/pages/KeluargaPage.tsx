import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";
import AppIcon from "../components/AppIcon";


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

type ImportRow = { kepala_keluarga:string; blok:string; nomor_rumah:number; jumlah_anggota:number; status_hunian:"tetap"|"kontrak"; status_pendataan:"aktif"|"pindah"|"nonaktif"; no_hp:string|null; valid:boolean; reason:string };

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



export default function KeluargaPage({ userId, role, onBack }: { userId: string; role: string | null; onBack: () => void }) {
  const { can_view: canView, can_add: canAdd, can_edit: canEdit, permissionLoading } = useModulePermission("keluarga", userId, role === "super_admin");
  const [families, setFamilies] = useState<FamilyRow[]>([]);
  const [search, setSearch] = useState("");
  const [filterHunian, setFilterHunian] = useState("semua");
  const [filterPendataan, setFilterPendataan] = useState("semua");
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [showImportPreview, setShowImportPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [form, setForm] = useState<FamilyForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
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
    const matchesSearch = !needle || [family.kepala_keluarga, family.blok, String(family.nomor_rumah)]
      .some((value) => value.toLocaleLowerCase("id").includes(needle));
    return matchesSearch &&
      (filterHunian === "semua" || family.status_hunian === filterHunian) &&
      (filterPendataan === "semua" || family.status_pendataan === filterPendataan);
  });

  function downloadCsv(filename:string, rows:string[][]) {
    const csv = "\uFEFF" + rows.map(row => row.map(value => '"' + String(value ?? "").replace(/"/g,'""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], {type:"text/csv;charset=utf-8"}));
    const link = document.createElement("a"); link.href=url; link.download=filename; link.click(); URL.revokeObjectURL(url);
  }

  function exportFamilies() {
    const header = ["kepala_keluarga","blok","nomor_rumah","jumlah_anggota","status_hunian","status_pendataan","no_hp"];
    downloadCsv("data-keluarga-ruang-23.csv", [header, ...families.map(f => [f.kepala_keluarga,f.blok,String(f.nomor_rumah),String(f.jumlah_anggota),f.status_hunian,f.status_pendataan,f.no_hp ?? ""])]);
  }

  function downloadTemplate() {
    downloadCsv("template-import-keluarga-ruang-23.csv", [["kepala_keluarga","blok","nomor_rumah","jumlah_anggota","status_hunian","status_pendataan","no_hp"], ["Contoh Nama","A","1","3","tetap","aktif","08123456789"]]);
  }

  function parseCsv(text:string):string[][] {
    const rows:string[][]=[]; let row:string[]=[]; let cell=""; let quoted=false;
    for(let i=0;i<text.length;i++){const ch=text[i]; if(ch==='"' && quoted && text[i+1]==='"'){cell+='"';i++;} else if(ch==='"'){quoted=!quoted;} else if(ch===","&&!quoted){row.push(cell);cell="";} else if((ch==="\n"||ch==="\r")&&!quoted){if(ch==="\r"&&text[i+1]==="\n")i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell="";} else cell+=ch;}
    row.push(cell);if(row.some(v=>v.trim()))rows.push(row);return rows;
  }

  async function handleImportFile(file?:File) {
    if(!file)return;
    try {
      const parsed=parseCsv((await file.text()).replace(/^\uFEFF/,""));
      const headers=(parsed.shift()??[]).map(v=>v.trim().toLowerCase());
      const required=["kepala_keluarga","blok","nomor_rumah","jumlah_anggota","status_hunian","status_pendataan","no_hp"];
      if(required.some(h=>!headers.includes(h))) throw new Error("Header tidak sesuai. Unduh template terlebih dahulu.");
      const indexes=required.map(h=>headers.indexOf(h));
      const seen=new Set<string>();
      const rows:ImportRow[]=parsed.map((cells)=>{
        const v=indexes.map(i=>cells[i]??"");
        const [name,block,house,members,hunian,pendataan,phone]=v.map(x=>x.trim());
        const key=[name.toLocaleLowerCase("id"),block.toUpperCase(),house].join("|");
        let reason="";
        if(!name||!block||!Number.isInteger(Number(house))||Number(house)<=0||!Number.isInteger(Number(members))||Number(members)<=0) reason="Identitas atau angka tidak valid";
        else if(!["tetap","kontrak"].includes(hunian.toLowerCase())) reason="Status hunian harus tetap/kontrak";
        else if(!["aktif","pindah","nonaktif"].includes(pendataan.toLowerCase())) reason="Status pendataan tidak valid";
        else if(seen.has(key)||families.some(f=>f.kepala_keluarga.trim().toLocaleLowerCase("id")===name.toLocaleLowerCase("id")&&f.blok.toUpperCase()===block.toUpperCase()&&String(f.nomor_rumah)===house)) reason="Data ganda";
        seen.add(key);
        return {kepala_keluarga:name,blok:block.toUpperCase(),nomor_rumah:Number(house),jumlah_anggota:Number(members),status_hunian:hunian.toLowerCase() as ImportRow["status_hunian"],status_pendataan:pendataan.toLowerCase() as ImportRow["status_pendataan"],no_hp:phone||null,valid:!reason,reason};
      });
      if(!rows.length) throw new Error("File belum berisi data keluarga.");
      setImportRows(rows);setShowImportPreview(true);setError("");
    } catch(e) { setError(e instanceof Error?e.message:"File tidak dapat dibaca."); }
  }

  async function confirmImport() {
    if(!supabase||!canAdd||importing)return;
    const validRows=importRows.filter(r=>r.valid).map(({kepala_keluarga,blok,nomor_rumah,jumlah_anggota,status_hunian,status_pendataan,no_hp})=>({kepala_keluarga,blok,nomor_rumah,jumlah_anggota,status_hunian,status_pendataan,no_hp}));
    if(!validRows.length)return;
    setImporting(true);setError("");
    const {error:insertError}=await supabase.from("keluarga").insert(validRows);
    if(insertError){setError("Impor gagal disimpan. Periksa izin akun dan data ganda.");}
    else {setNotice(validRows.length+" data keluarga berhasil diimpor.");setShowImportPreview(false);setImportRows([]);await loadFamilies();}
    setImporting(false);
  }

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

  async function handleDelete(family: FamilyRow) {
    if (!supabase || role !== "super_admin" || deletingId) return;
    const confirmed = window.confirm(`Hapus data keluarga ${family.kepala_keluarga} (Blok ${family.blok}, No. ${family.nomor_rumah})? Data yang dihapus tidak dapat dipulihkan.`);
    if (!confirmed) return;
    setDeletingId(family.id);
    setError("");
    setNotice("");
    try {
      const { data, error: deleteError } = await supabase
        .from("keluarga")
        .delete()
        .eq("id", family.id)
        .select("id")
        .maybeSingle();
      if (deleteError) throw deleteError;
      if (!data?.id) throw new Error("Data tidak terhapus atau akses ditolak.");
      setNotice("Data keluarga berhasil dihapus.");
      await loadFamilies();
    } catch {
      setError("Data keluarga gagal dihapus. Pastikan kebijakan akses Super Admin sudah diterapkan.");
    } finally {
      setDeletingId(null);
    }
  }

  if (permissionLoading || !canView) return <section className="page-section"><div className="page-heading"><div className="family-page-actions"><button className="back-button" type="button" onClick={onBack}><AppIcon name="arrow-left" size={16} /> Beranda</button></div><div className="page-title-row"><span className="page-title-icon"><AppIcon name="users" size={23} /></span><div><h2>Keluarga</h2><p className="muted">Kelola data kepala keluarga dan hunian.</p></div></div></div><p className={permissionLoading ? "muted" : "alert error"} role={permissionLoading ? "status" : "alert"}>{permissionLoading ? "Memeriksa hak akses…" : "Anda belum memiliki izin melihat modul Keluarga."}</p></section>;

  return (
    <section className="page-section">
      <div className="page-heading">
        <div className="family-heading-inline">
          <button className="family-back-inline" type="button" onClick={onBack} aria-label="Kembali ke Beranda"><AppIcon name="arrow-left" size={20} /></button>
          <div className="page-title-row"><span className="page-title-icon"><AppIcon name="users" size={22} /></span><div><h2>Keluarga</h2><p className="muted">Kelola data kepala keluarga &amp; status hunian</p></div></div>
        </div>
      </div>

      <div className="family-summary family-summary-compact family-summary-colored">
        <div className="summary-total"><span className="summary-icon"><AppIcon name="users" size={17}/></span><strong>{families.length}</strong><span>Total</span></div>
        <div className="summary-fixed"><span className="summary-icon"><AppIcon name="house" size={17}/></span><strong>{families.filter(item=>item.status_hunian==="tetap"&&item.status_pendataan==="aktif").length}</strong><span>Tetap</span></div>
        <div className="summary-rent"><span className="summary-icon"><AppIcon name="key-round" size={17}/></span><strong>{families.filter(item=>item.status_hunian==="kontrak"&&item.status_pendataan==="aktif").length}</strong><span>Kontrak</span></div>
        <div className="summary-moved"><span className="summary-icon"><AppIcon name="move-right" size={17}/></span><strong>{families.filter(item=>item.status_pendataan==="pindah").length}</strong><span>Pindah</span></div>
        <div className="summary-inactive"><span className="summary-icon"><AppIcon name="user-round-x" size={17}/></span><strong>{families.filter(item=>item.status_pendataan==="nonaktif").length}</strong><span>Nonaktif</span></div>
      </div>

      <div className="family-toolbar family-toolbar-enhanced">
        <input aria-label="Cari keluarga" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Cari nama, blok, nomor rumah…" />
        {canAdd&&canManageRole(role)&&<button className="primary-button" type="button" onClick={startCreate}><AppIcon name="user-plus" size={16}/>Tambah</button>}
      </div>
      <div className="family-filter-row">
        <label>Hunian<select value={filterHunian} onChange={e=>setFilterHunian(e.target.value)}><option value="semua">Semua hunian</option><option value="tetap">Tetap</option><option value="kontrak">Kontrak</option></select></label>
        <label>Pendataan<select value={filterPendataan} onChange={e=>setFilterPendataan(e.target.value)}><option value="semua">Semua status</option><option value="aktif">Aktif</option><option value="pindah">Pindah</option><option value="nonaktif">Nonaktif</option></select></label>
      </div>
      {canAdd&&canManageRole(role)&&<div className="family-data-actions">
        <button type="button" className="secondary-button" onClick={downloadTemplate}><AppIcon name="file-spreadsheet" size={15}/>Template CSV</button>
        <label className="secondary-button family-import-button"><AppIcon name="upload" size={15}/>Import CSV<input type="file" accept=".csv,text/csv" onChange={e=>{void handleImportFile(e.target.files?.[0]);e.currentTarget.value="";}} hidden/></label>
        <button type="button" className="secondary-button" onClick={exportFamilies}><AppIcon name="download" size={15}/>Ekspor CSV</button>
      </div>
      }

      {showImportPreview&&<div className="family-import-preview">
        <div className="section-heading"><h3>Pratinjau impor</h3><button type="button" className="text-button" onClick={()=>setShowImportPreview(false)}>Tutup</button></div>
        <p className="muted">{importRows.filter(r=>r.valid).length} data siap diimpor · {importRows.filter(r=>!r.valid).length} data perlu diperbaiki.</p>
        <div className="family-preview-list">{importRows.map((r,i)=><div key={i}><span>{r.kepala_keluarga} · Blok {r.blok} No. {r.nomor_rumah}</span><small className={r.valid?"valid":"invalid"}>{r.valid?"Siap":r.reason}</small></div>)}</div>
        <div className="form-actions"><button type="button" className="secondary-button" onClick={()=>setShowImportPreview(false)}>Batal</button><button type="button" className="primary-button" disabled={importing||!importRows.some(r=>r.valid)} onClick={()=>void confirmImport()}>{importing?"Mengimpor…":"Simpan data valid"}</button></div>
      </div>}
      {error && <p className="alert error" role="alert">{error}</p>}
      {notice && <p className="alert success" role="status">{notice}</p>}

      {showForm && (
        <form className="family-form" onSubmit={handleSubmit}>
          <div className="section-heading"><h3>{editingId ? "Ubah data keluarga" : "Tambah keluarga"}</h3><button className="text-button" type="button" onClick={() => setShowForm(false)}><AppIcon name="x" size={16} /> Tutup</button></div>
          <fieldset className="family-form-group">
            <legend>Identitas keluarga</legend>
            <div className="form-grid">
              <label>Nama kepala keluarga<input value={form.kepala_keluarga} onChange={(event) => setForm({ ...form, kepala_keluarga: event.target.value })} required /></label>
              <label>Blok<input value={form.blok} onChange={(event) => setForm({ ...form, blok: event.target.value })} placeholder="Contoh: A" required /></label>
              <label>Nomor rumah<input type="number" min="1" step="1" value={form.nomor_rumah} onChange={(event) => setForm({ ...form, nomor_rumah: event.target.value })} required /></label>
              <label>Jumlah anggota keluarga<input type="number" min="1" step="1" value={form.jumlah_anggota} onChange={(event) => setForm({ ...form, jumlah_anggota: event.target.value })} required /></label>
            </div>
          </fieldset>
          <fieldset className="family-form-group">
            <legend>Status dan kontak</legend>
            <div className="form-grid">
              <label>Status hunian<select value={form.status_hunian} onChange={(event) => setForm({ ...form, status_hunian: event.target.value as FamilyForm["status_hunian"] })}><option value="tetap">Tetap</option><option value="kontrak">Kontrak</option></select></label>
              <label>Status pendataan<select value={form.status_pendataan} onChange={(event) => setForm({ ...form, status_pendataan: event.target.value as FamilyForm["status_pendataan"] })}><option value="aktif">Aktif</option><option value="pindah">Pindah</option><option value="nonaktif">Nonaktif</option></select></label>
              <label className="full-field">WhatsApp (opsional)<input type="tel" value={form.no_hp} onChange={(event) => setForm({ ...form, no_hp: event.target.value })} placeholder="08…" /></label>
            </div>
          </fieldset>
          <div className="form-actions"><button className="secondary-button" type="button" onClick={() => setShowForm(false)}><AppIcon name="x" size={16} /> Batal</button><button className="primary-button" type="submit" disabled={saving}>{saving ? "Menyimpan…" : "Simpan keluarga"}</button></div>
        </form>
      )}

      <div className="family-list">
        <div className="list-heading"><h3>Daftar keluarga</h3><span>{visibleFamilies.length} data</span></div>
        {!loading && visibleFamilies.length > 0 && <div className="family-table-head"><span>Kepala keluarga</span><span>Lokasi</span><span>Anggota</span><span>Status</span><span>Aksi</span></div>}
        {loading ? <p className="empty-state">Memuat data keluarga…</p> : visibleFamilies.length === 0 ? <p className="empty-state">Belum ada data keluarga.</p> : visibleFamilies.map((family) => (
          <article className="family-row family-row-reference" key={family.id}>
            <span className={`family-home-icon ${family.status_hunian === "tetap" ? "is-tetap" : "is-kontrak"}`}><AppIcon name={family.status_hunian === "tetap" ? "house" : "house-plus"} size={22}/></span>
            <div className="family-main"><strong>{family.kepala_keluarga}</strong><span className="family-meta">Blok {family.blok} · No. {family.nomor_rumah}</span><span className={`family-residence-chip ${family.status_pendataan !== "aktif" ? "is-"+family.status_pendataan : "is-"+family.status_hunian}`}><AppIcon name={family.status_pendataan === "pindah" ? "move-right" : family.status_pendataan === "nonaktif" ? "user-round-x" : "check-circle"} size={13}/>{family.status_pendataan === "aktif" ? (family.status_hunian === "tetap" ? "Tetap" : "Kontrak") : family.status_pendataan === "pindah" ? "Pindah" : "Nonaktif"}</span></div>
            <div className="family-row-side">
              <div className="family-cell-action">{canEdit && canManageRole(role) && <button className="text-button" type="button" aria-label={`Ubah ${family.kepala_keluarga}`} onClick={() => startEdit(family)}><AppIcon name="pencil" size={20}/></button>}{role === "super_admin" && <button className="family-delete-button" type="button" aria-label={`Hapus data ${family.kepala_keluarga}`} title="Hapus keluarga" disabled={deletingId === family.id} onClick={() => void handleDelete(family)}><AppIcon name="trash-2" size={19}/></button>}</div>
              <span className="family-cell-members"><AppIcon name="users" size={16}/> {family.jumlah_anggota} orang</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
