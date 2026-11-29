'use client'
import {useCallback,useEffect,useState} from 'react'
import Link from 'next/link'
import {usePathname,useRouter} from 'next/navigation'
import {Download,ExternalLink,FileText,Phone,Printer,X} from 'lucide-react'
import {api} from '@/lib/api-client'
import {label,money} from '@/lib/print'
import {options} from '@/lib/schemas'
type Item={id:string;originalName:string;pages:number|null;options:unknown;error:string|null}
export type OrderDetailValue={
 id:string;code:string;status:string;customerName:string;customerPhone:string|null;amount:number;totalPages:number;createdAt:string;paidAt:string|null;paymentMethod:string|null;cancelReason:string|null;filesPurgedAt:string|null;trackingPath:string;files:Item[];events:{label:string;createdAt:string}[];addons:unknown
}
export function OrderDetail({id,hi,close,changed,initial}:{id:string;hi:boolean;close?:()=>void;changed?:()=>void;initial?:OrderDetailValue}){
 const t=(en:string,hindi:string)=>hi?hindi:en,router=useRouter(),path=usePathname()
 const [order,setOrder]=useState(initial),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[preview,setPreview]=useState<{url:string;id:string}|null>(null),[cancel,setCancel]=useState(false),[reason,setReason]=useState('')
 const refresh=useCallback(async()=>{
  try{setOrder(await api<OrderDetailValue>('/api/orders/'+id))}catch(error){setError((error as Error).message)}
 },[id])
 useEffect(()=>{
  if(initial)return
  let open=true
  void api<OrderDetailValue>('/api/orders/'+id).then(result=>{if(open)setOrder(result)},error=>{if(open)setError((error as Error).message)})
  return()=>{open=false}
 },[id,initial])
 async function act(body:unknown){
  setBusy(true);setError('');setMessage('')
  try{await api('/api/orders/'+id,body,'PATCH');await refresh();changed?.();setCancel(false);setMessage(t('Order updated.','ऑर्डर अपडेट हुआ।'))}catch(error){setError((error as Error).message)}finally{setBusy(false)}
 }
 const finished=order?.status==='CANCELLED'||order?.status==='COLLECTED'
 const paid=Boolean(order?.paidAt)
 async function file(fileId:string,mode:'preview'|'download'){
  setError('')
  try{
   const result=await api<{url:string}>('/api/file-link/'+fileId+'?mode='+mode)
   if(mode==='preview')setPreview({id:fileId,url:result.url})
   else{
    const link=document.createElement('a');link.href=result.url;link.download='';document.body.append(link);link.click();link.remove()
   }
  }catch(error){setError((error as Error).message)}
 }
 function keyboard(e:React.KeyboardEvent<HTMLElement>){
  if(busy||finished||e.metaKey||e.ctrlKey||e.altKey||e.repeat||['INPUT','TEXTAREA','SELECT'].includes((e.target as HTMLElement).tagName))return
  if(e.key==='p'&&!order?.filesPurgedAt)router.push('/dashboard/print/'+id)
  if(e.key==='r'&&order?.status!=='READY')void act({action:'status',status:'READY'})
  if(e.key==='c'&&order?.status==='READY')void act({action:'status',status:'COLLECTED'})
 }
 if(!order)return <div className="card stack" aria-busy={!error}><div className="row spread"><h2>{t('Order details','ऑर्डर विवरण')}</h2>{close&&<button className="icon-button" onClick={close} aria-label={t('Close','बंद करें')}><X/></button>}</div>{error?<p className="notice error" role="alert">{error}</p>:<><div className="skeleton"/><div className="skeleton"/></>}</div>
 return <section className={'stack '+(close?'drawer-content':'card')} onKeyDown={keyboard} tabIndex={0}>
  <div className="row spread wrap"><div className="stack" style={{gap:4}}><span className={'pill '+order.status.toLowerCase()}>{label(order.status)}</span><h2 className="mono">{order.code}</h2><p>{order.customerName} · {order.totalPages} {t('sides','साइड')} · <strong className="mono">{money(order.amount)}</strong></p></div>{close&&<button autoFocus className="icon-button" onClick={close} aria-label={t('Close','बंद करें')}><X/></button>}</div>
  <div className="row wrap">
   {order.customerPhone&&<a className="button soft small" href={'tel:'+order.customerPhone}><Phone size={16}/>{order.customerPhone}</a>}
   <Link href={order.trackingPath} className="button soft small" target="_blank"><ExternalLink size={16}/>{t('Tracking page','ट्रैकिंग पेज')}</Link>
   {path!=='/dashboard/orders/'+id&&<Link href={'/dashboard/orders/'+id} className="button soft small">{t('Open order','ऑर्डर खोलें')}</Link>}
  </div>
  {order.cancelReason&&<p className="notice error">{order.cancelReason}</p>}
  <div className="stack"><h3>{t('Documents','दस्तावेज़')}</h3>{order.filesPurgedAt?<p>{t('The documents were deleted.','दस्तावेज़ मिटा दिए गए हैं।')}</p>:<>
   {!!order.files.length&&<Link href={'/dashboard/print/'+id} className="button primary"><Printer size={18}/>{t('Print all files','सभी फ़ाइलें प्रिंट करें')}</Link>}
   {order.files.map(item=>{
    const value=options.parse(item.options)
    return <article className="file-detail stack" key={item.id}><div className="row"><FileText size={20}/><strong>{item.originalName}</strong></div><p>{item.pages} {t('pages','पृष्ठ')} · {value.copies} {t('copies','प्रतियाँ')} · {value.paper} · {value.color==='bw'?'B/W':t('Colour','रंगीन')} · {value.sides==='double'?t('Double-sided','दोनों तरफ़'):t('Single-sided','एक तरफ़')} · {value.orientation} · {value.range||t('All pages','सभी पृष्ठ')} · {value.perSheet} {t('per sheet','प्रति शीट')}</p>
     {value.note&&<p>{value.note}</p>}{item.error&&<p className="notice error">{item.error}</p>}
     <div className="row wrap"><button className="button soft small" onClick={()=>void file(item.id,'preview')}>{t('Preview','पूर्वावलोकन')}</button><button className="button soft small" onClick={()=>void file(item.id,'download')}><Download size={16}/>{t('Download','डाउनलोड')}</button><Link className="button soft small" href={'/dashboard/print/'+id+'?file='+item.id}>{t('Print file','फ़ाइल प्रिंट करें')}</Link></div>
     {preview?.id===item.id&&<iframe className="pdf-preview" src={preview.url} title={t('Private file preview','निजी फ़ाइल पूर्वावलोकन')}/>}
    </article>
   })}
   {!!order.files.length&&<button className="button soft small" disabled={busy} onClick={()=>{if(window.confirm(t('Permanently delete these documents?','इन दस्तावेज़ों को स्थायी रूप से मिटाएँ?'))){setPreview(null);void act({action:'purge'})}}}>{t('Delete files now','फ़ाइलें अभी मिटाएँ')}</button>}
  </>}</div>
  {Array.isArray(order.addons)&&!!order.addons.length&&<div><h3>{t('Add-ons','अतिरिक्त विकल्प')}</h3><ul>{order.addons.map((addon,i)=><li key={i}>{addon.name} · {money(addon.paise)}</li>)}</ul></div>}
  <div className="stack"><h3>{t('Order actions','ऑर्डर कार्रवाइयाँ')}</h3>{paid&&<p className="notice ok">{t('Paid','भुगतान हुआ')} · {label(order.paymentMethod||'')}</p>}
   <div className="row wrap">
   {(order.status==='RECEIVED'||order.status==='READY')&&<button className="button soft small" disabled={busy} onClick={()=>void act({action:'status',status:'PRINTING'})}>{t('Mark printing','प्रिंट हो रहा है')}</button>}
   {!finished&&order.status!=='READY'&&<button className="button primary small" disabled={busy} onClick={()=>void act({action:'status',status:'READY'})}>{t('Mark ready','तैयार चिह्नित करें')}</button>}
   {order.status==='READY'&&<button className="button primary small" disabled={busy} onClick={()=>void act({action:'status',status:'COLLECTED'})}>{t('Mark collected','ले लिया चिह्नित करें')}</button>}
   {!paid&&order.status!=='CANCELLED'&&(['CASH','UPI'] as const).map(method=><button key={method} className="button soft small" disabled={busy} onClick={()=>void act({action:'pay',method})}>{t('Paid','भुगतान')} · {method==='UPI'?'UPI':t('cash','नकद')}</button>)}
   {!finished&&<button className="button soft small" onClick={()=>setCancel(!cancel)}>{t('Cancel order','ऑर्डर रद्द करें')}</button>}
   </div>
   {cancel&&<form className="stack" onSubmit={e=>{e.preventDefault();void act({action:'status',status:'CANCELLED',reason})}}><label className="field">{t('Cancellation reason','रद्द करने का कारण')}<input value={reason} onChange={e=>setReason(e.target.value)} maxLength={280} required/></label><button className="button danger" disabled={busy}>{t('Confirm cancellation','रद्द करने की पुष्टि करें')}</button></form>}
   {error&&<p className="notice error" role="alert">{error}</p>}{message&&<p className="notice ok" role="status">{message}</p>}
   <h3>{t('Timeline','समयरेखा')}</h3><ol className="timeline">{order.events.map((event,index)=><li key={index}><strong>{label(event.label)}</strong><small>{new Date(event.createdAt).toLocaleString('en-IN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Kolkata'})}</small></li>)}</ol>
   {!finished&&<small>{t('Shortcuts when the drawer has focus: P print, R ready, C collected.','ड्रॉअर में शॉर्टकट: P प्रिंट, R तैयार, C ले लिया।')}</small>}
  </div>
 </section>
}
