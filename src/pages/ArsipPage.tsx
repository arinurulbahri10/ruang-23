import { useCallback,useEffect,useState } from "react";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";
type Doc={id:string;judul:string;jenis_dokumen:string;storage_path:string;mime_type:string;ukuran_byte:number|null;status:"draft"|"published"|"archived";created_at:string};
const allowed=["application/pdf","image/jpeg","image/png","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
const maxSize=20*1024*1024;
const dateLabel=(s:string)=>new Intl.DateTimeFormat("id-ID",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(s));
const sizeLabel=(n:number|null)=>!n?"Ukuran tidak diketahui":n<1024*1024?Math.ceil(n/1024)+" KB":(n/1024/1024).toFixed(1)+" MB";
const canEdit=(role:string|null)=>["super_admin","sekretaris"].includes(role??"");
export default function ArsipPage({userId,role,onBack,onSignOut}:{userId:string;role:string|null;onBack:()=>void;onSignOut:()=>void}){
 const {can_view:canView,can_add:canAdd,permissionLoading}=useModulePermission("arsip",userId,role==="super_admin");
 const [docs,setDocs]=useState<Doc[]>([]),[title,setTitle]=useState(""),[kind,setKind]=useState("Surat"),[file,setFile]=useState<File|null>(null),[filter,setFilter]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const load=useCallback(async()=>{if(!supabase){setLoading(false);return;}setLoading(true);setError("");const {data,error:err}=await supabase.from("arsip_dokumen").select("id,judul,jenis_dokumen,storage_path,mime_type,ukuran_byte,status,created_at").order("created_at",{ascending:false}).limit(300);if(err){setError("Arsip belum dapat dimuat. Periksa koneksi dan hak akses.");setDocs([]);}else setDocs((data??[]) as Doc[]);setLoading(false);},[]);
 useEffect(()=>{void load();},[load]);
 const visible=docs.filter(d=>(!filter||d.jenis_dokumen===filter));
 async function upload(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(!supabase||!canEdit(role)||!canAdd||!canView||!file)return;if(!title.trim()){setError("Isi judul dokumen terlebih dahulu.");return;}if(!allowed.includes(file.type)){setError("Format file harus PDF, JPG, PNG, DOCX, atau XLSX.");return;}if(file.size>maxSize){setError("Ukuran file melebihi batas 20 MB.");return;}
 setSaving(true);setError("");setNotice("");const {data:userData}=await supabase.auth.getUser();if(!userData.user){setError("Sesi akun tidak ditemukan. Silakan masuk kembali.");setSaving(false);return;}
 const safeName=file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g,"-").slice(-100);const path=userData.user.id+"/"+Date.now()+"-"+safeName;
 const {error:storageError}=await supabase.storage.from("ruang23-arsip").upload(path,file,{contentType:file.type,upsert:false});
 if(storageError){setError("File gagal diunggah: "+storageError.message);setSaving(false);return;}
 const {error:insertError}=await supabase.from("arsip_dokumen").insert({judul:title.trim(),jenis_dokumen:kind,storage_path:path,mime_type:file.type,ukuran_byte:file.size,created_by:userData.user.id});
 if(insertError){await supabase.storage.from("ruang23-arsip").remove([path]);setError("File tersimpan sementara, tetapi data arsip gagal dicatat: "+insertError.message);}
 else{setNotice("Dokumen berhasil ditambahkan ke arsip.");setTitle("");setFile(null);const input=document.getElementById("archive-file") as HTMLInputElement|null;if(input)input.value="";await load();}
 setSaving(false);
 }
 async function openDoc(doc:Doc){if(!supabase)return;const {data,error:err}=await supabase.storage.from("ruang23-arsip").createSignedUrl(doc.storage_path,60);if(err||!data?.signedUrl){setError("Dokumen belum dapat dibuka. Periksa akses penyimpanan.");return;}window.open(data.signedUrl,"_blank","noopener,noreferrer");}
 return <section className="page-section archive-page">
  <div className="page-heading"><div className="family-page-actions"><button className="back-button" type="button" onClick={onBack}>← Beranda</button><button className="text-button" type="button" onClick={onSignOut}>Keluar</button></div><p className="eyebrow">DOKUMEN RT</p><h2>Arsip</h2><p className="muted">Simpan dan temukan kembali dokumen penting RT dengan akses sesuai peran pengurus.</p></div>
  {error&&<p className="alert error" role="alert">{error}</p>}{notice&&<p className="alert success" role="status">{notice}</p>}
  {permissionLoading?<div className="empty-state">Memeriksa hak akses arsip…</div>:!canView?<p className="archive-readonly">Akun ini belum memiliki izin melihat Arsip. Hubungi Super Admin.</p>:<>
  {canEdit(role)&&canAdd&&<form className="family-form archive-form" onSubmit={upload}><div className="section-heading"><h3>Tambah dokumen</h3><span className="small-note">Maksimal 20 MB</span></div><div className="form-grid"><label className="full-field">Judul dokumen<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Contoh: Surat Undangan Rapat Warga" required/></label><label>Jenis dokumen<select value={kind} onChange={e=>setKind(e.target.value)}><option>Surat</option><option>Undangan</option><option>Laporan</option><option>Keputusan</option><option>Administrasi</option><option>Lainnya</option></select></label><label className="full-field">Pilih file<input id="archive-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e=>setFile(e.target.files?.[0]??null)} required/></label></div><p className="small-note">Format: PDF, JPG, PNG, DOCX, XLSX. Dokumen disimpan pada penyimpanan privat.</p><div className="form-actions"><button className="primary-button" type="submit" disabled={saving||!file}>{saving?"Mengunggah…":"Simpan ke Arsip"}</button></div></form>}
  {!canEdit(role)&&<p className="archive-readonly">Akses lihat saja. Penambahan dokumen hanya tersedia untuk Sekretaris dan Super Admin.</p>}
  <div className="archive-toolbar"><label>Jenis dokumen<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Semua jenis</option>{["Surat","Undangan","Laporan","Keputusan","Administrasi","Lainnya"].map(x=><option key={x}>{x}</option>)}</select></label><button className="secondary-button" type="button" onClick={()=>void load()} disabled={loading}>↻ Perbarui</button></div>
  <section className="payment-history archive-list"><div className="section-heading"><div><p className="eyebrow">PENYIMPANAN DOKUMEN</p><h3>Daftar arsip</h3></div><span className="small-note">{visible.length} dokumen</span></div>
   {loading?<div className="empty-state">Memuat arsip…</div>:!visible.length?<div className="empty-state">Belum ada dokumen untuk ditampilkan.</div>:visible.map(doc=><div className="archive-row" key={doc.id}><div className="archive-file-icon">{doc.mime_type==="application/pdf"?"PDF":doc.mime_type.startsWith("image/")?"IMG":doc.mime_type.includes("spreadsheet")?"XLS":"DOC"}</div><div className="archive-file-info"><strong>{doc.judul}</strong><small>{doc.jenis_dokumen} · {dateLabel(doc.created_at)} · {sizeLabel(doc.ukuran_byte)}</small></div><button className="text-button" type="button" onClick={()=>void openDoc(doc)}>Buka</button></div>)}
  </section>
  </>}
 </section>;
}
