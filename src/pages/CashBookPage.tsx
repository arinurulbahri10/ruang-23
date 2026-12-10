import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Eye, EyeOff, Plus, Search, Wallet } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Account={id:string;kantong_dana_id:string;kanal:'tunai'|'bank';nama_tampilan:string}
type Category={id:string;kode:string;nama:string;arah:'income'|'expense';is_active:boolean}
type Entry={id:string;tanggal_transaksi:string;arah:'income'|'expense';nominal:number;deskripsi:string;kategori:string|null;kantong_dana:string;kanal:string;nama_pencatat:string|null;source_type:string}
type Balance={akun_kas_id:string;kantong_dana_id:string;kanal:string;saldo_akhir:number;is_initialized:boolean}
const money=(v:number)=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(v)
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'})

export default function CashBookPage(){
 const [entries,setEntries]=useState<Entry[]>([])
 const [accounts,setAccounts]=useState<Account[]>([])
 const [categories,setCategories]=useState<Category[]>([])
 const [pockets,setPockets]=useState<Array<{id:string;nama:string}>>([])
 const [balances,setBalances]=useState<Balance[]>([])
 const [loading,setLoading]=useState(true)
 const [saving,setSaving]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [search,setSearch]=useState('')
 const [showForm,setShowForm]=useState(false)
 const [showBalance,setShowBalance]=useState(false)
 const [formMode,setFormMode]=useState<'transaction'|'transfer'>('transaction')
 const [form,setForm]=useState({tanggal:today(),arah:'income' as 'income'|'expense',akun_kas_id:'',kategori_kas_id:'',nominal:'',deskripsi:'',akun_asal:'',akun_tujuan:''})

 async function load(){
  if(!supabase)return
  setLoading(true);setError('')
  const [entryResult,accountResult,categoryResult,pocketResult,balanceResult]=await Promise.all([
   supabase.from('v_buku_kas').select('id,tanggal_transaksi,arah,nominal,deskripsi,kategori,kantong_dana,kanal,nama_pencatat,source_type,created_at').order('tanggal_transaksi',{ascending:false}).order('created_at',{ascending:false}).limit(100),
   supabase.from('akun_kas').select('id,kantong_dana_id,kanal,nama_tampilan').eq('is_active',true).order('nama_tampilan'),
   supabase.from('kategori_kas').select('id,kode,nama,arah,is_active').eq('is_active',true).order('nama'),
   supabase.from('kantong_dana').select('id,nama').eq('is_active',true).order('nama'),
   supabase.from('v_saldo_akun_kas').select('akun_kas_id,kantong_dana_id,kanal,saldo_akhir,is_initialized'),
  ])
  if(entryResult.error||accountResult.error||categoryResult.error||pocketResult.error||balanceResult.error)setError('Buku kas belum dapat dimuat. Periksa koneksi dan hak akses.')
  setEntries((entryResult.data??[]) as Entry[])
  setAccounts((accountResult.data??[]) as Account[])
  setCategories((categoryResult.data??[]) as Category[])
  setPockets((pocketResult.data??[]) as Array<{id:string;nama:string}>)
  setBalances((balanceResult.data??[]) as Balance[])
  setLoading(false)
 }

 useEffect(()=>{void load()},[])
 const visibleEntries=useMemo(()=>entries.filter(row=>(row.deskripsi+' '+(row.kategori??'')+' '+row.kantong_dana).toLocaleLowerCase('id-ID').includes(search.toLocaleLowerCase('id-ID'))),[entries,search])
 const categoriesForDirection=categories.filter(row=>row.arah===form.arah&&!['PEMASUKAN-IURAN','PEMASUKAN-PEMBALIKAN','PENGELUARAN-PEMBALIKAN'].includes(row.kode))
 const sourceAccount=accounts.find(row=>row.id===form.akun_asal)
 const destinationAccounts=accounts.filter(row=>row.kantong_dana_id===sourceAccount?.kantong_dana_id&&row.id!==form.akun_asal)
 const totalBalance=balances.reduce((sum,row)=>sum+Number(row.saldo_akhir),0)
 const allBalancesInitialized=balances.length>0&&balances.every(row=>row.is_initialized)
 const totalIncome=entries.filter(row=>row.arah==='income'&&row.source_type!=='transfer').reduce((sum,row)=>sum+Number(row.nominal),0)
 const totalExpense=entries.filter(row=>row.arah==='expense'&&row.source_type!=='transfer').reduce((sum,row)=>sum+Number(row.nominal),0)

 function openForm(mode:'transaction'|'transfer'){
  setFormMode(mode);setShowForm(true);setError('');setNotice('')
  setForm({...form,akun_kas_id:accounts[0]?.id??'',akun_asal:accounts[0]?.id??'',akun_tujuan:'',kategori_kas_id:'',nominal:'',deskripsi:''})
 }

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(!supabase)return
  setSaving(true);setError('');setNotice('')
  const amount=Math.floor(Number(form.nominal))
  if(!Number.isFinite(amount)||amount<=0){setError('Nominal harus lebih dari nol.');setSaving(false);return}
  let rpcError=null
  if(formMode==='transaction'){
   const result=await supabase.rpc('catat_transaksi_kas',{p_tanggal:form.tanggal,p_arah:form.arah,p_nominal:amount,p_akun_kas_id:form.akun_kas_id,p_kategori_kas_id:form.kategori_kas_id,p_deskripsi:form.deskripsi.trim(),p_request_id:crypto.randomUUID()})
   rpcError=result.error
  }else{
   const result=await supabase.rpc('buat_transfer_kas',{p_tanggal:form.tanggal,p_akun_asal:form.akun_asal,p_akun_tujuan:form.akun_tujuan,p_nominal:amount,p_deskripsi:form.deskripsi.trim(),p_request_id:crypto.randomUUID()})
   rpcError=result.error
  }
  if(rpcError){setError(rpcError.message||'Transaksi belum berhasil disimpan. Periksa saldo, kategori, dan hak akses.');setSaving(false);return}
  setNotice(formMode==='transfer'?'Transfer internal berhasil dicatat.':'Transaksi kas berhasil dicatat.')
  setShowForm(false);setSaving(false)
  await load()
 }

 return <div className="cashbook-page">
  <section className="welcome-row"><div><p className="eyebrow">PENCATATAN KEUANGAN</p><h1>Buku Kas</h1><p className="subheading">Pantau saldo dan riwayat mutasi seluruh kantong dana.</p></div><div className="cashbook-actions"><button className="secondary-button" onClick={()=>openForm('transfer')}><ArrowLeftRight size={15}/> Transfer</button><button className="primary-button" onClick={()=>openForm('transaction')}><Plus size={16}/> Catat Transaksi</button></div></section>
  {error&&<div className="dashboard-alert" role="alert">{error}</div>}
  {notice&&<div className="dues-notice">{notice}</div>}
  <section className="cashbook-summary">
   <article><div className="cashbook-total-heading"><span>Total Saldo</span><button className="cashbook-eye" onClick={()=>setShowBalance(value=>!value)} aria-label={showBalance?'Sembunyikan saldo':'Tampilkan saldo'}>{showBalance?<EyeOff size={15}/>:<Eye size={15}/>}</button></div><strong>{loading?'—':allBalancesInitialized?(showBalance?money(totalBalance):'••••••••'):'Belum diinisialisasi'}</strong><small>Gabungan 4 kantong dana</small></article>
   <article><span>Pemasukan (100 transaksi terbaru)</span><strong>{loading?'—':showBalance?money(totalIncome):'••••••'}</strong><small>Tidak menghitung transfer internal</small></article>
   <article><span>Pengeluaran (100 transaksi terbaru)</span><strong>{loading?'—':showBalance?money(totalExpense):'••••••'}</strong><small>Tidak menghitung transfer internal</small></article>
  </section>
  <section className="cashbook-pockets">
   {pockets.map(pocket=>{
    const rows=balances.filter(row=>row.kantong_dana_id===pocket.id)
    const initialized=rows.length>0&&rows.every(row=>row.is_initialized)
    const sum=rows.reduce((total,row)=>total+Number(row.saldo_akhir),0)
    return <article className="cashbook-pocket" key={pocket.id}><div><Wallet size={16}/><strong>{pocket.nama}</strong></div><b>{initialized?(showBalance?money(sum):'••••••'):'Saldo belum diinisialisasi'}</b><small>{showBalance?rows.map(row=>(row.kanal==='tunai'?'Tunai ':'Bank ')+(row.is_initialized?money(Number(row.saldo_akhir)):'—')).join(' · '):'Tunai ••• · Bank •••'}</small></article>
   })}
  </section>
  {showForm&&<section className="household-form-card cashbook-form-card">
   <div className="form-card-heading"><div><h2>{formMode==='transfer'?'Transfer Antar Kanal':'Catat Transaksi Kas'}</h2><p>{formMode==='transfer'?'Transfer hanya dapat dilakukan antar Tunai dan Bank dalam kantong dana yang sama.':'Transaksi akan langsung dicatat melalui prosedur database.'}</p></div><button className="plain-icon" onClick={()=>setShowForm(false)}>×</button></div>
   <form className="household-form" onSubmit={submit}>
    <label>Tanggal Transaksi<input required type="date" value={form.tanggal} onChange={e=>setForm({...form,tanggal:e.target.value})}/></label>
    {formMode==='transaction'?<>
     <div className="cashbook-direction"><button type="button" className={form.arah==='income'?'active':''} onClick={()=>setForm({...form,arah:'income',kategori_kas_id:''})}><ArrowDownLeft size={15}/> Pemasukan</button><button type="button" className={form.arah==='expense'?'active':''} onClick={()=>setForm({...form,arah:'expense',kategori_kas_id:''})}><ArrowUpRight size={15}/> Pengeluaran</button></div>
     <label>Akun Kas<select required value={form.akun_kas_id} onChange={e=>setForm({...form,akun_kas_id:e.target.value})}><option value="">Pilih akun kas</option>{accounts.map(row=><option key={row.id} value={row.id}>{row.nama_tampilan}</option>)}</select></label>
     <label>Kategori Kas<select required value={form.kategori_kas_id} onChange={e=>setForm({...form,kategori_kas_id:e.target.value})}><option value="">Pilih kategori</option>{categoriesForDirection.map(row=><option key={row.id} value={row.id}>{row.nama}</option>)}</select></label>
    </>:<>
     <label>Akun Asal<select required value={form.akun_asal} onChange={e=>setForm({...form,akun_asal:e.target.value,akun_tujuan:''})}><option value="">Pilih akun asal</option>{accounts.map(row=><option key={row.id} value={row.id}>{row.nama_tampilan}</option>)}</select></label>
     <label>Akun Tujuan<select required value={form.akun_tujuan} onChange={e=>setForm({...form,akun_tujuan:e.target.value})}><option value="">Pilih akun tujuan</option>{destinationAccounts.map(row=><option key={row.id} value={row.id}>{row.nama_tampilan}</option>)}</select></label>
     <small className="payment-security-note">Kantong asal: {pockets.find(row=>row.id===sourceAccount?.kantong_dana_id)?.nama??'Pilih akun asal'}</small>
    </>}
    <label>Nominal (Rp)<input required type="number" min="1" step="1" value={form.nominal} onChange={e=>setForm({...form,nominal:e.target.value})} placeholder="Masukkan nominal"/></label>
    <label>Deskripsi<input required maxLength={250} value={form.deskripsi} onChange={e=>setForm({...form,deskripsi:e.target.value})} placeholder="Keterangan transaksi"/></label>
    <div className="form-actions"><button type="button" className="secondary-button" onClick={()=>setShowForm(false)}>Batal</button><button type="submit" className="primary-button" disabled={saving||!form.deskripsi.trim()|| (formMode==='transaction'&&(!form.akun_kas_id||!form.kategori_kas_id)) || (formMode==='transfer'&&(!form.akun_asal||!form.akun_tujuan))}>{saving?'Menyimpan…':'Simpan Transaksi'}</button></div>
   </form>
  </section>}
  <section className="household-list-card cashbook-ledger">
   <div className="household-list-heading"><div><h2>Riwayat Buku Kas</h2><p>{visibleEntries.length} dari {entries.length} transaksi terbaru</p></div><div className="household-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari transaksi…"/></div></div>
   {loading?<div className="household-empty">Memuat buku kas…</div>:visibleEntries.length===0?<div className="household-empty"><Wallet size={25}/><strong>Belum ada transaksi</strong><span>Transaksi yang dicatat akan tampil di sini.</span></div>:<div className="cashbook-entries">
    {visibleEntries.map(row=><div className="cashbook-entry" key={row.id}><div className={row.arah==='income'?'activity-symbol income-symbol':'activity-symbol expense-symbol'}>{row.arah==='income'?<ArrowDownLeft size={17}/>:<ArrowUpRight size={17}/>}</div><div className="cashbook-entry-copy"><strong>{row.deskripsi}</strong><small>{row.kategori??'Transfer internal'} · {row.kantong_dana} · {row.kanal==='tunai'?'Tunai':'Bank'}</small><small>{new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(row.tanggal_transaksi+'T00:00:00+07:00'))} · {row.nama_pencatat??'Pengurus'}</small></div><b className={row.arah==='income'?'income-text':''}>{row.arah==='income'?'+':'−'}{money(Number(row.nominal))}</b></div>)}
   </div>}
  </section>
 </div>
}
