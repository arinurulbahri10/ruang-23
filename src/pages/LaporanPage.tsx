import { useCallback, useEffect, useMemo, useState } from "react";
import { downloadXlsx } from "../lib/xlsx";
import { supabase } from "../lib/supabase";
import { useModulePermission } from "../hooks/useModulePermission";
import AppIcon from "../components/AppIcon";

type Direction = "income" | "expense";
type Transaction = { id:string; tanggal_transaksi:string; arah:Direction; nominal:number; deskripsi:string; kategori:string|null; nama_pencatat:string|null };
type Setting = { nama_portal:string|null; tagline:string|null; rt:string|null; rw:string|null; kelurahan:string|null; kecamatan:string|null; kabupaten:string|null; provinsi:string|null; alamat_surat:string|null };
type Officer = { jabatan:string; nama_pengurus:string; urutan:number; is_active:boolean; tampil_tanda_tangan:boolean };
const money=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
const todayMonth=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");};
const dateLabel=(s:string)=>new Intl.DateTimeFormat("id-ID",{day:"2-digit",month:"long",year:"numeric"}).format(new Date(s+"T00:00:00"));
const monthName=(v:string)=>{const [y,m]=v.split("-").map(Number);return new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric"}).format(new Date(y,m-1,1));};

export default function LaporanPage({userId,role,onBack}:{userId:string;role:string|null;onBack:()=>void}) {
 const { can_view: canView, can_export: canExport, permissionLoading } = useModulePermission("laporan", userId, role === "super_admin");
 const [month,setMonth]=useState(todayMonth()),[rows,setRows]=useState<Transaction[]>([]),[setting,setSetting]=useState<Setting|null>(null),[officers,setOfficers]=useState<Officer[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const load=useCallback(async()=>{
  if(!supabase){setRows([]);setSetting(null);setOfficers([]);setError("Koneksi database belum tersedia. Laporan belum dapat dimuat.");setLoading(false);return;}
  setLoading(true);setError("");
  try {
   const [y,m]=month.split("-").map(Number);
   const next=m===12?(y+1)+"-01-01":y+"-"+String(m+1).padStart(2,"0")+"-01";
   const [config,management]=await Promise.all([
    supabase.from("pengaturan_rt").select("nama_portal,tagline,rt,rw,kelurahan,kecamatan,kabupaten,provinsi,alamat_surat").eq("singleton",true).maybeSingle(),
    supabase.from("susunan_pengurus_rt").select("jabatan,nama_pengurus,urutan,is_active,tampil_tanda_tangan").eq("is_active",true).order("urutan",{ascending:true})
   ]);
   const allRows:Transaction[]=[];
   const pageSize=1000;
   for(let offset=0;;offset+=pageSize){
    const {data,error:txError}=await supabase.from("v_buku_kas").select("id,tanggal_transaksi,arah,nominal,deskripsi,kategori,nama_pencatat,created_at").gte("tanggal_transaksi",month+"-01").lt("tanggal_transaksi",next).order("tanggal_transaksi",{ascending:true}).order("created_at",{ascending:true}).range(offset,offset+pageSize-1);
    if(txError)throw txError;
    const page=(data??[]) as Transaction[];
    allRows.push(...page);
    if(page.length<pageSize)break;
   }
   setRows(allRows);
   if(config.error||management.error)setError("Transaksi dimuat, tetapi sebagian identitas atau susunan pengurus belum dapat dibaca.");
   setSetting((config.data??null) as Setting|null);setOfficers((management.data??[]) as Officer[]);
  } catch {
   setRows([]);setSetting(null);setOfficers([]);
   setError("Koneksi terputus saat memuat laporan. Silakan coba lagi.");
  } finally { setLoading(false); }
 },[month]);
 useEffect(()=>{if(!permissionLoading&&canView)void load();},[load,permissionLoading,canView]);
 const income=useMemo(()=>rows.filter(x=>x.arah==="income").reduce((s,x)=>s+Number(x.nominal),0),[rows]);
 const expense=useMemo(()=>rows.filter(x=>x.arah==="expense").reduce((s,x)=>s+Number(x.nominal),0),[rows]);
 const categories=useMemo(()=>{const map=new Map<string,{income:number;expense:number}>();rows.forEach(x=>{const k=x.kategori??"Tanpa kategori";const v=map.get(k)??{income:0,expense:0};v[x.arah]+=Number(x.nominal);map.set(k,v);});return [...map.entries()].sort((a,b)=>a[0].localeCompare(b[0],"id"));},[rows]);
 function exportExcel(){
  const exportRows:(string|number|null)[][]=[
   ["LAPORAN KEUANGAN RUANG 23"],
   ["Periode: "+monthName(month)],
   ["Total Pemasukan",income],
   ["Total Pengeluaran",expense],
   ["Selisih",income-expense],
   [],
   ["Tanggal","Jenis","Kategori","Deskripsi","Nominal","Pencatat"],
   ...rows.map(x=>[x.tanggal_transaksi,x.arah==="income"?"Pemasukan":"Pengeluaran",x.kategori??"",x.deskripsi,Number(x.nominal),x.nama_pencatat??""]),
   [],
   ["RINGKASAN PER KATEGORI"],
   ["Kategori","Pemasukan","Pengeluaran"],
   ...categories.map(([name,value])=>[name,value.income,value.expense])
  ];
  downloadXlsx("Laporan-RUANG-23-"+month+".xlsx",exportRows);
 }
 const rt=setting?.rt??"02",rw=setting?.rw??"03",location=[setting?.kelurahan,setting?.kecamatan,setting?.kabupaten,setting?.provinsi].filter(Boolean).join(" · ")||"Kelurahan Pabuaran · Cibinong · Bogor";
 const chair=officers.find(x=>/ketua/i.test(x.jabatan)),treasurer=officers.find(x=>/bendahara/i.test(x.jabatan));
 if(permissionLoading) return <section className="page-section report-page"><p className="empty-state">Memeriksa izin akses laporan…</p></section>;
 if(!canView) return <section className="page-section report-page"><p className="alert error" role="alert">Anda belum memiliki izin melihat modul Laporan.</p><button className="back-button" type="button" onClick={onBack}><AppIcon name="arrow-left" size={16} /> Beranda</button></section>;
 return <section className="page-section report-page">
  <div className="page-heading report-toolbar no-print"><div className="family-page-actions"><button className="back-button" type="button" onClick={onBack}>← Beranda</button></div><div className="page-title-row"><span className="page-title-icon" aria-hidden="true"><AppIcon name="chart-no-axes-column" size={23} /></span><div><p className="eyebrow">DOKUMEN KEUANGAN</p><h2>Laporan Keuangan</h2><p className="muted">Rekap pemasukan dan pengeluaran berdasarkan transaksi Buku Kas.</p></div></div></div>
  <div className="report-controls no-print"><label>Periode laporan<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label><div><button className="secondary-button" type="button" onClick={()=>void load()} disabled={loading}><AppIcon name="refresh-cw" size={16} /> Perbarui</button><button className="secondary-button" type="button" onClick={exportExcel} disabled={loading||permissionLoading||!canView||!canExport}><AppIcon name="file-spreadsheet" size={17} /> Ekspor Excel (.xlsx)</button><button className="primary-button" type="button" onClick={()=>window.print()} disabled={loading||permissionLoading||!canView||!canExport}><AppIcon name="file-down" size={17} /> Cetak / Simpan PDF</button></div></div>
  {!permissionLoading&&!canView&&<p className="alert error no-print" role="alert">Anda belum memiliki izin melihat modul Laporan.</p>}{!permissionLoading&&canView&&!canExport&&<p className="small-note no-print">Ekspor dan cetak PDF hanya tersedia jika izin Ekspor diaktifkan oleh Super Admin.</p>}{error&&<p className="alert error no-print" role="alert">{error}</p>}
  <article className="report-paper">
   <header className="report-letterhead"><div className="report-logo">23</div><div><p className="report-kicker">RUKUN TETANGGA {rt} · RUKUN WARGA {rw}</p><h1>{setting?.nama_portal||"RUANG 23"}</h1><p>{setting?.tagline||"Administrasi & Keuangan RT"}</p><small>{setting?.alamat_surat||location}</small></div></header>
   <div className="report-rule"/><div className="report-title"><h2>LAPORAN KEUANGAN</h2><p>Periode {monthName(month)}</p></div>
   {loading?<div className="empty-state">Memuat data laporan…</div>:<>
    <div className="report-total-grid"><div><span>Total pemasukan</span><strong>{money(income)}</strong></div><div><span>Total pengeluaran</span><strong>{money(expense)}</strong></div><div><span>Selisih periode</span><strong>{money(income-expense)}</strong></div></div>
    <h3 className="report-section-heading">Ringkasan per kategori</h3><table className="report-table"><thead><tr><th>Kategori</th><th>Pemasukan</th><th>Pengeluaran</th></tr></thead><tbody>{categories.length?categories.map(([name,value])=><tr key={name}><td>{name}</td><td>{value.income?money(value.income):"—"}</td><td>{value.expense?money(value.expense):"—"}</td></tr>):<tr><td colSpan={3} className="report-empty">Tidak ada transaksi pada periode ini.</td></tr>}</tbody></table>
    <h3 className="report-section-heading">Rincian transaksi</h3><table className="report-table"><thead><tr><th>Tanggal</th><th>Uraian / Kategori</th><th>Jenis</th><th>Nominal</th></tr></thead><tbody>{rows.length?rows.map(x=><tr key={x.id}><td>{dateLabel(x.tanggal_transaksi)}</td><td>{x.deskripsi}<small className="report-subline">{x.kategori??"Tanpa kategori"}{x.nama_pencatat?" · "+x.nama_pencatat:""}</small></td><td>{x.arah==="income"?"Pemasukan":"Pengeluaran"}</td><td className="report-amount">{money(Number(x.nominal))}</td></tr>):<tr><td colSpan={4} className="report-empty">Belum ada transaksi.</td></tr>}</tbody></table>
    <div className="report-signatures"><div><p>Mengetahui,</p><strong>{chair?.jabatan??"Ketua RT"}</strong><span>{chair?.nama_pengurus??" "}</span></div><div><p>Dibuat oleh,</p><strong>{treasurer?.jabatan??"Bendahara"}</strong><span>{treasurer?.nama_pengurus??" "}</span></div></div>
    <p className="report-footnote">Dokumen ini dibuat dari catatan transaksi Buku Kas RUANG 23. Nilai laporan mengikuti data yang tersedia pada saat dicetak.</p>
   </>}
  </article>
 </section>;
}
