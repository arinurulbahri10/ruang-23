import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";
import AppIcon from "../components/AppIcon";

type Setting={nama_portal:string|null;tagline:string|null;rt:string|null;rw:string|null;kelurahan:string|null;kecamatan:string|null;kabupaten:string|null;provinsi:string|null;alamat_surat:string|null};
type Officer={jabatan:string;nama_pengurus:string;is_active:boolean};
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");};
const dateLabel=(v:string)=>v?new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"long",year:"numeric"}).format(new Date(v+"T00:00:00")):"";
const slug=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,55)||"undangan";
const safe=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/[–—]/g,"-").replace(/…/g,"...").replace(/[•·]/g,"-").replace(/[^\x20-\x7E]/g," ").replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)");
function makePdf(lines:string[]){
 const prepared=lines.flatMap((line)=>line===""?[""]:wrap(line,88));
 const pages:string[][]=[];
 for(let i=0;i<prepared.length;i+=43)pages.push(prepared.slice(i,i+43));
 if(!pages.length)pages.push([]);
 const objects:string[]=[
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids ["+pages.map((_,i)=>(6+i*2)+" 0 R").join(" ")+"] /Count "+pages.length+" >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>"
 ];
 pages.forEach((page,i)=>{
  const pageId=6+i*2, streamId=pageId+1;
  const commands:string[]=["q","0.09 0.16 0.33 rg","50 790 495 2 re f","Q","BT","/F2 10 Tf","50 810 Td","(RUKUN TETANGGA 02 / RUKUN WARGA 03) Tj","ET","BT","/F2 17 Tf","50 765 Td","(RUANG 23) Tj","ET","BT","/F2 13 Tf","50 735 Td","(SURAT UNDANGAN) Tj","ET","0.09 0.16 0.33 RG","1 w","50 720 m","545 720 l","S"];
  let y=690;
  page.forEach((line)=>{
   if(line===""){y-=10;return;}
   const font=(line==="SURAT UNDANGAN"||line.startsWith("Acara")||line.startsWith("Hari/Tanggal")||line.startsWith("Waktu")||line.startsWith("Tempat"))?"/F2":"/F1";
   commands.push("BT",font+" 10 Tf","50 "+y+" Td","("+safe(line)+") Tj","ET");
   y-=15;
  });
  commands.push("BT","/F3 8 Tf","50 32 Td","(Administrasi dan Keuangan RT 02 / RW 03) Tj","ET");
  const stream=commands.join("\n");
  objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents "+streamId+" 0 R >>");
  objects.push("<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream");
 });
 let pdf="%PDF-1.4\n",offsets=[0];
 objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=(i+1)+" 0 obj\n"+obj+"\nendobj\n";});
 const xref=pdf.length;
 pdf+="xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n";
 offsets.slice(1).forEach(n=>{pdf+=String(n).padStart(10,"0")+" 00000 n \n";});
 pdf+="trailer\n<< /Size "+(objects.length+1)+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF";
 return new Blob([new TextEncoder().encode(pdf)],{type:"application/pdf"});
}
function wrap(text:string,max=82){const words=text.split(/\s+/);const out:string[]=[];let line="";for(const raw of words){let word=raw;while(word.length>max){if(line){out.push(line);line="";}out.push(word.slice(0,max));word=word.slice(max);}if(!word)continue;if((line+" "+word).trim().length>max&&line){out.push(line);line=word;}else line=(line+" "+word).trim();}if(line)out.push(line);return out;}

export default function UndanganPage({userId,role,onBack}:{userId:string;role:string|null;onBack:()=>void}){
 const {can_view:canViewInvitation,can_add:canAddInvitation,permissionLoading:invitationPermissionLoading}=useModulePermission("undangan",userId,role==="super_admin");
 const {can_view:canViewArchive,can_add:canAddArchive,permissionLoading:archivePermissionLoading}=useModulePermission("arsip",userId,role==="super_admin");
 const {can_view:canViewSettings,permissionLoading:settingsPermissionLoading}=useModulePermission("pengaturan",userId,role==="super_admin");
 const allowed=["super_admin","sekretaris"].includes(role??"")&&canViewInvitation&&canAddInvitation&&canViewArchive&&canAddArchive&&canViewSettings;
 const [title,setTitle]=useState("Undangan Rapat Warga"),[date,setDate]=useState(today()),[time,setTime]=useState("19:30"),[place,setPlace]=useState(""),[recipient,setRecipient]=useState("Yth. Bapak/Ibu Warga RT 02 RW 03"),[body,setBody]=useState("Dengan hormat,\nKami mengundang Bapak/Ibu untuk hadir dalam kegiatan tersebut. Kehadiran dan partisipasi Bapak/Ibu sangat kami harapkan.");
 const [setting,setSetting]=useState<Setting|null>(null),[officers,setOfficers]=useState<Officer[]>([]),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 useEffect(()=>{let live=true;if(invitationPermissionLoading||archivePermissionLoading||settingsPermissionLoading)return()=>{live=false;};if(!allowed){setLoading(false);return()=>{live=false;};}async function load(){if(!supabase){setError("Koneksi Supabase belum tersedia.");setLoading(false);return;}try{const [s,o]=await Promise.all([supabase.from("pengaturan_rt").select("nama_portal,tagline,rt,rw,kelurahan,kecamatan,kabupaten,provinsi,alamat_surat").eq("singleton",true).maybeSingle(),supabase.from("susunan_pengurus_rt").select("jabatan,nama_pengurus,is_active").eq("is_active",true)]);if(!live)return;if(s.error||o.error)throw s.error??o.error;setSetting(s.data as Setting|null);setOfficers((o.data??[]) as Officer[]);}catch{if(live)setError("Kop surat atau susunan pengurus belum dapat dimuat. Periksa koneksi dan izin modul Pengaturan.");}finally{if(live)setLoading(false);}}void load();return()=>{live=false;};},[allowed,invitationPermissionLoading,archivePermissionLoading,settingsPermissionLoading]);
 const chair=officers.find(x=>/ketua/i.test(x.jabatan));
 const rt=setting?.rt??"02",rw=setting?.rw??"03",portal=setting?.nama_portal??"RUANG 23";
 const location=[setting?.kelurahan,setting?.kecamatan,setting?.kabupaten].filter(Boolean).join(" · ")||"Kelurahan Pabuaran · Cibinong · Bogor";
 const lines=[setting?.alamat_surat??location,"",recipient,"","Dengan hormat,","Sehubungan dengan akan diselenggarakannya kegiatan:","","Acara       : "+title,"Hari/Tanggal : "+dateLabel(date),"Waktu       : "+time+" WIB","Tempat      : "+place,...wrap(body),"","Demikian undangan ini kami sampaikan. Atas perhatian dan kehadiran","Bapak/Ibu, kami ucapkan terima kasih.","","Hormat kami,","Ketua RT "+rt+" / RW "+rw,"",chair?.nama_pengurus??"Pengurus RT"];
 async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!supabase||!allowed)return;if(!place.trim()||!title.trim()||!date){setError("Lengkapi nama acara, tanggal, dan tempat.");return;}setSaving(true);setError("");setNotice("");let uploadedPath:string|null=null;
 try{const {data:userData,error:userError}=await supabase.auth.getUser();if(userError)throw userError;if(!userData.user)throw new Error("Sesi akun tidak ditemukan. Silakan masuk kembali.");const blob=makePdf(lines);const filename="Undangan-"+slug(title)+"-"+date+".pdf";const path=userData.user.id+"/"+Date.now()+"-"+filename;
 const {error:uploadError}=await supabase.storage.from("ruang23-arsip").upload(path,blob,{contentType:"application/pdf",upsert:false});if(uploadError)throw uploadError;uploadedPath=path;
 const {error:insertError}=await supabase.from("arsip_dokumen").insert({judul:title.trim()+" · "+dateLabel(date),jenis_dokumen:"Undangan",storage_path:path,mime_type:"application/pdf",ukuran_byte:blob.size,created_by:userData.user.id});if(insertError)throw insertError;
 uploadedPath=null;setNotice("Undangan PDF berhasil dibuat dan otomatis disimpan ke Arsip.");
 }catch(err){let cleanupFailed=false;if(uploadedPath){try{const {error:cleanupError}=await supabase.storage.from("ruang23-arsip").remove([uploadedPath]);cleanupFailed=!!cleanupError;}catch{cleanupFailed=true;}}setError(cleanupFailed?"Undangan gagal dicatat dan file sementara belum dapat dibersihkan. Periksa Arsip sebelum mencoba lagi.":"Undangan gagal disimpan: "+(err instanceof Error?err.message:"Periksa koneksi dan hak akses."));}finally{setSaving(false);}
 }
 function download(){const blob=makePdf(lines),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="Pratinjau-Undangan-"+date+".pdf";document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <section className="page-section invitation-page">
  <div className="page-heading"><div className="family-page-actions"><button className="back-button" type="button" onClick={onBack}><AppIcon name="arrow-left" size={16} /> Beranda</button></div><div className="page-title-row"><span className="page-title-icon" aria-hidden="true"><AppIcon name="mail" size={23} /></span><div><p className="eyebrow">ADMINISTRASI RT</p><h2>Generator Undangan</h2><p className="muted">Buat undangan kegiatan warga dan simpan PDF ke Arsip.</p></div></div></div>
  {error&&<p className="alert error" role="alert">{error}</p>}{notice&&<p className="alert success" role="status">{notice}</p>}
  {invitationPermissionLoading||archivePermissionLoading||settingsPermissionLoading?<p className="small-note">Memeriksa izin pembuatan undangan dan penyimpanan arsip…</p>:!allowed?<p className="archive-readonly">Akses pembuatan undangan belum diizinkan. Pastikan peran dan izin modul Undangan serta Arsip sudah diberikan oleh Super Admin.</p>:<div className="invitation-layout">
   <form className="family-form invitation-form" onSubmit={save}><div className="section-heading"><h3>Detail undangan</h3></div>
    <label>Nama kegiatan<input value={title} onChange={e=>setTitle(e.target.value)} required/></label>
    <div className="form-grid"><label>Tanggal<input type="date" value={date} onChange={e=>setDate(e.target.value)} required/></label><label>Waktu<input type="time" value={time} onChange={e=>setTime(e.target.value)} required/></label></div>
    <label>Tempat kegiatan<input value={place} onChange={e=>setPlace(e.target.value)} placeholder="Contoh: Balai warga / rumah Ketua RT" required/></label>
    <label>Ditujukan kepada<input value={recipient} onChange={e=>setRecipient(e.target.value)} required/></label>
    <label>Isi / keterangan<textarea rows={5} value={body} onChange={e=>setBody(e.target.value)}/></label>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={download} disabled={!date}><AppIcon name="file-down" size={17} /> Unduh pratinjau PDF</button><button className="primary-button" type="submit" disabled={saving||loading}>{saving?"Menyimpan…":"Buat & Simpan ke Arsip"}</button></div>
    <p className="small-note">PDF dibuat dari data formulir. Tidak ada tabel atau kebijakan database yang diubah.</p>
   </form>
   <article className="invitation-preview"><div className="invitation-paper"><header><strong>RUKUN TETANGGA {rt} · RUKUN WARGA {rw}</strong><h3>{portal}</h3><small>{setting?.alamat_surat??location}</small></header><hr/><h4>SURAT UNDANGAN</h4><p>{recipient}</p><p>Dengan hormat,</p><p>Sehubungan dengan akan diselenggarakannya kegiatan:</p><dl><div><dt>Acara</dt><dd>{title||"—"}</dd></div><div><dt>Hari/Tanggal</dt><dd>{date?dateLabel(date):"—"}</dd></div><div><dt>Waktu</dt><dd>{time} WIB</dd></div><div><dt>Tempat</dt><dd>{place||"—"}</dd></div></dl><p className="invitation-body">{body}</p><p>Demikian undangan ini kami sampaikan. Atas perhatian dan kehadiran Bapak/Ibu, kami ucapkan terima kasih.</p><div className="invitation-sign"><span>Hormat kami,</span><strong>Ketua RT {rt} / RW {rw}</strong><b>{chair?.nama_pengurus??"Pengurus RT"}</b></div></div></article>
  </div>}
  {loading&&<p className="small-note">Memuat kop surat dan data pengurus…</p>}
 </section>;
}
