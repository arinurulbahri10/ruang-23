import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { CalendarDays, Check, ChevronRight, Plus, Search, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'

type DuesType = { id: string; nama: string; tipe: 'monthly' | 'incidental'; is_active: boolean }
type Period = {
  id: string; jenis_iuran_id: string; nama_periode: string; tanggal_mulai: string
  tanggal_akhir: string; jatuh_tempo: string; nominal: number
  status: 'draft' | 'published' | 'closed' | 'cancelled'; catatan: string | null
}
type Household = { id: string; kepala_keluarga: string; blok: string; nomor_rumah: number; kode_kk: string }

const money = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value)
const date = (value: string) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date(value + 'T00:00:00+07:00'))

export default function DuesPage() {
  const [periods, setPeriods] = useState<Period[]>([])
  const [types, setTypes] = useState<DuesType[]>([])
  const [families, setFamilies] = useState<Household[]>([])
  const [selected, setSelected] = useState<Period | null>(null)
  const [selectedRecipients, setSelectedRecipients] = useState<string[]>([])
  const [savedRecipients, setSavedRecipients] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [recipientSearch, setRecipientSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({
    jenis_iuran_id: '', nama_periode: '', tanggal_mulai: new Date().toISOString().slice(0,10),
    tanggal_akhir: new Date().toISOString().slice(0,10), jatuh_tempo: new Date().toISOString().slice(0,10),
    nominal: '', catatan: '',
  })

  async function loadAll() {
    if (!supabase) return
    setLoading(true)
    setError('')
    const [periodResult,typeResult,familyResult] = await Promise.all([
      supabase.from('periode_iuran').select('id,jenis_iuran_id,nama_periode,tanggal_mulai,tanggal_akhir,jatuh_tempo,nominal,status,catatan').order('created_at',{ascending:false}),
      supabase.from('jenis_iuran').select('id,nama,tipe,is_active').eq('is_active',true).order('nama'),
      supabase.from('keluarga').select('id,kepala_keluarga,blok,nomor_rumah,kode_kk').eq('status','active').order('blok').order('nomor_rumah'),
    ])
    if (periodResult.error || typeResult.error || familyResult.error) setError('Data iuran belum dapat dimuat. Periksa koneksi dan hak akses.')
    setPeriods((periodResult.data ?? []) as Period[])
    setTypes((typeResult.data ?? []) as DuesType[])
    setFamilies((familyResult.data ?? []) as Household[])
    setLoading(false)
  }

  useEffect(() => { void loadAll() }, [])

  async function openPeriod(period: Period) {
    setSelected(period)
    setNotice('')
    setError('')
    const { data, error: queryError } = await supabase!.from('periode_iuran_penerima').select('keluarga_id').eq('periode_iuran_id',period.id)
    if (queryError) {
      setError('Daftar penerima belum dapat dimuat.')
      setSelectedRecipients([])
      setSavedRecipients([])
      return
    }
    const ids = (data ?? []).map(row => row.keluarga_id as string)
    setSelectedRecipients(ids)
    setSavedRecipients(ids)
  }

  async function createPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true)
    setError('')
    const { data, error: insertError } = await supabase.from('periode_iuran').insert({
      jenis_iuran_id: form.jenis_iuran_id, nama_periode: form.nama_periode.trim(),
      tanggal_mulai: form.tanggal_mulai, tanggal_akhir: form.tanggal_akhir,
      jatuh_tempo: form.jatuh_tempo, nominal: Number(form.nominal), catatan: form.catatan.trim() || null,
    }).select('id,jenis_iuran_id,nama_periode,tanggal_mulai,tanggal_akhir,jatuh_tempo,nominal,status,catatan').single()
    if (insertError || !data) {
      setError(insertError?.code === '23505' ? 'Nama periode untuk jenis iuran ini sudah digunakan.' : 'Periode draft belum berhasil disimpan. Periksa kembali isian dan hak akses.')
      setSaving(false)
      return
    }
    setShowForm(false)
    setSaving(false)
    setForm({...form,nama_periode:'',nominal:'',catatan:''})
    await loadAll()
    await openPeriod(data as Period)
    setNotice('Draft periode berhasil dibuat. Pilih keluarga penerima sebelum menerbitkan tagihan.')
  }

  async function saveRecipients() {
    if (!supabase || !selected || selected.status !== 'draft') return
    setSaving(true)
    setError('')
    const additions = selectedRecipients.filter(id => !savedRecipients.includes(id))
    const removals = savedRecipients.filter(id => !selectedRecipients.includes(id))
    if (additions.length) {
      const { error: insertError } = await supabase.from('periode_iuran_penerima').insert(additions.map(keluarga_id => ({periode_iuran_id:selected.id,keluarga_id})))
      if (insertError) {
        setError('Sebagian penerima belum berhasil disimpan. Data sebelumnya tetap dipertahankan.')
        setSaving(false)
        return
      }
    }
    if (removals.length) {
      const { error: deleteError } = await supabase.from('periode_iuran_penerima').delete().eq('periode_iuran_id',selected.id).in('keluarga_id',removals)
      if (deleteError) {
        setError('Penerima baru tersimpan, tetapi sebagian perubahan penghapusan belum berhasil. Muat ulang daftar untuk menyelaraskan.')
        setSaving(false)
        await openPeriod(selected)
        return
      }
    }
    setSavedRecipients([...selectedRecipients])
    setSaving(false)
    setNotice('Daftar penerima berhasil disimpan.')
  }

  async function publishPeriod() {
    if (!supabase || !selected || selected.status !== 'draft') return
    if (selectedRecipients.length === 0) {
      setError('Pilih minimal satu keluarga aktif sebelum menerbitkan tagihan.')
      return
    }
    if (selectedRecipients.join('|') !== savedRecipients.join('|')) {
      setError('Simpan perubahan penerima terlebih dahulu sebelum menerbitkan tagihan.')
      return
    }
    setSaving(true)
    setError('')
    const { error: rpcError } = await supabase.rpc('publish_periode_iuran',{p_periode_id:selected.id})
    if (rpcError) {
      setError(rpcError.message || 'Periode belum berhasil diterbitkan.')
      setSaving(false)
      return
    }
    setSaving(false)
    setNotice('Tagihan berhasil diterbitkan. Nominal dan penerima periode ini telah menjadi snapshot.')
    await loadAll()
    const updated=periods.find(row=>row.id===selected.id)
    if (updated) setSelected({...updated,status:'published'})
  }

  async function closePeriod() {
    if (!supabase || !selected || selected.status !== 'published') return
    setSaving(true)
    const { error: rpcError } = await supabase.rpc('tutup_periode_iuran',{p_periode_id:selected.id})
    if (rpcError) setError(rpcError.message || 'Periode belum berhasil ditutup.')
    else {
      setNotice('Periode berhasil ditutup. Riwayat tagihan dan pembayaran tetap tersimpan.')
      setSelected({...selected,status:'closed'})
    }
    setSaving(false)
    await loadAll()
  }

  const filteredPeriods = useMemo(() => periods.filter(period => {
    const typeName = types.find(type => type.id === period.jenis_iuran_id)?.nama ?? ''
    return (period.nama_periode + ' ' + typeName + ' ' + period.status).toLocaleLowerCase('id-ID').includes(search.toLocaleLowerCase('id-ID'))
  }),[periods,types,search])
  const filteredFamilies = useMemo(() => families.filter(family => (family.kepala_keluarga + ' ' + family.blok + ' ' + family.nomor_rumah).toLocaleLowerCase('id-ID').includes(recipientSearch.toLocaleLowerCase('id-ID'))),[families,recipientSearch])

  return <div className="dues-page">
    <section className="welcome-row"><div><p className="eyebrow">PENGELOLAAN TAGIHAN</p><h1>Iuran & Tagihan</h1><p className="subheading">Buat periode, pilih penerima, lalu terbitkan tagihan per keluarga.</p></div><button className="primary-button" onClick={()=>setShowForm(value=>!value)}><Plus size={17}/> Buat Periode</button></section>
    {error && <div className="dashboard-alert" role="alert">{error}</div>}
    {notice && <div className="dues-notice" role="status"><Check size={15}/>{notice}</div>}
    {showForm && <section className="household-form-card">
      <div className="form-card-heading"><div><h2>Periode Iuran Baru</h2><p>Periode disimpan sebagai draft. Tagihan belum diterbitkan.</p></div></div>
      <form className="household-form" onSubmit={createPeriod}>
        <label>Jenis Iuran<select required value={form.jenis_iuran_id} onChange={e=>setForm({...form,jenis_iuran_id:e.target.value})}><option value="">Pilih jenis iuran</option>{types.map(type=><option key={type.id} value={type.id}>{type.nama} · {type.tipe==='monthly'?'Bulanan':'Insidental'}</option>)}</select></label>
        <label>Nama Periode<input required maxLength={100} value={form.nama_periode} onChange={e=>setForm({...form,nama_periode:e.target.value})} placeholder="Contoh: Januari 2027"/></label>
        <div className="form-two-col"><label>Tanggal Mulai<input required type="date" value={form.tanggal_mulai} onChange={e=>setForm({...form,tanggal_mulai:e.target.value})}/></label><label>Tanggal Akhir<input required type="date" min={form.tanggal_mulai} value={form.tanggal_akhir} onChange={e=>setForm({...form,tanggal_akhir:e.target.value})}/></label></div>
        <div className="form-two-col"><label>Jatuh Tempo<input required type="date" value={form.jatuh_tempo} onChange={e=>setForm({...form,jatuh_tempo:e.target.value})}/></label><label>Nominal per KK (Rp)<input required type="number" min="1" step="1" value={form.nominal} onChange={e=>setForm({...form,nominal:e.target.value})} placeholder="Contoh: 50000"/></label></div>
        <label>Catatan (opsional)<input maxLength={250} value={form.catatan} onChange={e=>setForm({...form,catatan:e.target.value})} placeholder="Keterangan periode"/></label>
        <div className="form-actions"><button type="button" className="secondary-button" onClick={()=>setShowForm(false)}>Batal</button><button className="primary-button" type="submit" disabled={saving}>{saving?'Menyimpan…':'Simpan Draft'}</button></div>
      </form>
    </section>}

    <section className="dues-layout">
      <div className="household-list-card dues-period-list">
        <div className="household-list-heading"><div><h2>Daftar Periode</h2><p>{periods.length} periode tercatat</p></div><div className="household-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari periode…"/></div></div>
        {loading?<div className="household-empty">Memuat periode…</div>:filteredPeriods.length===0?<div className="household-empty"><CalendarDays size={24}/><strong>Belum ada periode iuran</strong><span>Buat periode draft pertama untuk mulai menyiapkan tagihan.</span></div>:<div className="dues-period-items">
          {filteredPeriods.map(period=><button key={period.id} className={selected?.id===period.id?'dues-period-item selected':'dues-period-item'} onClick={()=>void openPeriod(period)}>
            <span><strong>{period.nama_periode}</strong><small>{types.find(type=>type.id===period.jenis_iuran_id)?.nama ?? 'Jenis iuran'} · {date(period.jatuh_tempo)}</small></span>
            <span className="dues-period-trailing"><b>{money(Number(period.nominal))}</b><em className={`dues-status ${period.status}`}>{period.status==='draft'?'Draft':period.status==='published'?'Terbit':period.status==='closed'?'Ditutup':'Dibatalkan'}</em></span><ChevronRight size={15}/>
          </button>)}
        </div>}
      </div>

      <div className="household-list-card dues-detail">
        {!selected?<div className="household-empty"><CalendarDays size={25}/><strong>Pilih periode iuran</strong><span>Detail periode dan daftar penerima akan tampil di sini.</span></div>:<>
          <div className="dues-detail-heading"><div><p className="eyebrow">DETAIL PERIODE</p><h2>{selected.nama_periode}</h2><p>{types.find(type=>type.id===selected.jenis_iuran_id)?.nama ?? 'Jenis iuran'} · Jatuh tempo {date(selected.jatuh_tempo)}</p></div><strong>{money(Number(selected.nominal))}<small>per KK</small></strong></div>
          <div className="dues-recipient-heading"><div><h3>Penerima Tagihan</h3><p>{selectedRecipients.length} keluarga dipilih · {families.length} keluarga aktif</p></div><div className="household-search"><Search size={14}/><input value={recipientSearch} onChange={e=>setRecipientSearch(e.target.value)} placeholder="Cari keluarga…"/></div></div>
          <div className="dues-recipient-list">
            {filteredFamilies.map(family=><label className="dues-recipient" key={family.id}><input type="checkbox" checked={selectedRecipients.includes(family.id)} disabled={selected.status!=='draft'} onChange={e=>setSelectedRecipients(current=>e.target.checked?[...current,family.id]:current.filter(id=>id!==family.id))}/><span><strong>{family.kepala_keluarga}</strong><small>Blok {family.blok} · No. {family.nomor_rumah}</small></span></label>)}
            {filteredFamilies.length===0&&<div className="household-empty">Tidak ada keluarga yang cocok.</div>}
          </div>
          {selected.status==='draft'?<div className="dues-actions"><button className="secondary-button" disabled={saving||selectedRecipients.join('|')===savedRecipients.join('|')} onClick={()=>void saveRecipients()}>Simpan Penerima</button><button className="primary-button" disabled={saving||selectedRecipients.length===0||selectedRecipients.join('|')!==savedRecipients.join('|')} onClick={()=>void publishPeriod()}>{saving?'Memproses…':'Terbitkan Tagihan'}</button></div>:<div className="dues-actions"><span className="dues-locked">Penerima dan nominal terkunci setelah diterbitkan.</span>{selected.status==='published'&&<button className="secondary-button" disabled={saving} onClick={()=>void closePeriod()}>Tutup Periode</button>}</div>}
        </>}
      </div>
    </section>
  </div>
}
