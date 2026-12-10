import { useEffect, useMemo, useState } from 'react'
import { Download, FileDown, Printer, RefreshCw, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { supabase } from '../lib/supabase'

type LedgerRow={id:string;tanggal_transaksi:string;arah:'income'|'expense';nominal:number;deskripsi:string;kategori:string|null;kantong_dana:string;kanal:'tunai'|'bank';nama_pencatat:string|null;source_type:string}
const rupiah=(value:number)=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(value)
const dateNow=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'})
const monthStart=()=>dateNow().slice(0,7)+'-01'
const dateText=(value:string)=>new Intl.DateTimeFormat('id-ID',{day:'2-digit',month:'long',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(value+'T00:00:00+07:00'))
const csvCell=(value:unknown)=>'"'+String(value??'').replace(/"/g,'""')+'"'

export default function ReportsPage(){
 const [from,setFrom]=useState(monthStart())
 const [to,setTo]=useState(dateNow())
 const [rows,setRows]=useState<LedgerRow[]>([])
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [lastUpdated,setLastUpdated]=useState('')
 async function load(){
  if(!supabase)return
  setLoading(true);setError('')
  const {data,error:queryError}=await supabase.from('v_buku_kas').select('id,tanggal_transaksi,arah,nominal,deskripsi,kategori,kantong_dana,kanal,nama_pencatat,source_type').gte('tanggal_transaksi',from).lte('tanggal_transaksi',to).order('tanggal_transaksi',{ascending:false}).limit(5000)
  if(queryError){setError('Laporan belum dapat dimuat. Periksa koneksi dan hak akses.');setRows([])}
  else{setRows((data??[]) as LedgerRow[]);setLastUpdated(new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}))}
  setLoading(false)
 }
 useEffect(()=>{void load()},[])
 const income=useMemo(()=>rows.filter(r=>r.arah==='income'&&r.source_type!=='transfer').reduce((s,r)=>s+Number(r.nominal),0),[rows])
 const expense=useMemo(()=>rows.filter(r=>r.arah==='expense'&&r.source_type!=='transfer').reduce((s,r)=>s+Number(r.nominal),0),[rows])
 const groups=useMemo(()=>{
  const map=new Map<string,{name:string;arah:string;count:number;total:number}>()
  rows.filter(r=>r.source_type!=='transfer').forEach(r=>{const name=r.kategori??'Tanpa kategori';const key=r.arah+'|'+name;const current=map.get(key)??{name,arah:r.arah,count:0,total:0};current.count++;current.total+=Number(r.nominal);map.set(key,current)})
  return [...map.values()].sort((a,b)=>a.arah.localeCompare(b.arah)||b.total-a.total)
 },[rows])
 function exportCsv(){
  const lines=[['Tanggal','Jenis','Kategori','Kantong Dana','Kanal','Deskripsi','Nominal (Rp)','Pencatat'],...rows.map(r=>[r.tanggal_transaksi,r.arah==='income'?'Pemasukan':'Pengeluaran',r.kategori??(r.source_type==='transfer'?'Transfer internal':''),r.kantong_dana,r.kanal==='tunai'?'Tunai':'Bank',r.deskripsi,r.nominal,r.nama_pencatat??'']) ]
  const csv='\uFEFF'+lines.map(line=>line.map(csvCell).join(';')).join('\r\n')
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));const a=document.createElement('a');a.href=url;a.download='RUANG-23-Laporan-Kas-'+from+'-'+to+'.csv';a.click();URL.revokeObjectURL(url)
 }
 return <div className="reports-page">
  <section className="welcome-row"><div><p className="eyebrow">TRANSPARANSI KEUANGAN</p><h1>Laporan Keuangan</h1><p className="subheading">Rekap pemasukan, pengeluaran, dan mutasi kas berdasarkan periode.</p></div><div className="report-actions"><button className="secondary-button" onClick={()=>window.print()}><Printer size={15}/> Cetak / PDF</button><button className="primary-button" onClick={exportCsv} disabled={loading||rows.length===0}><Download size={15}/> Ekspor Excel</button></div></section>
  {error&&<div className="dashboard-alert" role="alert">{error}</div>}
  <section className="report-filter-card"><div><strong>Periode Laporan</strong><small>Pilih tanggal awal dan akhir untuk membuat rekap.</small></div><div className="report-filter-fields"><label>Dari tanggal<input type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></label><label>Sampai tanggal<input type="date" value={to} min={from} onChange={e=>setTo(e.target.value)}/></label><button className="primary-button" onClick={()=>void load()} disabled={loading||!from||!to}><RefreshCw size={14}/> Terapkan</button></div></section>
  <div className="report-print-heading"><strong>RUANG 23 · RT 02 / RW 03</strong><span>Kelurahan Pabuaran · Kecamatan Cibinong · Kabupaten Bogor</span><h2>LAPORAN KEUANGAN KAS RT</h2><p>Periode {from?dateText(from):'—'} s.d. {to?dateText(to):'—'}</p></div>
  <section className="report-summary-grid">
   <article><div><Wallet size={16}/><span>Total Mutasi Bersih</span></div><strong>{loading?'—':rupiah(income-expense)}</strong><small>Pemasukan dikurangi pengeluaran</small></article>
   <article><div><TrendingUp size={16}/><span>Total Pemasukan</span></div><strong>{loading?'—':rupiah(income)}</strong><small>{rows.filter(r=>r.arah==='income'&&r.source_type!=='transfer').length} transaksi pemasukan</small></article>
   <article><div><TrendingDown size={16}/><span>Total Pengeluaran</span></div><strong>{loading?'—':rupiah(expense)}</strong><small>{rows.filter(r=>r.arah==='expense'&&r.source_type!=='transfer').length} transaksi pengeluaran</small></article>
  </section>
  <section className="report-section-card"><div className="report-section-heading"><div><h2>Ringkasan per Kategori</h2><p>Transfer antar kanal tidak dihitung sebagai pemasukan/pengeluaran.</p></div></div>
   {loading?<div className="household-empty">Memuat ringkasan…</div>:groups.length===0?<div className="household-empty">Belum ada transaksi pada periode ini.</div>:<div className="household-table-wrap"><table className="household-table report-table"><thead><tr><th>Kategori</th><th>Jenis</th><th>Jumlah Transaksi</th><th>Total</th></tr></thead><tbody>{groups.map(g=><tr key={g.arah+g.name}><td><strong>{g.name}</strong></td><td>{g.arah==='income'?'Pemasukan':'Pengeluaran'}</td><td>{g.count}</td><td><strong>{rupiah(g.total)}</strong></td></tr>)}</tbody></table></div>}
  </section>
  <section className="report-section-card"><div className="report-section-heading"><div><h2>Rincian Transaksi</h2><p>{rows.length} transaksi · Maksimal 5.000 baris per laporan</p></div></div>
   {loading?<div className="household-empty">Memuat transaksi…</div>:rows.length===0?<div className="household-empty">Tidak ada transaksi pada periode yang dipilih.</div>:<div className="household-table-wrap"><table className="household-table report-table"><thead><tr><th>Tanggal</th><th>Uraian</th><th>Kategori</th><th>Kantong / Kanal</th><th>Nominal</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{dateText(r.tanggal_transaksi)}</td><td><strong>{r.deskripsi}</strong><small>{r.nama_pencatat??'Pengurus'}</small></td><td>{r.kategori??'Transfer internal'}</td><td>{r.kantong_dana}<small>{r.kanal==='tunai'?'Tunai':'Bank'}</small></td><td className={r.arah==='income'?'income-text':'expense-text'}>{r.arah==='income'?'+':'−'}{rupiah(Number(r.nominal))}</td></tr>)}</tbody></table></div>}
  </section>
  <footer className="report-footer"><span>Dicetak melalui RUANG 23 · RT 02 / RW 03</span><span>Data diperbarui: {lastUpdated||'—'}</span></footer>
 </div>
}
