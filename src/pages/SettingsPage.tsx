import { useEffect, useState } from 'react'
import { Building2, CheckCircle2, Save, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Settings = {
  nama_portal: string
  tagline: string
  rt: string
  rw: string
  kelurahan: string
  kecamatan: string
  kabupaten: string
  provinsi: string
  alamat_surat: string | null
  kontak_rt: string | null
}

const emptySettings: Settings = {
  nama_portal: 'RUANG 23',
  tagline: 'Administrasi & Keuangan RT',
  rt: '02',
  rw: '03',
  kelurahan: 'Pabuaran',
  kecamatan: 'Cibinong',
  kabupaten: 'Bogor',
  provinsi: 'Jawa Barat',
  alamat_surat: '',
  kontak_rt: '',
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings>(emptySettings)
  const [canEdit, setCanEdit] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase) return
      setLoading(true)
      const user = (await supabase.auth.getUser()).data.user
      if (!user) {
        if (active) { setError('Sesi login tidak ditemukan. Silakan masuk kembali.'); setLoading(false) }
        return
      }
      const [settingsResult, rolesResult] = await Promise.all([
        supabase.from('pengaturan_rt').select('nama_portal,tagline,rt,rw,kelurahan,kecamatan,kabupaten,provinsi,alamat_surat,kontak_rt').eq('singleton', true).maybeSingle(),
        supabase.from('user_roles').select('role').eq('user_id', user.id),
      ])
      if (!active) return
      if (settingsResult.error) setError('Pengaturan belum dapat dimuat. Periksa koneksi dan hak akses database.')
      else if (settingsResult.data) setSettings({ ...emptySettings, ...settingsResult.data })
      setCanEdit(Boolean(rolesResult.data?.some(row => row.role === 'super_admin')))
      if (rolesResult.error) setError('Hak akses belum dapat diverifikasi. Pengaturan dibuka dalam mode baca saja.')
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [])

  function change<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings(current => ({ ...current, [key]: value }))
    setNotice('')
  }

  async function save() {
    if (!supabase || !canEdit) return
    setSaving(true); setError(''); setNotice('')
    const user = (await supabase.auth.getUser()).data.user
    if (!user) { setError('Sesi login berakhir. Silakan masuk kembali.'); setSaving(false); return }
    const { error: saveError } = await supabase.from('pengaturan_rt').update({
      nama_portal: settings.nama_portal.trim(),
      tagline: settings.tagline.trim(),
      rt: settings.rt.trim(),
      rw: settings.rw.trim(),
      kelurahan: settings.kelurahan.trim(),
      kecamatan: settings.kecamatan.trim(),
      kabupaten: settings.kabupaten.trim(),
      provinsi: settings.provinsi.trim(),
      alamat_surat: settings.alamat_surat?.trim() || null,
      kontak_rt: settings.kontak_rt?.trim() || null,
      updated_by: user.id,
    }).eq('singleton', true)
    if (saveError) setError('Perubahan belum tersimpan. Periksa hak akses Super Admin dan coba kembali.')
    else setNotice('Identitas RUANG 23 berhasil disimpan.')
    setSaving(false)
  }

  const field = (label: string, key: keyof Settings, placeholder = '') => (
    <label key={key}>{label}
      <input value={settings[key] ?? ''} onChange={event => change(key, event.target.value)} placeholder={placeholder} disabled={!canEdit || loading} />
    </label>
  )

  return <div className="settings-page">
    <section className="welcome-row">
      <div><p className="eyebrow">KONFIGURASI PORTAL</p><h1>Pengaturan RUANG 23</h1><p className="subheading">Kelola identitas RT yang digunakan pada portal dan kop surat.</p></div>
      <div className="settings-shield"><ShieldCheck size={17}/><span>Pengaturan terbatas</span></div>
    </section>
    {error && <div className="dashboard-alert" role="alert">{error}</div>}
    {notice && <div className="dues-notice"><CheckCircle2 size={16}/>{notice}</div>}
    <section className="household-form-card">
      <div className="form-card-heading"><div><h2><Building2 size={18}/> Identitas Wilayah</h2><p>Informasi ini menjadi acuan tampilan portal dan dokumen resmi.</p></div></div>
      {loading ? <div className="empty-state">Memuat pengaturan…</div> : <>
        <div className="household-form settings-form">
          {field('Nama Portal', 'nama_portal')}
          {field('Tagline', 'tagline')}
          <div className="settings-field-pair">{field('Nomor RT', 'rt')}{field('Nomor RW', 'rw')}</div>
          {field('Kelurahan / Desa', 'kelurahan')}
          {field('Kecamatan', 'kecamatan')}
          <div className="settings-field-pair">{field('Kabupaten / Kota', 'kabupaten')}{field('Provinsi', 'provinsi')}</div>
          {field('Alamat untuk Kop Surat', 'alamat_surat', 'Alamat sekretariat atau wilayah RT')}
          {field('Kontak RT (opsional)', 'kontak_rt', 'Nomor WhatsApp pengurus')}
        </div>
        <div className="settings-footer">
          <span>{canEdit ? 'Hanya Super Admin yang dapat mengubah identitas portal.' : 'Mode baca saja. Hubungi Super Admin untuk mengubah pengaturan.'}</span>
          {canEdit && <button className="primary-button" disabled={saving} onClick={() => void save()}><Save size={16}/>{saving ? 'Menyimpan…' : 'Simpan Pengaturan'}</button>}
        </div>
      </>}
    </section>
    <section className="settings-note"><ShieldCheck size={17}/><p>Perubahan di sini tidak mengubah data keluarga, tagihan, maupun transaksi keuangan. Setiap perubahan mengikuti kebijakan akses database RUANG 23.</p></section>
  </div>
}
