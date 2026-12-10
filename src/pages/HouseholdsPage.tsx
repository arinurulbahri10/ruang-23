import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Plus, Search, Users, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Household = {
  id: string
  kode_kk: string
  kepala_keluarga: string
  blok: string
  nomor_rumah: number
  jumlah_anggota: number
  status_hunian: 'tetap' | 'kontrak'
  status_pendataan: 'aktif' | 'pindah' | 'nonaktif'
  no_hp: string | null
}

export default function HouseholdsPage() {
  const [rows, setRows] = useState<Household[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({
    kepala_keluarga: '', blok: '', nomor_rumah: '', jumlah_anggota: '1',
    status_hunian: 'tetap' as 'tetap' | 'kontrak', no_hp: '', alamat: '',
  })

  async function loadRows() {
    if (!supabase) return
    setLoading(true)
    setError('')
    const { data, error: queryError } = await supabase
      .from('keluarga')
      .select('id,kode_kk,kepala_keluarga,blok,nomor_rumah,jumlah_anggota,status_hunian,status_pendataan,no_hp')
      .order('blok').order('nomor_rumah')
    if (queryError) setError('Data keluarga belum dapat dimuat. Periksa koneksi dan hak akses.')
    else setRows((data ?? []) as Household[])
    setLoading(false)
  }

  useEffect(() => { void loadRows() }, [])

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('id-ID')
    if (!term) return rows
    return rows.filter(row => [row.kepala_keluarga, row.blok, String(row.nomor_rumah), row.kode_kk]
      .some(value => value.toLocaleLowerCase('id-ID').includes(term)))
  }, [rows, search])

  const totals = useMemo(() => ({
    active: rows.filter(row => row.status_pendataan === 'aktif').length,
    tetap: rows.filter(row => row.status_pendataan === 'aktif' && row.status_hunian === 'tetap').length,
    kontrak: rows.filter(row => row.status_pendataan === 'aktif' && row.status_hunian === 'kontrak').length,
    moved: rows.filter(row => row.status_pendataan === 'pindah').length,
    inactive: rows.filter(row => row.status_pendataan === 'nonaktif').length,
  }), [rows])

  async function updateRecordStatus(id: string, status_pendataan: Household['status_pendataan']) {
    if (!supabase) return
    const { error: updateError } = await supabase.from('keluarga').update({ status_pendataan }).eq('id', id)
    if (updateError) {
      setError('Status keluarga belum berhasil diperbarui. Periksa hak akses lalu coba lagi.')
      return
    }
    await loadRows()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true)
    setFormError('')
    const { error: insertError } = await supabase.from('keluarga').insert({
      kepala_keluarga: form.kepala_keluarga.trim(),
      blok: form.blok.trim().toUpperCase(),
      nomor_rumah: Number(form.nomor_rumah),
      jumlah_anggota: Number(form.jumlah_anggota),
      status_hunian: form.status_hunian,
      status_pendataan: 'aktif',
      no_hp: form.no_hp.trim() || null,
      alamat: form.alamat.trim() || null,
    })
    if (insertError) {
      setFormError(insertError.code === '23505'
        ? 'Data kepala keluarga dengan blok dan nomor rumah tersebut sudah terdaftar.'
        : 'Data belum berhasil disimpan. Periksa isian dan hak akses, lalu coba lagi.')
      setSaving(false)
      return
    }
    setForm({ kepala_keluarga: '', blok: '', nomor_rumah: '', jumlah_anggota: '1', status_hunian: 'tetap', no_hp: '', alamat: '' })
    setShowForm(false)
    setSaving(false)
    await loadRows()
  }

  return (
    <div className="households-page">
      <section className="welcome-row">
        <div><p className="eyebrow">ADMINISTRASI WARGA</p><h1>Data Keluarga</h1><p className="subheading">Kelola kepala keluarga dan informasi hunian RT 02 · RW 03.</p></div>
        <button className="primary-button" onClick={() => setShowForm(value => !value)}><Plus size={17} /> Tambah Keluarga</button>
      </section>

      <section className="household-stats">
        <article><span>Total Keluarga Aktif</span><strong>{totals.active}</strong></article>
        <article><span>Tetap</span><strong>{totals.tetap}</strong></article>
        <article><span>Kontrak</span><strong>{totals.kontrak}</strong></article>
        <article><span>Pindah / Nonaktif</span><strong>{totals.moved + totals.inactive}</strong></article>
      </section>

      {showForm && <section className="household-form-card">
        <div className="form-card-heading"><div><h2>Tambah Keluarga</h2><p>Nomor KK dan NIK pemerintah tidak diminta atau disimpan.</p></div><button className="plain-icon" onClick={() => setShowForm(false)} aria-label="Tutup"><X size={18} /></button></div>
        <form className="household-form" onSubmit={submit}>
          <label>Nama Kepala Keluarga<input required maxLength={120} value={form.kepala_keluarga} onChange={e => setForm({...form,kepala_keluarga:e.target.value})} placeholder="Nama lengkap" /></label>
          <div className="form-two-col">
            <label>Blok<input required maxLength={12} value={form.blok} onChange={e => setForm({...form,blok:e.target.value})} placeholder="Contoh: A" /></label>
            <label>Nomor Rumah<input required type="number" min="1" step="1" value={form.nomor_rumah} onChange={e => setForm({...form,nomor_rumah:e.target.value})} placeholder="Nomor rumah" /></label>
          </div>
          <div className="form-two-col">
            <label>Jumlah Anggota<input required type="number" min="1" step="1" value={form.jumlah_anggota} onChange={e => setForm({...form,jumlah_anggota:e.target.value})} /></label>
            <label>Status Hunian<select value={form.status_hunian} onChange={e => setForm({...form,status_hunian:e.target.value as 'tetap'|'kontrak'})}><option value="tetap">Tetap</option><option value="kontrak">Kontrak</option></select></label>
          </div>
          <label>Nomor WhatsApp (opsional)<input type="tel" maxLength={24} value={form.no_hp} onChange={e => setForm({...form,no_hp:e.target.value})} placeholder="08xxxxxxxxxx" /></label>
          <label>Alamat / Keterangan (opsional)<input maxLength={250} value={form.alamat} onChange={e => setForm({...form,alamat:e.target.value})} placeholder="Keterangan alamat" /></label>
          {formError && <p className="auth-error" role="alert">{formError}</p>}
          <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Batal</button><button className="primary-button" type="submit" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan Data Keluarga'}</button></div>
        </form>
      </section>}

      <section className="household-list-card">
        <div className="household-list-heading"><div><h2>Daftar Keluarga</h2><p>{filtered.length} data ditampilkan</p></div><div className="household-search"><Search size={16} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari nama, blok, nomor…" /></div></div>
        {error && <div className="dashboard-alert">{error}</div>}
        {loading ? <div className="household-empty">Memuat data keluarga…</div> : filtered.length === 0 ? <div className="household-empty"><Users size={25} /><strong>{rows.length ? 'Data tidak ditemukan' : 'Belum ada data keluarga'}</strong><span>{rows.length ? 'Coba kata kunci pencarian lain.' : 'Tambahkan data keluarga pertama untuk mulai menggunakan modul ini.'}</span></div> : (
          <div className="household-table-wrap"><table className="household-table"><thead><tr><th>Kepala Keluarga</th><th>Lokasi</th><th>Anggota</th><th>Hunian</th><th>Status Pendataan</th></tr></thead><tbody>
            {filtered.map(row => <tr key={row.id}><td><strong>{row.kepala_keluarga}</strong><small>{row.kode_kk}</small></td><td>{row.blok} / {row.nomor_rumah}</td><td>{row.jumlah_anggota} orang</td><td><span className="household-badge">{row.status_hunian === 'tetap' ? 'Tetap' : 'Kontrak'}</span></td><td><select className="household-status-select" aria-label={`Status pendataan ${row.kepala_keluarga}`} value={row.status_pendataan} onChange={event => void updateRecordStatus(row.id, event.target.value as Household['status_pendataan'])}><option value="aktif">Aktif</option><option value="pindah">Pindah</option><option value="nonaktif">Nonaktif</option></select></td></tr>)}
          </tbody></table></div>
        )}
      </section>
    </div>
  )
}
