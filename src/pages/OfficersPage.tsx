import { useEffect, useState } from 'react'
import { Plus, Users, Save, X, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Officer = { id:string; kode_jabatan:string; jabatan:string; nama_pengurus:string; urutan:number; tampil_tanda_tangan:boolean; is_active:boolean; profile_id:string|null }
const blank = { kode_jabatan:'', jabatan:'', nama_pengurus:'', urutan:0, tampil_tanda_tangan:false, is_active:true, profile_id:'' }
export default function OfficersPage() {
 const [rows,setRows]=useState<Officer[]>([]),[form,setForm]=useState(blank),[editing,setEditing]=useState<string|null>(null),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[canManage,setCanManage]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 async function load(){ if(!supabase)return; setLoading(true); const user=(await supabase.auth.getUser()).data.user; if(!user){setError('Sesi tidak ditemukan.');setLoading(false);return}
  const [data,roles]=await Promise.all([supabase.from('susunan_pengurus_rt').select('id,kode_jabatan,jabatan,nama_pengurus,urutan,tampil_tanda_tangan,is_active,profile_id').order('urutan'),supabase.from('user_roles').select('role').eq('user_id',user.id)])
  if(data.error)setError('Data pengurus belum dapat dimuat. Periksa kebijakan akses database.');else setRows(data.data??[])
  setCanManage(Boolean(roles.data?.some(x=>['super_admin','sekretaris'].includes(x.role))));setLoading(false)
 }
 useEffect(()=>{void load()},[])
 function reset(){setForm(blank);setEditing(null)}
 async function save(){if(!supabase||!canManage)return; if(!form.kode_jabatan.trim()||!form.jabatan.trim()||!form.nama_pengurus.trim()){setError('Kode jabatan, jabatan, dan nama wajib diisi.');return}
  setSaving(true);setError('');setNotice('');const user=(await supabase.auth.getUser()).data.user
  const payload={kode_jabatan:form.kode_jabatan.trim().toUpperCase(),jabatan:form.jabatan.trim(),nama_pengurus:form.nama_pengurus.trim(),urutan:Number(form.urutan),tampil_tanda_tangan:form.tampil_tanda_tangan,is_active:form.is_active,profile_id:form.profile_id||null,updated_by:user?.id}
  const result=editing?await supabase.from('susunan_pengurus_rt').update(payload).eq('id',editing):await supabase.from('susunan_pengurus_rt').insert({...payload,created_by:user?.id})
  if(result.error)setError('Belum tersimpan. Periksa izin Sekretaris/Super Admin dan pastikan kode jabatan unik.');else{setNotice('Susunan pengurus berhasil disimpan.');reset();await load()}setSaving(false)
 }
 return <div className="settings-page"><section className="welcome-row"><div><p className="eyebrow">ADMINISTRASI RT</p><h1>Susunan Pengurus</h1><p className="subheading">Kelola jabatan, nama pengurus, dan penanda tangan dokumen.</p></div><span className="settings-shield"><ShieldCheck size={16}/>Sekretaris / Super Admin</span></section>
 {error&&<div className="dashboard-alert">{error}</div>}{notice&&<div className="dues-notice">{notice}</div>}
 {canManage&&<section className="household-form-card"><div className="form-card-heading"><div><h2><Plus size={18}/> {editing?'Ubah Pengurus':'Tambah Pengurus'}</h2><p>Hubungkan akun hanya jika pengurus memiliki akun RUANG 23.</p></div></div>
 <div className="household-form settings-form">
 <div className="settings-field-pair"><label>Kode Jabatan<input value={form.kode_jabatan} onChange={e=>setForm({...form,kode_jabatan:e.target.value})} placeholder="KETUA_RT"/></label><label>Urutan<input type="number" min="0" value={form.urutan} onChange={e=>setForm({...form,urutan:Number(e.target.value)})}/></label></div>
 <label>Nama Jabatan<input value={form.jabatan} onChange={e=>setForm({...form,jabatan:e.target.value})} placeholder="Ketua RT"/></label>
 <label>Nama Pengurus<input value={form.nama_pengurus} onChange={e=>setForm({...form,nama_pengurus:e.target.value})} placeholder="Nama lengkap"/></label>
 <label>ID akun profil (opsional)<input value={form.profile_id} onChange={e=>setForm({...form,profile_id:e.target.value})} placeholder="UUID profil Supabase"/></label>
 <label className="settings-check"><input type="checkbox" checked={form.tampil_tanda_tangan} onChange={e=>setForm({...form,tampil_tanda_tangan:e.target.checked})}/> Ditampilkan sebagai penanda tangan surat</label>
 <label className="settings-check"><input type="checkbox" checked={form.is_active} onChange={e=>setForm({...form,is_active:e.target.checked})}/> Jabatan aktif</label>
 </div><div className="settings-footer"><span>Perubahan dicatat oleh akun yang sedang masuk.</span><div className="settings-actions">{editing&&<button className="secondary-button" onClick={reset}><X size={15}/> Batal</button>}<button className="primary-button" disabled={saving} onClick={()=>void save()}><Save size={15}/>{saving?'Menyimpan…':'Simpan Pengurus'}</button></div></div></section>}
 <section className="activity-card"><div className="section-heading"><div><h2>Daftar Pengurus RT</h2><p>{rows.filter(x=>x.is_active).length} jabatan aktif</p></div></div>{loading?<div className="empty-state">Memuat data…</div>:rows.length?<div className="officer-list">{rows.map(x=><article className="officer-row" key={x.id}><div className="avatar"><Users size={16}/></div><div className="activity-copy"><strong>{x.jabatan}</strong><span>{x.nama_pengurus} · {x.kode_jabatan}{x.tampil_tanda_tangan?' · Penanda tangan':''}</span></div><span className={x.is_active?'status-active':'status-inactive'}>{x.is_active?'Aktif':'Nonaktif'}</span>{canManage&&<button className="secondary-button" onClick={()=>{setEditing(x.id);setForm({...x,profile_id:x.profile_id??''});window.scrollTo({top:0,behavior:'smooth'})}}>Ubah</button>}</article>)}</div>:<div className="empty-state"><Users size={22}/><strong>Belum ada susunan pengurus</strong><span>Tambahkan Ketua RT, Sekretaris, Bendahara, dan jabatan lainnya.</span></div>}</section></div>
}
