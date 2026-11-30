'use client'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {useRouter} from 'next/navigation'
import Script from 'next/script'
import Image from 'next/image'
import Link from 'next/link'
import {Camera,Check,FileText,Files,Printer,Settings2,ShieldCheck,Trash2,UploadCloud} from 'lucide-react'
import {AnimatePresence,motion,useReducedMotion} from 'motion/react'
import {api} from '@/lib/api-client'
import {money,quote,type Price} from '@/lib/print'
import {options,type PrintOptions} from '@/lib/schemas'
import {PrintOptionsFields} from './print-options'

type State='uploading'|'PROCESSING'|'READY'|'CONVERSION_FAILED'|'failed'
type UploadItem={id:string;file:File;state:State;progress:number;pages:number|null;error?:string;options:PrintOptions;thumbnail?:string;thumbFailed?:boolean}
type ServerFile={id:string;status:'PROCESSING'|'READY'|'CONVERSION_FAILED';pages:number|null;error?:string}
type Widget={render:(container:HTMLElement,options:{sitekey:string;callback:(token:string)=>void;'expired-callback':()=>void;'error-callback':()=>void})=>string;reset:(id:string)=>void;remove:(id:string)=>void}
declare global {interface Window {turnstile?:Widget}}
type Props={slug:string;hi:boolean;maxFiles:number;maxMb:number;allowed:string[];phoneRequired:boolean;retention:number;minimum:number;prices:Price[];addons:{id:string;name:string;paise:number}[];sitekey:string}
export function CustomerUpload({slug,hi,maxFiles,maxMb,allowed,phoneRequired,retention,minimum,prices,addons,sitekey}:Props){
 const t=(en:string,hindi:string)=>hi?hindi:en,router=useRouter()
 const [batch,setBatch]=useState(''),[files,setFiles]=useState<UploadItem[]>([]),[selected,setSelected]=useState<string[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[editing,setEditing]=useState<string|null>(null),[dragging,setDragging]=useState(false)
 const [captcha,setCaptcha]=useState(''),[loaded,setLoaded]=useState(false)
 const [defaults,setDefaults]=useState<PrintOptions>(()=>options.parse({}))
 const widget=useRef<HTMLDivElement>(null), widgetId=useRef(''), requests=useRef(new Map<string,XMLHttpRequest>()), urls=useRef(new Set<string>()), picker=useRef<HTMLInputElement>(null), camera=useRef<HTMLInputElement>(null), dialog=useRef<HTMLDialogElement>(null)
 const reduce=useReducedMotion()
 useEffect(()=>{const pending=requests.current,objects=urls.current;return()=>{for(const req of pending.values())req.abort();for(const url of objects)URL.revokeObjectURL(url)}},[])
 useEffect(()=>{
  const service=window.turnstile
  if(!loaded||!sitekey||!widget.current||!service)return
  const id=service.render(widget.current,{sitekey,callback:setCaptcha,'expired-callback':()=>setCaptcha(''),'error-callback':()=>setCaptcha('')})
  widgetId.current=id
  return()=>service.remove(id)
 },[loaded,sitekey])
 const pending=files.some(file=>file.state==='PROCESSING')
 useEffect(()=>{
  if(!batch||!pending)return
  let done=false
  let running=false
  const refresh=async()=>{
   if(running)return
   running=true
   try{
    const rows=await api<ServerFile[]>('/api/upload?'+new URLSearchParams({slug,batch}))
    if(!done)setFiles(current=>current.map(file=>{
     const row=rows.find(item=>item.id===file.id)
     return row&&file.state==='PROCESSING'?{...file,state:row.status,pages:row.pages,error:row.error}:file
    }))
   }catch{}finally{running=false}
  }
  const interval=setInterval(()=>void refresh(),950)
  return()=>{done=true;clearInterval(interval)}
 },[batch,pending,slug])
 useEffect(()=>{
  if(editing&&!dialog.current?.open)dialog.current?.showModal()
  if(!editing&&dialog.current?.open)dialog.current.close()
 },[editing])
 function update(id:string,patch:Partial<UploadItem>){setFiles(current=>current.map(file=>file.id===id?{...file,...patch}:file))}
 function send(item:UploadItem,uploadBatch=batch){
  update(item.id,{state:'uploading',progress:0,error:undefined})
  const req=new XMLHttpRequest()
  requests.current.set(item.id,req)
  req.open('POST','/api/upload?'+new URLSearchParams({slug,batch:uploadBatch,id:item.id}))
  req.timeout=120000
  req.upload.onprogress=event=>{if(event.lengthComputable)update(item.id,{progress:Math.round(event.loaded/event.total*100)})}
  req.onload=()=>{
   requests.current.delete(item.id)
   let result:Partial<ServerFile>={}
   try{result=JSON.parse(req.responseText)}catch{}
   if(req.status>=200&&req.status<300&&result.status)update(item.id,{progress:100,state:result.status,pages:result.pages??null,error:result.error})
   else update(item.id,{state:'failed',error:result.error||t('Upload failed. Try again.','अपलोड विफल। फिर कोशिश करें।')})
  }
  req.onerror=req.ontimeout=()=>{requests.current.delete(item.id);update(item.id,{state:'failed',error:t('Connection interrupted. Tap retry.','कनेक्शन टूट गया। फिर कोशिश करें।')})}
  const body=new FormData();body.append('file',item.file);req.send(body)
 }
 function add(input:FileList|File[]){
  setError('')
  const uploadBatch=batch||crypto.randomUUID()
  if(!batch)setBatch(uploadBatch)
  const remaining=maxFiles-files.length, candidates=Array.from(input)
  if(candidates.length>remaining)setError(t('You reached the file limit for this order.','इस ऑर्डर की फ़ाइल सीमा पूरी हो गई।'))
  const next:UploadItem[]=[]
  for(const file of candidates.slice(0,Math.max(0,remaining))){
   if(!file.size||file.size>maxMb*1024*1024){setError(t('A file was empty or exceeded the upload limit.','एक फ़ाइल खाली थी या आकार सीमा से बड़ी थी।'));continue}
   const thumbnail=/^image\/(?:jpeg|png|webp)$/.test(file.type)?URL.createObjectURL(file):undefined
   if(thumbnail)urls.current.add(thumbnail)
   next.push({id:crypto.randomUUID(),file,thumbnail,state:'uploading',progress:0,pages:null,options:{...defaults}})
  }
  setFiles(current=>[...current,...next])
  for(const item of next)send(item,uploadBatch)
 }
 async function remove(item:UploadItem){
  requests.current.get(item.id)?.abort()
  requests.current.delete(item.id)
  try{await api('/api/upload?'+new URLSearchParams({slug,batch,id:item.id}),undefined,'DELETE')}
  catch(error){setError((error as Error).message);return}
  if(item.thumbnail){URL.revokeObjectURL(item.thumbnail);urls.current.delete(item.thumbnail)}
  setFiles(current=>current.filter(f=>f.id!==item.id))
 }
 let pages=0,total=0
 let invalid=''
 let complete=files.length>0
 for(const file of files){
  if(file.state!=='READY'||!file.pages){complete=false;continue}
  try{const cost=quote(file.pages,file.options,prices);pages+=cost.pages;total+=cost.amount}catch(error){invalid=(error as Error).message}
 }
 if(files.length)total=Math.max(total,minimum)+addons.filter(addon=>selected.includes(addon.id)).reduce((sum,addon)=>sum+addon.paise,0)
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('')
  const values=Object.fromEntries(new FormData(event.currentTarget))
  try{
   const result=await api<{trackingToken:string}>('/api/orders',{slug,batch,customerName:values.customerName,customerPhone:values.customerPhone,consent:values.consent==='on',captcha,addons:selected,files:files.map(file=>({id:file.id,options:file.options}))})
   router.push('/'+slug+'/track/'+result.trackingToken+'?sent=1')
  }catch(error){setError((error as Error).message);setBusy(false);if(widgetId.current){window.turnstile?.reset(widgetId.current);setCaptcha('')}}
 }
 const current=files.find(file=>file.id===editing)
 const accept=allowed.flatMap(ext=>ext==='jpg'?['.jpg','.jpeg']:['.'+ext]).join(',')
 function changeDefaults(patch:Partial<PrintOptions>){
  setDefaults(previous=>({...previous,...patch}))
  setFiles(previous=>previous.map(file=>({...file,options:{...file.options,...patch}})))
 }
 return <form className="stack upload-form" onSubmit={submit}>
  <ol className="upload-steps" aria-label={t('How to send your files','फ़ाइलें कैसे भेजें')}><li><UploadCloud size={17}/>{t('Choose files','फ़ाइलें चुनें')}</li><li><Settings2 size={17}/>{t('Print settings','प्रिंट सेटिंग')}</li><li><Check size={17}/>{t('Send to shop','दुकान को भेजें')}</li></ol>
  <section className="card stack upload-section">
   <div className="row spread"><h2>{t('Choose your files','अपनी फ़ाइलें चुनें')}</h2><small>{files.length}/{maxFiles} {t('files','फ़ाइलें')}</small></div>
   <div className={'dropzone '+(dragging?'dragging':'')} onDragOver={e=>{e.preventDefault();setDragging(true)}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);add(e.dataTransfer.files)}}>
    <span className="upload-icon"><UploadCloud size={30}/></span><strong>{t('What would you like to print?','आप क्या प्रिंट करना चाहते हैं?')}</strong><p>{t('Select documents from your phone or computer.','अपने फ़ोन या कंप्यूटर से दस्तावेज़ चुनें।')}</p>
    <div className="row wrap">
     <button className="button primary" type="button" disabled={files.length>=maxFiles} onClick={()=>picker.current?.click()}><Files size={17}/>{t('Choose files','फ़ाइलें चुनें')}</button>
     {allowed.some(type=>['jpg','png','webp'].includes(type))&&<button className="button soft" type="button" disabled={files.length>=maxFiles} onClick={()=>camera.current?.click()}><Camera size={17}/>{t('Take a photo','फ़ोटो लें')}</button>}
    </div>
    <small>{t('Up to','अधिकतम')} {maxMb} MB {t('per file','प्रति फ़ाइल')} · {t('or drag files here','या फ़ाइलें यहाँ छोड़ें')}</small>
    <input ref={picker} aria-label={t('Upload documents','दस्तावेज़ अपलोड करें')} type="file" multiple accept={accept} className="sr-only" tabIndex={-1} onChange={e=>{if(e.target.files)add(e.target.files);e.target.value=''}}/>
    <input ref={camera} aria-label={t('Camera capture','कैमरा कैप्चर')} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={e=>{if(e.target.files?.length)add(e.target.files);e.target.value=''}}/>
   </div>
   <details className="accepted-files"><summary>{t('Accepted file types','कौन-सी फ़ाइलें भेज सकते हैं')}</summary><p>{allowed.map(ext=>ext.toUpperCase()).join(', ')}</p></details>
   <AnimatePresence initial={false}>
    {files.map(file=><motion.article key={file.id} initial={reduce?false:{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0}} className="upload-file">
     <div className="file-icon">{file.thumbnail||file.state==='READY'&&!file.thumbFailed?<Image src={file.thumbnail??('/api/upload/'+file.id+'?'+new URLSearchParams({slug,batch}))} alt="" width={44} height={49} unoptimized onError={()=>update(file.id,{thumbnail:undefined,thumbFailed:true})}/>:<FileText size={22}/>}</div>
     <div className="file-meta"><strong>{file.file.name}</strong><small>{file.state==='READY'?file.pages+' '+t('page(s)','पृष्ठ'):file.state==='PROCESSING'?t('Preparing document…','दस्तावेज़ तैयार हो रहा है…'):file.state==='uploading'?t('Uploading','अपलोड हो रहा है')+' '+file.progress+'%':file.error}</small>{file.state==='READY'&&<small className="file-settings-summary">{file.options.copies} {file.options.copies===1?t('copy','प्रति'):t('copies','प्रतियाँ')} · {file.options.color==='bw'?t('Black & white','काला और सफ़ेद'):t('Colour','रंगीन')} · {file.options.paper} · {file.options.sides==='single'?t('One side','एक तरफ़'):t('Both sides','दोनों तरफ़')}{file.options.range&&<> · {t('Pages','पृष्ठ')} {file.options.range}</>}</small>}{['uploading','PROCESSING'].includes(file.state)&&<div className={'feed '+(file.state==='PROCESSING'?'processing':'')} role="progressbar" aria-label={file.state==='PROCESSING'?'Preparing':'Uploading'} aria-valuenow={file.state==='uploading'?file.progress:undefined}><i style={{width:file.progress+'%'}}/></div>}</div>
     {file.state==='failed'&&<button type="button" onClick={()=>send(file)} className="button soft small">{t('Retry','फिर कोशिश')}</button>}
     {file.state==='READY'&&<button type="button" className="button soft small file-edit" aria-label={t('Print options for ','प्रिंट विकल्प ')+file.file.name} onClick={()=>setEditing(file.id)}><Settings2 size={16}/>{t('Edit','बदलें')}</button>}
     <button type="button" className="icon-button" aria-label={t('Remove ','हटाएँ ')+file.file.name} onClick={()=>void remove(file)}><Trash2 size={17}/></button>
    </motion.article>)}
   </AnimatePresence>
  </section>
  <section className="card stack" aria-label={t('Default print settings','सभी फ़ाइलों की प्रिंट सेटिंग')}><div><h2>{t('How should we print?','प्रिंट कैसे करें?')}</h2><p className="section-help">{t('Changes here apply to all files. Use Edit for a different setting on one file.','यहाँ बदलाव सभी फ़ाइलों पर लागू होगा। किसी एक फ़ाइल के लिए बदलें दबाएँ।')}</p></div><PrintOptionsFields value={defaults} onChange={changeDefaults} hi={hi}/></section>
  {!!addons.length&&<details className="card optional-extras"><summary>{t('Extra services (optional)','अतिरिक्त सेवाएँ (वैकल्पिक)')}</summary><div>{addons.map(addon=><label className="check" key={addon.id}><input type="checkbox" checked={selected.includes(addon.id)} onChange={e=>setSelected(e.target.checked?[...selected,addon.id]:selected.filter(id=>id!==addon.id))}/>{addon.name} · {money(addon.paise)}</label>)}</div></details>}
  <section className="card stack"><div><h2>{t('Your details','आपकी जानकारी')}</h2><p className="section-help">{t('So the shop knows who to hand the prints to.','ताकि दुकान को पता हो कि प्रिंट किसे देने हैं।')}</p></div><div className="two pickup-fields"><label className="field">{t('Your name','आपका नाम')}<input required name="customerName" autoComplete="name" maxLength={80} placeholder={t('Enter your name','अपना नाम लिखें')}/></label><label className="field">{phoneRequired?t('Phone number','फ़ोन नंबर'):t('Phone (optional)','फ़ोन (वैकल्पिक)')}<input required={phoneRequired} name="customerPhone" type="tel" autoComplete="tel" maxLength={24} placeholder={t('Mobile number','मोबाइल नंबर')}/></label></div>
   <label className="check consent"><input required type="checkbox" name="consent"/><span>{t('I agree to share these files with the shop for printing and have them deleted automatically.','मैं प्रिंट के लिए दुकान को फ़ाइलें भेजने और उन्हें अपने आप मिटाने की सहमति देता हूँ।')}</span></label>
   <small>{t('Completed files are kept for '+retention+' hours. Unfinished files are kept for up to 72 hours.','पूर्ण फ़ाइलें '+retention+' घंटे रखी जाती हैं। अधूरी फ़ाइलें 72 घंटे तक रखी जाती हैं।')} <Link className="link" href="/privacy">{t('Privacy','गोपनीयता')}</Link></small>
   {sitekey&&<><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={()=>setLoaded(true)}/><div ref={widget}/></>}
  </section>
  {(invalid||error)&&<div className="notice error" role="alert">{error||invalid}</div>}
  <div className="privacy-hint"><ShieldCheck size={17}/>{t('No account needed. Pay at the shop.','खाता बनाने की ज़रूरत नहीं। दुकान पर भुगतान करें।')}</div>
  <div className={'checkout '+(files.length?'has-files':'')}><div><small>{t('Estimated total','अनुमानित कुल')}</small><strong className="mono">{money(total)}</strong><small>{pages} {t('printed sides','मुद्रित साइड')}</small></div><button className="button primary" disabled={busy||!complete||Boolean(invalid)||Boolean(sitekey&&!captcha)}><Printer size={18}/>{busy?t('Sending…','भेज रहे हैं…'):t('Send to shop','दुकान को भेजें')}</button>{!complete&&<small className="checkout-help" role="status">{files.length?t('Wait for your files to finish uploading and preparing. Remove or retry any failed file.','फ़ाइलें तैयार होने तक रुकें। विफल फ़ाइल हटाएँ या फिर कोशिश करें।'):t('Choose a file above to get started.','शुरू करने के लिए ऊपर फ़ाइल चुनें।')}</small>}</div>
  <dialog ref={dialog} className="options-dialog" onClose={()=>setEditing(null)} onCancel={()=>setEditing(null)}>
   {current&&<section className="stack"><div className="row spread"><h2>{t('Print options','प्रिंट विकल्प')}</h2><button className="button soft small" type="button" onClick={()=>setEditing(null)}>{t('Done','पूर्ण')}</button></div>
   <p className="filename">{current.file.name}</p><PrintOptionsFields key={current.id} value={current.options} onChange={patch=>update(current.id,{options:{...current.options,...patch}})} hi={hi} advanced/>
   <button className="button soft" type="button" onClick={()=>{setDefaults({...current.options});setFiles(previous=>previous.map(file=>({...file,options:{...current.options}})));setEditing(null)}}>{t('Apply to all files','सभी फ़ाइलों पर लागू करें')}</button>
   </section>}
  </dialog>
 </form>
}
