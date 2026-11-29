'use client'
import {useRef,useState} from 'react'
import Link from 'next/link'
import {Printer} from 'lucide-react'
import {api} from '@/lib/api-client'
import type {PrintOptions} from '@/lib/schemas'
export function PrintPanel({id,code,files,hi,status}:{id:string;code:string;files:{id:string;name:string;options:PrintOptions}[];hi:boolean;status:string}){
 const t=(en:string,hindi:string)=>hi?hindi:en
 const [single,setSingle]=useState(files.length===1?files[0].id:''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[current,setCurrent]=useState(status),[loaded,setLoaded]=useState(false)
 const frame=useRef<HTMLIFrameElement>(null),pending=useRef(false)
 const url='/api/print/'+id+(single?'?file='+single:'')
 async function start(){
  setBusy(true);setError('')
  try{
   if(current==='RECEIVED'||current==='READY'){await api('/api/orders/'+id,{action:'status',status:'PRINTING'},'PATCH');setCurrent('PRINTING')}
   if(loaded)invoke()
   else{pending.current=true;if(frame.current)frame.current.src=url}
  }catch(error){setBusy(false);setError((error as Error).message)}
 }
 function invoke(){
  try{frame.current?.contentWindow?.focus();frame.current?.contentWindow?.print()}
  catch{setError(t('Use Open printable PDF to print from your browser viewer.','ब्राउज़र व्यूअर से प्रिंट करने के लिए PDF खोलें।'))}
  finally{setBusy(false)}
 }
 return <><div className="row spread wrap"><h1>{t('Print','प्रिंट')} <span className="mono">{code}</span></h1><Link className="button soft" href={'/dashboard/orders/'+id}>{t('Back to order','ऑर्डर पर वापस')}</Link></div>
  <section className="card stack"><h2>{t('Confirm printer settings','प्रिंटर सेटिंग्स की पुष्टि करें')}</h2><p>{t('Set copies, colour, sides and paper in the print dialog. Print files individually if they need different printer settings.','प्रिंट डायलॉग में प्रतियाँ, रंग, साइड और कागज़ चुनें। अलग सेटिंग वाली फ़ाइलें अलग-अलग प्रिंट करें।')}</p>
   {files.length>1&&<label className="field">{t('Files to print','प्रिंट के लिए फ़ाइलें')}<select value={single} onChange={e=>{setSingle(e.target.value);setLoaded(false);pending.current=false}}><option value="">{t('All files in this order','इस ऑर्डर की सभी फ़ाइलें')}</option>{files.map(file=><option key={file.id} value={file.id}>{file.name}</option>)}</select></label>}
   {files.filter(file=>!single||file.id===single).map(item=><div className="notice" key={item.id}><strong>{item.name}</strong><p>{item.options.copies} {t('copies','प्रतियाँ')} · {item.options.paper} · {item.options.color==='bw'?'B/W':t('Colour','रंगीन')} · {item.options.sides==='double'?t('Double-sided','दोनों तरफ़'):t('Single-sided','एक तरफ़')}</p></div>)}
   <div className="row wrap"><button className="button primary" disabled={busy} onClick={()=>void start()}><Printer size={18}/>{busy?t('Preparing…','तैयार हो रहा है…'):t('Print now','अभी प्रिंट करें')}</button><a className="button soft" href={url} target="_blank" rel="noreferrer">{t('Open printable PDF','प्रिंट PDF खोलें')}</a>
    {current==='PRINTING'&&<button className="button soft" disabled={busy} onClick={async()=>{setBusy(true);try{await api('/api/orders/'+id,{action:'status',status:'READY'},'PATCH');setCurrent('READY')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}>{t('Mark ready','तैयार चिह्नित करें')}</button>}
   </div>{error&&<p className="notice error" role="alert">{error}</p>}
  </section><iframe className="print-frame" ref={frame} title={t('Print document','प्रिंट दस्तावेज़')} key={url} onLoad={()=>{if(pending.current){pending.current=false;setLoaded(true);invoke()}}}/>
 </>
}
