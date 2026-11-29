'use client'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {useRouter} from 'next/navigation'
import Script from 'next/script'
import Image from 'next/image'
import Link from 'next/link'
import {Camera,FileText,Files,Printer,Settings2,Trash2,UploadCloud} from 'lucide-react'
import {AnimatePresence,motion,useReducedMotion} from 'motion/react'
import {api} from '@/lib/api-client'
import {money,quote,type Price} from '@/lib/print'
import {options,papers,type PrintOptions} from '@/lib/schemas'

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
   next.push({id:crypto.randomUUID(),file,thumbnail,state:'uploading',progress:0,pages:null,options:options.parse({})})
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
 return <form className="stack upload-form" onSubmit={submit}>
  <section className="card stack">
   <h2>{t('Add your documents','अपने दस्तावेज़ जोड़ें')}</h2>
   <div className={'dropzone '+(dragging?'dragging':'')} onDragOver={e=>{e.preventDefault();setDragging(true)}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);add(e.dataTransfer.files)}}>
    <UploadCloud size={35}/><strong>{t('Choose files or drop them here','फ़ाइलें चुनें या यहाँ छोड़ें')}</strong><small>{allowed.map(ext=>ext.toUpperCase()).join(', ')} · {maxMb} MB {t('per file','प्रति फ़ाइल')}</small>
    <div className="row wrap">
     <button className="button primary" type="button" disabled={files.length>=maxFiles} onClick={()=>picker.current?.click()}><Files size={17}/>{t('Choose files','फ़ाइलें चुनें')}</button>
     {allowed.some(type=>['jpg','png','webp'].includes(type))&&<button className="button soft" type="button" disabled={files.length>=maxFiles} onClick={()=>camera.current?.click()}><Camera size={17}/>{t('Scan with camera','कैमरे से स्कैन करें')}</button>}
    </div>
    <input ref={picker} aria-label={t('Upload documents','दस्तावेज़ अपलोड करें')} type="file" multiple accept={accept} className="sr-only" tabIndex={-1} onChange={e=>{if(e.target.files)add(e.target.files);e.target.value=''}}/>
    <input ref={camera} aria-label={t('Camera capture','कैमरा कैप्चर')} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={e=>{if(e.target.files?.length)add(e.target.files);e.target.value=''}}/>
   </div>
   <AnimatePresence initial={false}>
    {files.map(file=><motion.article key={file.id} initial={reduce?false:{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0}} className="upload-file">
     <div className="file-icon">{file.thumbnail||file.state==='READY'&&!file.thumbFailed?<Image src={file.thumbnail??('/api/upload/'+file.id+'?'+new URLSearchParams({slug,batch}))} alt="" width={44} height={49} unoptimized onError={()=>update(file.id,{thumbnail:undefined,thumbFailed:true})}/>:<FileText size={22}/>}</div>
     <div className="file-meta"><strong>{file.file.name}</strong><small>{file.state==='READY'?file.pages+' '+t('page(s)','पृष्ठ'):file.state==='PROCESSING'?t('Preparing document…','दस्तावेज़ तैयार हो रहा है…'):file.state==='uploading'?t('Uploading','अपलोड हो रहा है')+' '+file.progress+'%':file.error}</small>{['uploading','PROCESSING'].includes(file.state)&&<div className={'feed '+(file.state==='PROCESSING'?'processing':'')} role="progressbar" aria-label={file.state==='PROCESSING'?'Preparing':'Uploading'} aria-valuenow={file.state==='uploading'?file.progress:undefined}><i style={{width:file.progress+'%'}}/></div>}</div>
     {file.state==='failed'&&<button type="button" onClick={()=>send(file)} className="button soft small">{t('Retry','फिर कोशिश')}</button>}
     {file.state==='READY'&&<button type="button" className="icon-button" aria-label={t('Print options for ','प्रिंट विकल्प ')+file.file.name} onClick={()=>setEditing(file.id)}><Settings2 size={19}/></button>}
     <button type="button" className="icon-button" aria-label={t('Remove ','हटाएँ ')+file.file.name} onClick={()=>void remove(file)}><Trash2 size={17}/></button>
    </motion.article>)}
   </AnimatePresence>
  </section>
  {!!addons.length&&<section className="card stack"><h2>{t('Add-ons','अतिरिक्त विकल्प')}</h2>{addons.map(addon=><label className="check" key={addon.id}><input type="checkbox" checked={selected.includes(addon.id)} onChange={e=>setSelected(e.target.checked?[...selected,addon.id]:selected.filter(id=>id!==addon.id))}/>{addon.name} · {money(addon.paise)}</label>)}</section>}
  <section className="card stack"><h2>{t('Your pickup details','प्रिंट लेने की जानकारी')}</h2><div className="two"><label className="field">{t('Your name','आपका नाम')}<input required name="customerName" autoComplete="name" maxLength={80}/></label><label className="field">{phoneRequired?t('Phone number','फ़ोन नंबर'):t('Phone (optional)','फ़ोन (वैकल्पिक)')}<input required={phoneRequired} name="customerPhone" type="tel" autoComplete="tel" maxLength={24}/></label></div>
   <label className="check"><input required type="checkbox" name="consent"/><span>{t('I agree that my files will be deleted automatically within the shop’s retention period after completion.','मैं सहमत हूँ कि ऑर्डर पूरा होने के बाद दुकान की निर्धारित अवधि में फ़ाइलें अपने आप मिट जाएँगी।')}</span></label>
   <small>{t('Completed files are kept for '+retention+' hours. Unfinished files are kept for up to 72 hours.','पूर्ण फ़ाइलें '+retention+' घंटे रखी जाती हैं। अधूरी फ़ाइलें 72 घंटे तक रखी जाती हैं।')} <Link className="link" href="/privacy">{t('Privacy','गोपनीयता')}</Link></small>
   {sitekey&&<><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={()=>setLoaded(true)}/><div ref={widget}/></>}
  </section>
  {(invalid||error)&&<div className="notice error" role="alert">{error||invalid}</div>}
  <div className="checkout"><div><small>{pages} {t('printed sides','मुद्रित साइड')}</small><strong className="mono">{money(total)}</strong></div><button className="button primary" disabled={busy||!complete||Boolean(invalid)||Boolean(sitekey&&!captcha)}><Printer size={18}/>{busy?t('Sending…','भेज रहे हैं…'):t('Send to shop','दुकान को भेजें')}</button></div>
  <dialog ref={dialog} className="options-dialog" onClose={()=>setEditing(null)} onCancel={()=>setEditing(null)}>
   {current&&<section className="stack"><div className="row spread"><h2>{t('Print options','प्रिंट विकल्प')}</h2><button className="button soft small" type="button" onClick={()=>setEditing(null)}>{t('Done','पूर्ण')}</button></div>
   <p>{current.file.name}</p><div className="two">
   <label className="field">{t('Copies','प्रतियाँ')}<input type="number" min={1} max={99} value={current.options.copies} onChange={e=>update(current.id,{options:{...current.options,copies:Math.min(99,Math.max(1,Number(e.target.value)))}})}/></label>
   <label className="field">{t('Colour','रंग')}<select value={current.options.color} onChange={e=>update(current.id,{options:{...current.options,color:e.target.value as PrintOptions['color']}})}><option value="bw">{t('Black and white','श्याम-श्वेत')}</option><option value="color">{t('Colour','रंगीन')}</option></select></label>
   <label className="field">{t('Sides','साइड')}<select value={current.options.sides} onChange={e=>update(current.id,{options:{...current.options,sides:e.target.value as PrintOptions['sides']}})}><option value="single">{t('Single sided','एक तरफ़')}</option><option value="double">{t('Double sided','दोनों तरफ़')}</option></select></label>
   <label className="field">{t('Paper size','कागज़ का आकार')}<select value={current.options.paper} onChange={e=>update(current.id,{options:{...current.options,paper:e.target.value as PrintOptions['paper']}})}>{papers.map(paper=><option key={paper}>{paper}</option>)}</select></label>
   <label className="field">{t('Orientation','दिशा')}<select value={current.options.orientation} onChange={e=>update(current.id,{options:{...current.options,orientation:e.target.value as PrintOptions['orientation']}})}><option value="portrait">{t('Portrait','लंबवत')}</option><option value="landscape">{t('Landscape','क्षैतिज')}</option></select></label>
   <label className="field">{t('Pages per sheet','प्रति शीट पृष्ठ')}<select value={current.options.perSheet} onChange={e=>update(current.id,{options:{...current.options,perSheet:Number(e.target.value) as PrintOptions['perSheet']}})}><option>1</option><option>2</option><option>4</option></select></label>
   </div><label className="field">{t('Page range','पृष्ठ सीमा')}<input placeholder={t('All pages, or e.g. 1-3,5','सभी पृष्ठ या जैसे 1-3,5')} maxLength={300} value={current.options.range} onChange={e=>update(current.id,{options:{...current.options,range:e.target.value}})}/></label>
   <label className="field">{t('Note to shopkeeper','दुकानदार के लिए संदेश')}<textarea maxLength={500} value={current.options.note} onChange={e=>update(current.id,{options:{...current.options,note:e.target.value}})}/></label>
   <button className="button soft" type="button" onClick={()=>{setFiles(files.map(file=>({...file,options:{...current.options}})));setEditing(null)}}>{t('Apply to all files','सभी फ़ाइलों पर लागू करें')}</button>
   </section>}
  </dialog>
 </form>
}
