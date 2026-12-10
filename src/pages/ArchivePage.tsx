import { useEffect, useMemo, useState } from 'react'
import { Archive, Download, FileText, Search, Upload, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type ArchiveItem={id:string;judul:string;jenis_dokumen:string;storage_path:string;mime_type:string;ukuran_byte:number|null;template_id:string|null;metadata:Record<string,unknown>;status:'draft'|'published'|'archived';created_at:string}
type Template={id:string;nama_template:string;jenis_dokumen:string;isi_template:string;is_active:boolean}
const accepted=['application/pdf','image/jpeg','image/png','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
const sizeLabel=(bytes:number|null)=>bytes==null?'—':bytes<1024*1024?Math.max(1,Math.round(bytes/1024))+' KB':(bytes/1024/1024).toFixed(1)+' MB'
const dateLabel=(v:string)=>new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'}).format(new Date(v))
const escapeHtml=(v:string)=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c))

export default function ArchivePage(){
 const [items,setItems]=useState<ArchiveItem[]>([])
 const [templates,setTemplates]=useState<Template[]>([])
 const [loading,setLoading]=useState(true)
 const [saving,setSaving]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [search,setSearch]=useState('')
 const [showUpload,setShowUpload]=useState(false)
 const [file,setFile]=useState<File|null>(null)
 const [title,setTitle]=useState('')
 const [kind,setKind]=useState('Surat')
 const [templateId,setTemplateId]=useState('')
 const [generatedTitle,setGeneratedTitle]=useState('Undangan Kegiatan')
 const [generatedBody,setGeneratedBody]=useState('Dengan hormat,\n\nKami mengundang Bapak/Ibu warga RT 02 RW 03 untuk hadir dalam kegiatan bersama.\n\nHari/Tanggal: [Hari, tanggal]\nWaktu: [Waktu]\nTempat: [Tempat]\n\nDemikian undangan ini disampaikan. Terima kasih atas perhatian dan kehadirannya.')
 async function load(){
  if(!supabase)return
  setLoading(true);setError('')
  const [archiveResult,templateResult]=await Promise.all([
   supabase.from('arsip_dokumen').select('id,judul,jenis_dokumen,storage_path,mime_type,ukuran_byte,template_id,metadata,status,created_at').order('created_at',{ascending:false}).limit(200),
   supabase.from('template_dokumen').select('id,nama_template,jenis_dokumen,isi_template,is_active').eq('is_active',true).order('nama_template'),
  ])
  if(archiveResult.error)setError('Arsip belum dapat dimuat. Periksa koneksi dan hak akses.')
  setItems((archiveResult.data??[]) as ArchiveItem[])
  setTemplates((templateResult.data??[]) as Template[])
  setLoading(false)
 }
 useEffect(()=>{void load()},[])
 const filtered=useMemo(()=>items.filter(x=>(x.judul+' '+x.jenis_dokumen).toLocaleLowerCase('id-ID').includes(search.toLocaleLowerCase('id-ID'))),[items,search])
 function chooseFile(next:File|null){
  setFile(next)
  if(next&&!title)setTitle(next.name.replace(/\.[^.]+$/,''))
  setError('')
 }
 async function upload(){
  if(!supabase||!file)return
  if(!accepted.includes(file.type)){setError('Format berkas tidak didukung. Gunakan PDF, JPG, PNG, DOCX, atau XLSX.');return}
  if(file.size>20*1024*1024){setError('Ukuran berkas maksimal 20 MB.');return}
  if(!title.trim()){setError('Judul dokumen wajib diisi.');return}
  setSaving(true);setError('');setNotice('')
  const user=(await supabase.auth.getUser()).data.user
  if(!user){setError('Sesi login berakhir. Silakan masuk kembali.');setSaving(false);return}
  const ext=file.name.split('.').pop()?.toLowerCase()??'file'
  const path=user.id+'/'+crypto.randomUUID()+'.'+ext
  const storage=supabase.storage.from('ruang23-arsip')
  const stored=await storage.upload(path,file,{contentType:file.type,upsert:false})
  if(stored.error){setError('Berkas gagal diunggah. Periksa peran akun dan koneksi.');setSaving(false);return}
  const inserted=await supabase.from('arsip_dokumen').insert({judul:title.trim(),jenis_dokumen:kind,storage_path:path,mime_type:file.type,ukuran_byte:file.size,template_id:templateId||null,status:'published',metadata:{original_name:file.name}})
  if(inserted.error){
   await storage.remove([path])
   setError('Berkas tersimpan sementara tetapi metadata arsip gagal dicatat. Berkas sementara dibersihkan; periksa hak akses.')
   setSaving(false);return
  }
  setFile(null);setTitle('');setKind('Surat');setShowUpload(false);setSaving(false);setNotice('Dokumen berhasil diarsipkan secara privat.')
  await load()
 }
 async function download(item:ArchiveItem){
  if(!supabase)return
  const {data,error:downloadError}=await supabase.storage.from('ruang23-arsip').createSignedUrl(item.storage_path,60)
  if(downloadError||!data?.signedUrl){setError('Tautan unduhan tidak dapat dibuat. Periksa hak akses arsip.');return}
  window.open(data.signedUrl,'_blank','noopener,noreferrer')
 }
 function useTemplate(id:string){
  setTemplateId(id)
  const template=templates.find(x=>x.id===id)
  if(template){setGeneratedTitle(template.nama_template);setGeneratedBody(template.isi_template)}
 }
 function previewInvitation(){
  const content=escapeHtml(generatedBody).replace(/\n/g,'<br/>')
  const w=window.open('','_blank')
  if(!w){setError('Izinkan pop-up untuk membuka pratinjau undangan.');return}
  w.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${escapeHtml(generatedTitle)}</title><style>body{font-family:Arial,sans-serif;color:#172554;margin:0;padding:35px}header{text-align:center;border-bottom:3px double #172554;padding-bottom:15px}header h1{font-size:19px;margin:0}header p{font-size:12px;margin:5px}main{padding:25px 8px;line-height:1.8;color:#1e293b}h2{text-align:center;font-size:16px;text-decoration:underline}footer{text-align:right;margin-top:55px;font-size:12px}@media print{@page{size:A4;margin:22mm}}</style></head><body><header><h1>RT 02 · RW 03</h1><p>Kelurahan Pabuaran · Kecamatan Cibinong · Kabupaten Bogor</p><p>RUANG 23 · Administrasi & Keuangan RT</p></header><main><h2>${escapeHtml(generatedTitle)}</h2><p>${content}</p></main><footer>Pengurus RT 02 / RW 03</footer><script>window.onload=()=>window.print()<\/script></body></html>`)
  w.document.close()
 }
 return <div className="archive-page">
  <section className="welcome-row"><div><p className="eyebrow">DOKUMEN & ADMINISTRASI</p><h1>Arsip Dokumen</h1><p className="subheading">Simpan surat, undangan, dan dokumen RT secara privat.</p></div><button className="primary-button" onClick={()=>{setShowUpload(v=>!v);setError('')}}><Upload size={16}/> Unggah Dokumen</button></section>
  {error&&<div className="dashboard-alert" role="alert">{error}</div>}
  {notice&&<div className="dues-notice">{notice}</div>}
  <section className="archive-overview"><div><Archive size={19}/><div><strong>{items.length}</strong><span>Dokumen tersimpan</span></div></div><div><FileText size={19}/><div><strong>{templates.length}</strong><span>Template aktif</span></div></div><small>Penyimpanan privat · Maksimal 20 MB per berkas</small></section>
  {showUpload&&<section className="household-form-card archive-upload-card"><div className="form-card-heading"><div><h2>Unggah ke Arsip</h2><p>PDF, JPG, PNG, DOCX, XLSX · maksimal 20 MB.</p></div><button className="plain-icon" onClick={()=>setShowUpload(false)} aria-label="Tutup"><X size={18}/></button></div><div className="household-form"><label>Judul Dokumen<input value={title} maxLength={160} onChange={e=>setTitle(e.target.value)} placeholder="Contoh: Undangan Rapat Warga"/></label><label>Jenis Dokumen<select value={kind} onChange={e=>setKind(e.target.value)}><option>Surat</option><option>Undangan</option><option>Laporan</option><option>Notulen</option><option>Dokumen Lainnya</option></select></label><label>File Dokumen<input type="file" accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx" onChange={e=>chooseFile(e.target.files?.[0]??null)}/></label>{file&&<div className="archive-file-preview"><FileText size={17}/><span>{file.name} · {sizeLabel(file.size)}</span></div>}<div className="form-actions"><button className="secondary-button" onClick={()=>setShowUpload(false)}>Batal</button><button className="primary-button" disabled={saving||!file||!title.trim()} onClick={()=>void upload()}>{saving?'Mengunggah…':'Simpan ke Arsip'}</button></div></div></section>}
  <section className="archive-generator"><div className="archive-generator-heading"><div><p className="eyebrow">PEMBUAT DOKUMEN</p><h2>Generator Undangan</h2><p>Gunakan template untuk membuat undangan, lalu cetak atau simpan sebagai PDF.</p></div><FileText size={21}/></div><div className="household-form"><label>Template (opsional)<select value={templateId} onChange={e=>useTemplate(e.target.value)}><option value="">Undangan sederhana</option>{templates.map(t=><option key={t.id} value={t.id}>{t.nama_template}</option>)}</select></label><label>Judul Undangan<input value={generatedTitle} maxLength={160} onChange={e=>setGeneratedTitle(e.target.value)}/></label><label>Isi Undangan<textarea rows={7} value={generatedBody} onChange={e=>setGeneratedBody(e.target.value)}/></label><button className="primary-button" onClick={previewInvitation}>Pratinjau & Cetak PDF</button><small className="payment-security-note">Setelah PDF disimpan dari dialog cetak, unggah PDF tersebut melalui form Arsip Dokumen agar tersimpan permanen.</small></div></section>
  <section className="household-list-card"><div className="household-list-heading"><div><h2>Dokumen Tersimpan</h2><p>{filtered.length} dokumen ditampilkan</p></div><div className="household-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari dokumen…"/></div></div>
   {loading?<div className="household-empty">Memuat arsip…</div>:filtered.length===0?<div className="household-empty"><Archive size={25}/><strong>{items.length?'Dokumen tidak ditemukan':'Belum ada dokumen'}</strong><span>{items.length?'Coba kata kunci lain.':'Unggah dokumen pertama atau buat undangan baru.'}</span></div>:<div className="archive-list">{filtered.map(item=><article className="archive-row" key={item.id}><div className="archive-file-icon"><FileText size={18}/></div><div className="archive-row-copy"><strong>{item.judul}</strong><small>{item.jenis_dokumen} · {sizeLabel(item.ukuran_byte)} · {dateLabel(item.created_at)}</small></div><button className="secondary-button" onClick={()=>void download(item)}><Download size={14}/> Unduh</button></article>)}</div>}
  </section>
 </div>
}
