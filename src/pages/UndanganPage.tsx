import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "../lib/supabase";

type Setting={nama_portal:string|null;tagline:string|null;rt:string|null;rw:string|null;kelurahan:string|null;kecamatan:string|null;kabupaten:string|null;provinsi:string|null;alamat_surat:string|null};
type Officer={jabatan:string;nama_pengurus:string;is_active:boolean};
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");};
const dateLabel=(v:string)=>v?new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"long",year:"numeric"}).format(new Date(v+"T00:00:00")):"";
const slug=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,55)||"undangan";
const safe=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\x7E]/g," ").replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)");
function makePdf(lines:string[]){
 const commands=["BT","/F1 11 Tf","50 790 Td","15 TL"];
 lines.forEach((line,i)=>{if(i)commands.push("T*");commands.push("("+safe(line)+") Tj");});
 commands.push("ET");
 const stream=commands.join("\n");
 const objects=[
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  "<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream"
 ];
 let pdf="%PDF-1.4\n", offsets=[0];
 objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=(i+1)+" 0 obj\n"+obj+"\nendobj\n";});
 const xref=pdf.length;pdf+="xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n";
 offsets.slice(1).forEach(n=>{pdf+=String(n).padStart(10,"0")+" 00000 n \n";});
 pdf+="trailer\n<< /Size "+(objects.length+1)+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF";
 return new Blob([new TextEncoder().encode(pdf)],{type:"application/pdf"});
}
function wrap(text:string,max=82){const words=text.split(/\s+/);const out:string[]=[];let line="";for(const word of words){if((line+" "+word).trim().length>max&&line){out.push(line);line=word;}else line=(line+" "+word).trim();}if(line)out.push(line);return out;}

export default function UndanganPage({role,onBack,onSignOut}:{role:string|null;onBack:()=>void;onSignOut:()=>void}){
 const allowed=["super_admin","sekretaris"].includes(role??"");
 const [title,setTitle]=useState("Undangan Rapat Warga"),[date,setDate]=useState(today()),[time,setTime]=useState("19:30"),[place,setPlace]=useState(""),[recipient,setRecipient]=useState("Yth. Bapak/Ibu Warga RT 02 RW 03"),[body,setBody]=useState("Dengan hormat,\nKami mengundang Bapak/Ibu untuk hadir dalam kegiatan tersebut. Kehadiran dan partisipasi Bapak/Ibu sangat kami harapkan.");
 const [setting,setSetting]=useState<Setting|null>(null),[officers,setOfficers]=useState<Officer[]>([]),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 useEffect(()=>{let live=true;async function load(){if(!supabase){setLoading(false);return;}const [s,o]=await Promise.all([supabase.from("pengaturan_rt").select("nama_portal,tagline,rt,rw,kelurahan,kecamatan,kabupaten,provinsi,alamat_surat").eq("singleton",true).maybeSingle(),supabase.from("susunan_pengurus_rt").select("jabatan,nama_pengurus,is_active").eq("is_active",true)]);if(!live)return;setSetting(s.data as Setting|null);setOfficers((o.data??[]) as Officer[]);setLoading(false);}void load();return()=>{live=false;};},[]);
 const chair=officers.find(x=>/ketua/i.test(x.jabatan));
 const rt=setting?.rt??"02",rw=setting?.rw??"03",portal=setting?.nama_portal??"RUANG 23";
 const location=[setting?.kelurahan,setting?.kecamatan,setting?.kabupaten].filter(Boolean).join(" · ")||"Kelurahan Pabuaran · Cibinong · Bogor";
 const lines=["RUKUN TETANGGA "+rt+" / RUKUN WARGA "+rw,portal,setting?.alamat_surat??location,"","SURAT UNDANGAN","",recipient,"","Dengan hormat,","Sehubungan dengan akan diselenggarakannya kegiatan:","","Acara       : "+title,"Hari/Tanggal : "+dateLabel(date),"Waktu       : "+time+" WIB","Tempat      : "+place,...wrap(body),"","Demikian undangan ini kami sampaikan. Atas perhatian dan kehadiran","Bapak/Ibu, kami ucapkan terima kasih.","","Hormat kami,","Ketua RT "+rt+" / RW "+rw,"",chair?.nama_pengurus??"Pengurus RT"];
 async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!supabase||!allowed)return;if(!place.trim()||!title.trim()||!date){setError("Lengkapi nama acara, tanggal, dan tempat.");return;}setSaving(true);setError("");setNotice("");const {data:userData}=await supabase.auth.getUser();if(!userData.user){setError("Sesi akun tidak ditemukan. Silakan masuk kembali.");setSaving(false);return;}const blob=makePdf(lines);const filename="Undangan-"+slug(title)+"-"+date+".pdf";const path=userData.user.id+"/"+Date.now()+"-"+filename;const {error:uploadError}=await supabase.storage.from("ruang23-arsip").upload(path,blob,{contentType:"application/pdf",upsert:false});if(uploadError){setError("PDF gagal disimpan: "+uploadError.message);setSaving(false);return;}const {error:insertError}=await supabase.from("arsip_dokumen").insert({judul:title.trim()+" · "+dateLabel(date),jenis_dokumen:"Undangan",storage_path:path,mime_type:"application/pdf",ukuran_byte:blob.size,created_by:userData.user.id});if(insertError){await supabase.storage.from("ruang23-arsip").remove([path]);setError("PDF dibuat, tetapi metadata arsip gagal disimpan: "+insertError.message);setSaving(false);return;}setNotice("Undangan PDF berhasil dibuat dan otomatis disimpan ke Arsip.");setSaving(false);}
 function download(){const blob=makePdf(lines),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="Pratinjau-Undangan-"+date+".pdf";a.click();URL.revokeObjectURL(url);}
 return <section className="page-section invitation-page">
  <div className="page-heading"><div className="family-page-actions"><button className="back-button" type="button" onClick={onBack}>← Beranda</button><button className="text-button" type="button" onClick={onSignOut}>Keluar</button></div><p className="eyebrow">ADMINISTRASI RT</p><h2>Generator Undangan</h2><p className="muted">Buat surat undangan kegiatan warga dan simpan PDF langsung ke Arsip RUANG 23.</p></div>
  {error&&<p className="alert error" role="alert">{error}</p>}{notice&&<p className="alert success" role="status">{notice}</p>}
  {!allowed?<p className="archive-readonly">Pembuatan undangan hanya tersedia untuk Sekretaris dan Super Admin.</p>:<div className="invitation-layout">
   <form className="family-form invitation-form" onSubmit={save}><div className="section-heading"><h3>Detail undangan</h3></div>
    <label>Nama kegiatan<input value={title} onChange={e=>setTitle(e.target.value)} required/></label>
    <div className="form-grid"><label>Tanggal<input type="date" value={date} onChange={e=>setDate(e.target.value)} required/></label><label>Waktu<input type="time" value={time} onChange={e=>setTime(e.target.value)} required/></label></div>
    <label>Tempat kegiatan<input value={place} onChange={e=>setPlace(e.target.value)} placeholder="Contoh: Balai warga / rumah Ketua RT" required/></label>
    <label>Ditujukan kepada<input value={recipient} onChange={e=>setRecipient(e.target.value)} required/></label>
    <label>Isi / keterangan<textarea rows={5} value={body} onChange={e=>setBody(e.target.value)}/></label>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={download} disabled={!date}>Unduh pratinjau PDF</button><button className="primary-button" type="submit" disabled={saving||loading}>{saving?"Menyimpan…":"Buat & Simpan ke Arsip"}</button></div>
    <p className="small-note">PDF dibuat dari data formulir. Tidak ada tabel atau kebijakan database yang diubah.</p>
   </form>
   <article className="invitation-preview"><div className="invitation-paper"><header><strong>RUKUN TETANGGA {rt} · RUKUN WARGA {rw}</strong><h3>{portal}</h3><small>{setting?.alamat_surat??location}</small></header><hr/><h4>SURAT UNDANGAN</h4><p>{recipient}</p><p>Dengan hormat,</p><p>Sehubungan dengan akan diselenggarakannya kegiatan:</p><dl><div><dt>Acara</dt><dd>{title||"—"}</dd></div><div><dt>Hari/Tanggal</dt><dd>{date?dateLabel(date):"—"}</dd></div><div><dt>Waktu</dt><dd>{time} WIB</dd></div><div><dt>Tempat</dt><dd>{place||"—"}</dd></div></dl><p className="invitation-body">{body}</p><p>Demikian undangan ini kami sampaikan. Atas perhatian dan kehadiran Bapak/Ibu, kami ucapkan terima kasih.</p><div className="invitation-sign"><span>Hormat kami,</span><strong>Ketua RT {rt} / RW {rw}</strong><b>{chair?.nama_pengurus??"Pengurus RT"}</b></div></div></article>
  </div>}
  {loading&&<p className="small-note">Memuat kop surat dan data pengurus…</p>}
 </section>;
}
