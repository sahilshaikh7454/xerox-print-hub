'use client'
import {useAdminText} from '@/i18n/admin-context'
import {useState,type FormEvent} from 'react'
import {useRouter} from 'next/navigation'
import Link from 'next/link'
import {api} from '@/lib/api-client'
import {label} from '@/lib/print'
import {dateLabel} from '@/lib/query'
import {shopStatuses} from '@/lib/schemas'
type ShopRow={id:string;name:string;slug:string;status:string;validUntil:string|null;createdAt:string;deletedAt:string|null;email:string}
export function AdminShops({shops,current}:{shops:ShopRow[];current:string}){
 const t=useAdminText()
 const router=useRouter(),[selected,setSelected]=useState<string[]>([]),[status,setStatus]=useState('ACTIVE'),[reason,setReason]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 async function submit(e:FormEvent){
  e.preventDefault();setBusy(true);setError('');setMessage('')
  try{
   const result=await api<{updated:number;failed:number}>('/api/admin/shops/bulk',{ids:selected,status,reason})
   setMessage(result.updated+' updated'+(result.failed?', '+result.failed+' could not be changed. Check expiry and deletion status.':'.'))
   setSelected([]);router.refresh()
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <div className="stack">
  <div className="row wrap"><button className="button soft small" onClick={()=>{localStorage.setItem('printhub-shop-filter',current);setMessage(t("Filters saved on this device."))}}>{t("Save filters")}</button><button className="button soft small" onClick={()=>{const saved=localStorage.getItem('printhub-shop-filter');if(saved?.startsWith('/admin/shops?'))router.push(saved);else setMessage(t("There are no saved filters."))}}>{t("Apply saved filters")}</button></div>
  {selected.length>0&&<form className="card row wrap" onSubmit={submit}><strong>{selected.length} selected</strong><label className="field">{t("Set status")}<select value={status} onChange={e=>setStatus(e.target.value)}>{shopStatuses.map(item=><option key={item} value={item}>{t(label(item))}</option>)}</select></label><label className="field">{t("Reason")}<input value={reason} onChange={e=>setReason(e.target.value)} required={status==='SUSPENDED'} maxLength={300}/></label><button className="button primary" disabled={busy}>{t("Apply to selected shops")}</button></form>}
  {error&&<p className="notice error" role="alert">{error}</p>}{message&&<p className="notice ok" role="status">{message}</p>}
  <div className="table-wrap card"><table><thead><tr><th><input type="checkbox" aria-label={t("Select all shops")} checked={shops.length>0&&selected.length===shops.length} onChange={e=>setSelected(e.target.checked?shops.map(shop=>shop.id):[])}/></th><th>{t("Shop and owner")}</th><th>{t("Status")}</th><th>{t("Created")}</th><th>{t("Valid through")}</th><th>{t("Actions")}</th></tr></thead>
  <tbody>{shops.map(shop=><tr key={shop.id}><td><input type="checkbox" aria-label={'Select '+shop.name} checked={selected.includes(shop.id)} onChange={e=>setSelected(e.target.checked?[...selected,shop.id]:selected.filter(id=>id!==shop.id))}/></td><td><strong>{shop.name}</strong><small>/{shop.slug} · {shop.email}</small></td><td><span className={'pill '+shop.status.toLowerCase()}>{shop.deletedAt?t("Deleted"):label(shop.status)}</span></td><td>{dateLabel(shop.createdAt)}</td><td>{shop.validUntil?new Date(shop.validUntil).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'}):'—'}</td><td><Link className="button soft small" href={'/admin/shops/'+shop.id}>{t("Manage shop")}</Link></td></tr>)}
  {!shops.length&&<tr><td colSpan={6}>{t("No shops match these filters.")}</td></tr>}</tbody></table></div>
 </div>
}
