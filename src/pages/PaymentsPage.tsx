import { useEffect, useMemo, useState } from 'react'
import { CreditCard, ReceiptText, Search, Wallet } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Bill = {
  tagihan_iuran_id: string; periode_iuran_id: string; keluarga_id: string
  nominal_awal: number; total_dibayar: number; sisa_tagihan: number
  jatuh_tempo: string; status_tagihan: string
  nama_periode: string; nama_keluarga: string; lokasi: string; kantong_dana_id: string
}
type Account = { id: string; kantong_dana_id: string; kanal: 'tunai'|'bank'; nama_tampilan: string }
const money = (value:number) => new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(value)
const today = () => new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'})

export default function PaymentsPage() {
  const [bills,setBills]=useState<Bill[]>([])
  const [accounts,setAccounts]=useState<Account[]>([])
  const [pockets,setPockets]=useState<Array<{id:string;nama:string}>>([])
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [search,setSearch]=useState('')
  const [accountId,setAccountId]=useState('')
  const [allocations,setAllocations]=useState<Record<string,string>>({})
  const [tanggal,setTanggal]=useState(today())
  const [catatan,setCatatan]=useState('')

  async function loadData() {
    if(!supabase)return
    setLoading(true)
    setError('')
    const [billResult,periodResult,familyResult,typeResult,accountResult,pocketResult]=await Promise.all([
      supabase.from('v_ringkasan_tagihan').select('tagihan_iuran_id,periode_iuran_id,keluarga_id,nominal_awal,total_dibayar,sisa_tagihan,jatuh_tempo,status_tagihan'),
      supabase.from('periode_iuran').select('id,nama_periode,jenis_iuran_id').eq('status','published'),
      supabase.from('keluarga').select('id,kepala_keluarga,blok,nomor_rumah'),
      supabase.from('jenis_iuran').select('id,kantong_dana_id'),
      supabase.from('akun_kas').select('id,kantong_dana_id,kanal,nama_tampilan').eq('is_active',true).order('nama_tampilan'),
      supabase.from('kantong_dana').select('id,nama').eq('is_active',true).order('nama'),
    ])
    if(billResult.error||periodResult.error||familyResult.error||typeResult.error||accountResult.error||pocketResult.error){
      setError('Data tagihan atau akun kas belum dapat dimuat. Periksa koneksi dan hak akses.')
      setBills([])
    }else{
      const periods=periodResult.data??[]
      const families=familyResult.data??[]
      const types=typeResult.data??[]
      const mapped=(billResult.data??[]).map(row=>{
        const period=periods.find(item=>item.id===row.periode_iuran_id)
        const family=families.find(item=>item.id===row.keluarga_id)
        const type=types.find(item=>item.id===period?.jenis_iuran_id)
        return {
          ...row,
          nama_periode:period?.nama_periode??'Periode',
          nama_keluarga:family?.kepala_keluarga??'Keluarga',
          lokasi:family?('Blok '+family.blok+' · No. '+family.nomor_rumah):'',
          kantong_dana_id:type?.kantong_dana_id??'',
        } as Bill
      }).filter(row=>row.sisa_tagihan>0&&['Belum Bayar','Pembayaran Sebagian','Terlambat'].includes(row.status_tagihan))
      setBills(mapped)
      setAccounts((accountResult.data??[]) as Account[])
      setPockets((pocketResult.data??[]) as Array<{id:string;nama:string}>)
      if(!accountId&&accountResult.data?.length)setAccountId(accountResult.data[0].id)
    }
    setLoading(false)
  }

  useEffect(()=>{void loadData()},[])
  const selectedAccount=accounts.find(account=>account.id===accountId)
  const eligibleBills=useMemo(()=>bills.filter(bill=>!selectedAccount||bill.kantong_dana_id===selectedAccount.kantong_dana_id),[bills,selectedAccount])
  const filteredBills=useMemo(()=>eligibleBills.filter(bill=>(bill.nama_keluarga+' '+bill.nama_periode+' '+bill.lokasi).toLocaleLowerCase('id-ID').includes(search.toLocaleLowerCase('id-ID'))),[eligibleBills,search])
  const selectedTotal=useMemo(()=>Object.entries(allocations).reduce((sum,[id,value])=>{
    const amount=Number(value)
    return eligibleBills.some(bill=>bill.tagihan_iuran_id===id)&&Number.isFinite(amount)&&amount>0?sum+amount:sum
  },0),[allocations,eligibleBills])
  const selectedCount=Object.entries(allocations).filter(([id,value])=>eligibleBills.some(bill=>bill.tagihan_iuran_id===id)&&Number(value)>0).length
  const method=selectedAccount?.kanal==='bank'?'qris':'tunai'

  function toggleBill(bill:Bill,checked:boolean){
    setAllocations(current=>{
      const next={...current}
      if(checked)next[bill.tagihan_iuran_id]=String(bill.sisa_tagihan)
      else delete next[bill.tagihan_iuran_id]
      return next
    })
  }

  async function submitPayment(){
    if(!supabase||!selectedAccount||selectedCount===0||selectedTotal<=0)return
    setSaving(true);setError('');setNotice('')
    const allocation=Object.entries(allocations)
      .filter(([id,value])=>eligibleBills.some(bill=>bill.tagihan_iuran_id===id)&&Number(value)>0)
      .map(([tagihan_iuran_id,value])=>({tagihan_iuran_id,nominal:Math.floor(Number(value))}))
    const requestId=crypto.randomUUID()
    const {data,error:rpcError}=await supabase.rpc('catat_pembayaran_iuran',{
      p_tanggal_bayar:tanggal,p_metode:method,p_akun_kas_id:selectedAccount.id,
      p_nominal:allocation.reduce((sum,item)=>sum+item.nominal,0),
      p_alokasi:allocation,p_request_id:requestId,p_catatan:catatan.trim()||null,
    })
    if(rpcError){
      setError(rpcError.message||'Pembayaran belum berhasil dicatat. Periksa alokasi dan akun kas.')
      setSaving(false)
      return
    }
    const {data:receipt}=await supabase.from('pembayaran_iuran').select('nomor_kwitansi').eq('id',data).maybeSingle()
    setNotice('Pembayaran berhasil dicatat'+(receipt?.nomor_kwitansi?' · Kwitansi '+receipt.nomor_kwitansi:'')+'.')
    setAllocations({});setCatatan('');setSaving(false)
    await loadData()
  }

  return <div className="payments-page">
    <section className="welcome-row"><div><p className="eyebrow">PENERIMAAN IURAN</p><h1>Pembayaran</h1><p className="subheading">Catat pembayaran dan alokasikan ke satu atau beberapa tagihan dalam kantong dana yang sama.</p></div></section>
    {error&&<div className="dashboard-alert" role="alert">{error}</div>}
    {notice&&<div className="dues-notice"><ReceiptText size={15}/>{notice}</div>}
    <div className="payments-layout">
      <section className="household-list-card">
        <div className="household-list-heading"><div><h2>Tagihan Belum Lunas</h2><p>{eligibleBills.length} tagihan tersedia untuk akun terpilih</p></div><div className="household-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari keluarga atau periode…"/></div></div>
        <div className="payment-account-select"><label>Akun Penerimaan<select value={accountId} onChange={e=>{setAccountId(e.target.value);setAllocations({})}}><option value="">Pilih akun kas</option>{accounts.map(account=><option key={account.id} value={account.id}>{account.nama_tampilan} · {account.kanal==='tunai'?'Tunai':'Bank/QRIS'}</option>)}</select></label><span>{selectedAccount?pockets.find(pocket=>pocket.id===selectedAccount.kantong_dana_id)?.nama:'Pilih akun untuk melihat tagihan sesuai kantong dana'}</span></div>
        {loading?<div className="household-empty">Memuat tagihan…</div>:filteredBills.length===0?<div className="household-empty"><Wallet size={25}/><strong>{eligibleBills.length?'Tidak ada tagihan yang cocok':'Belum ada tagihan yang dapat dibayar'}</strong><span>{eligibleBills.length?'Ubah kata kunci pencarian.':'Tagihan akan muncul setelah periode iuran diterbitkan.'}</span></div>:<div className="payment-bill-list">
          {filteredBills.map(bill=>{
            const checked=Number(allocations[bill.tagihan_iuran_id]??0)>0
            return <div className="payment-bill-row" key={bill.tagihan_iuran_id}>
              <label className="payment-bill-check"><input type="checkbox" checked={checked} onChange={e=>toggleBill(bill,e.target.checked)}/><span><strong>{bill.nama_keluarga}</strong><small>{bill.lokasi} · {bill.nama_periode}</small><em className={bill.status_tagihan==='Terlambat'?'late':'partial'}>{bill.status_tagihan}</em></span></label>
              <div className="payment-bill-amount"><strong>Sisa {money(Number(bill.sisa_tagihan))}</strong>{checked&&<input aria-label={'Alokasi '+bill.nama_keluarga} type="number" min="1" max={bill.sisa_tagihan} step="1" value={allocations[bill.tagihan_iuran_id]} onChange={e=>setAllocations(current=>({...current,[bill.tagihan_iuran_id]:e.target.value}))}/>}</div>
            </div>
          })}
        </div>}
      </section>
      <section className="household-list-card payment-summary">
        <div className="payment-summary-icon"><CreditCard size={19}/></div><h2>Ringkasan Pembayaran</h2><p>{selectedCount} tagihan dipilih</p>
        <div className="payment-total"><small>Total Pembayaran</small><strong>{money(selectedTotal)}</strong></div>
        <label>Tanggal Bayar<input type="date" value={tanggal} onChange={e=>setTanggal(e.target.value)}/></label>
        <label>Metode Pembayaran<input value={method==='tunai'?'Tunai':'QRIS / Transfer Bank'} readOnly/></label>
        <label>Catatan (opsional)<textarea rows={3} maxLength={250} value={catatan} onChange={e=>setCatatan(e.target.value)} placeholder="Keterangan pembayaran"/></label>
        <button className="primary-button payment-submit" disabled={saving||!selectedAccount||selectedCount===0||selectedTotal<=0||Object.entries(allocations).some(([id,value])=>eligibleBills.some(bill=>bill.tagihan_iuran_id===id)&&(!Number.isInteger(Number(value))||Number(value)<1||Number(value)>Number(eligibleBills.find(bill=>bill.tagihan_iuran_id===id)?.sisa_tagihan)))} onClick={()=>void submitPayment()}>{saving?'Menyimpan pembayaran…':'Catat Pembayaran'}</button>
        <small className="payment-security-note">Nominal alokasi divalidasi ulang oleh database. Satu pembayaran hanya untuk tagihan pada kantong dana yang sama.</small>
      </section>
    </div>
  </div>
}
