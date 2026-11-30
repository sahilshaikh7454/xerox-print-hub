'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import Link from 'next/link'
import {Copy,FolderOpen,Link2,QrCode,RefreshCw,Store,UploadCloud} from 'lucide-react'
import {api} from '@/lib/api-client'
import {FileList,ClearUpload,type InboxItem} from './order-detail'
export function Queue({initial,hi,slug,name}:{initial:InboxItem[];hi:boolean;slug:string;name:string}){
 const t=(en:string,hindi:string)=>hi?hindi:en
 const [items,setItems]=useState(initial),[live,setLive]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('')
 const fetching=useRef(false),again=useRef(false)
 const refresh=useCallback(async()=>{
  if(fetching.current){again.current=true;return}
  fetching.current=true
  try{do{again.current=false;setItems(await api<InboxItem[]>('/api/shop/queue'));setError('')}while(again.current)}
  catch(e){setError((e as Error).message)}finally{fetching.current=false}
 },[])
 useEffect(()=>{
  let source:EventSource|null=null,timer:ReturnType<typeof setTimeout>|undefined
  const connect=()=>{
   if(document.hidden||source)return
   source=new EventSource('/api/shop/stream')
   source.onopen=()=>setLive(true)
   source.onerror=()=>setLive(false)
   source.addEventListener('sync',()=>void refresh())
   source.addEventListener('change',()=>{clearTimeout(timer);timer=setTimeout(()=>void refresh(),150)})
   source.addEventListener('revoked',()=>{source?.close();location.reload()})
  }
  const visibility=()=>{if(document.hidden){source?.close();source=null;setLive(false)}else connect()}
  connect();document.addEventListener('visibilitychange',visibility)
  const fallback=setInterval(()=>{if(!document.hidden&&source?.readyState!==EventSource.OPEN)void refresh()},30000)
  return()=>{source?.close();clearInterval(fallback);clearTimeout(timer);document.removeEventListener('visibilitychange',visibility)}
 },[refresh])
 async function copy(){try{await navigator.clipboard.writeText(location.origin+'/'+slug);setNotice(t('Customer link copied.','ग्राहक लिंक कॉपी हो गया।'))}catch{setNotice(location.origin+'/'+slug)}}
 return <>
 <section className="card inbox-header">
 <div className="inbox-identity"><span className="shop-avatar"><Store size={25}/></span><div><small className="eyebrow">{t('Your shop','आपकी दुकान')}</small><h1>{name}</h1><p>{t('Share your link. Receive files here.','अपना लिंक साझा करें। फ़ाइलें यहाँ पाएँ।')}</p></div></div>
 <div className="inbox-share"><Link className="customer-link" href={'/'+slug} target="_blank" rel="noopener"><Link2 size={17}/><span>/{slug}</span></Link><small>{t('Customer upload link','ग्राहक अपलोड लिंक')}</small></div>
 <div className="inbox-actions">
 <Link className="button primary" href={'/'+slug} target="_blank" rel="noopener"><UploadCloud size={18}/>{t('Upload files','फ़ाइलें अपलोड करें')}</Link>
 <button className="button soft" onClick={()=>void copy()}><Copy size={17}/>{t('Copy link','लिंक कॉपी करें')}</button>
 <Link className="button soft" href="/dashboard/poster"><QrCode size={17}/>{t('QR poster','QR पोस्टर')}</Link>
 </div>{notice&&<p className="inbox-notice" role="status">{notice}</p>}</section>
 <div className="inbox-heading"><h2>{t('Customer files','ग्राहक फ़ाइलें')} <span className="file-count">{items.length}</span></h2><div className="inbox-sync"><small className={live?'sync-state connected':'sync-state'}>{live?t('Live updates','लाइव अपडेट'):t('Reconnecting…','फिर जुड़ रहे हैं…')}</small><button className="icon-button" aria-label="Refresh files" onClick={()=>void refresh()}><RefreshCw size={17}/></button></div></div>
 {error&&<p role="alert" className="notice error">{error}</p>}
 {!items.length&&<section className="card inbox-empty"><FolderOpen size={42}/><h2>{t('No customer uploads yet','अभी कोई ग्राहक फ़ाइल नहीं')}</h2><p>{t('Share your link or QR code to receive files.','फ़ाइलें पाने के लिए अपना लिंक या QR कोड साझा करें।')}</p></section>}
 {items.map((item,index)=><section className="card inbox-group" key={item.id}><div className="row spread wrap inbox-person"><div className="inbox-customer"><span className="serial">{index+1}</span><div><h3>{item.customerName}</h3><small>{item.code} · {item.files.length} {t('files','फ़ाइलें')} · {new Date(item.createdAt).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})}{item.customerPhone&&' · '+item.customerPhone}</small></div></div><ClearUpload id={item.id} hi={hi} changed={()=>void refresh()}/></div><FileList files={item.files} hi={hi}/></section>)}
 {items.length===150&&<p className="notice">{t('Showing the first 150 uploads. Clear files you have handled; older receipts are in Upload history.','पहले 150 अपलोड दिख रहे हैं। काम पूरा होने पर फ़ाइलें मिटाएँ।')}</p>}
 </>
}
