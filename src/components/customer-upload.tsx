'use client'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import Script from 'next/script'
import Link from 'next/link'
import {Check,FileText,Trash2,UploadCloud} from 'lucide-react'
import {api} from '@/lib/api-client'

type Item={id:string;file:File;state:'waiting'|'uploading'|'ready'|'failed';progress:number;error?:string}
type Widget={render:(container:HTMLElement,options:{sitekey:string;callback:(token:string)=>void;'expired-callback':()=>void;'error-callback':()=>void})=>string;reset:(id:string)=>void;remove:(id:string)=>void}
declare global {interface Window {turnstile?:Widget}}
type Props={slug:string;hi:boolean;maxFiles:number;maxMb:number;allowed:string[];retention:number;autoDeleteMinutes?:number;sitekey:string}
export function CustomerUpload({slug,hi,maxFiles,maxMb,allowed,retention,autoDeleteMinutes=0,sitekey}:Props){
 const t=(en:string,hindi:string)=>hi?hindi:en
 const [files,setFiles]=useState<Item[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[receipt,setReceipt]=useState(''),[dragging,setDragging]=useState(false)
 const [captcha,setCaptcha]=useState(''),[loaded,setLoaded]=useState(false)
 const batch=useRef(''),picker=useRef<HTMLInputElement>(null),requests=useRef(new Map<string,XMLHttpRequest>()),pending=useRef<Item[]>([]),mounted=useRef(true),widget=useRef<HTMLDivElement>(null),widgetId=useRef('')
 const count=useRef(0),cancelled=useRef(new Set<string>())
 useEffect(()=>{mounted.current=true;const current=requests.current;return()=>{mounted.current=false;pending.current=[];for(const request of current.values())request.abort()}},[])
 useEffect(()=>{
  const service=window.turnstile
  if(!loaded||!sitekey||!widget.current||!service)return
  const id=service.render(widget.current,{sitekey,callback:setCaptcha,'expired-callback':()=>setCaptcha(''),'error-callback':()=>setCaptcha('')})
  widgetId.current=id
  return()=>service.remove(id)
 },[loaded,sitekey,receipt])
 function update(id:string,patch:Partial<Item>){if(mounted.current)setFiles(current=>current.map(file=>file.id===id?{...file,...patch}:file))}
 function pump(){
  while(mounted.current&&requests.current.size<2&&pending.current.length){
   const item=pending.current.shift()!
   if(cancelled.current.has(item.id))continue
   const req=new XMLHttpRequest()
   requests.current.set(item.id,req)
   update(item.id,{state:'uploading',progress:0,error:undefined})
   req.open('POST','/api/upload?'+new URLSearchParams({slug,batch:batch.current,id:item.id}))
   req.timeout=120000
   req.upload.onprogress=e=>{if(e.lengthComputable)update(item.id,{progress:Math.round(e.loaded/e.total*100)})}
   req.onload=()=>{
    let result:{error?:string}={}
    try{result=JSON.parse(req.responseText)}catch{}
    if(req.status>=200&&req.status<300)update(item.id,{state:'ready',progress:100})
    else update(item.id,{state:'failed',error:result.error||t('Upload failed. Retry.','अपलोड नहीं हुआ। फिर कोशिश करें।')})
   }
   req.onerror=req.ontimeout=()=>update(item.id,{state:'failed',error:t('Connection interrupted. Retry.','कनेक्शन टूट गया। फिर कोशिश करें।')})
   req.onloadend=()=>{requests.current.delete(item.id);pump()}
   const body=new FormData();body.append('file',item.file);req.send(body)
  }
 }
 function add(input:FileList|File[]){
  if(busy)return
  setError('');batch.current||=crypto.randomUUID()
  const next:Item[]=[]
  for(const file of Array.from(input)){
   if(count.current>=maxFiles){setError(t('File limit reached.','फ़ाइल सीमा पूरी हो गई।'));break}
   if(!file.size||file.size>maxMb*1048576){setError(t('Choose a non-empty file under '+maxMb+' MB.','खाली फ़ाइल न चुनें। सीमा '+maxMb+' MB है।'));continue}
   count.current++
   next.push({id:crypto.randomUUID(),file,state:'waiting',progress:0})
  }
  setFiles(current=>[...current,...next]);pending.current.push(...next);pump()
 }
 async function remove(item:Item){
  cancelled.current.add(item.id)
  requests.current.get(item.id)?.abort()
  try{
   await api('/api/upload?'+new URLSearchParams({slug,batch:batch.current,id:item.id}),undefined,'DELETE')
   count.current--;setFiles(current=>current.filter(file=>file.id!==item.id))
  }catch(e){setError((e as Error).message)}
 }
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('')
  const values=new FormData(event.currentTarget)
  try{
   const result=await api<{code:string}>('/api/orders',{slug,batch:batch.current,customerName:values.get('customerName')||'',customerPhone:values.get('customerPhone')||'',consent:true,captcha,files:files.map(({id})=>({id}))})
   setReceipt(result.code)
  }catch(e){setError((e as Error).message);if(widgetId.current){window.turnstile?.reset(widgetId.current);setCaptcha('')}}finally{setBusy(false)}
 }
 if(receipt)return <section className="card stack sent-receipt" role="status"><Check size={36}/><h2>{t('Files sent!','फ़ाइलें भेज दी गईं!')}</h2><p>{t('Your shop has received your files.','आपकी फ़ाइलें दुकान को मिल गई हैं।')}</p><strong className="mono">{receipt}</strong><button className="button primary" onClick={()=>{setReceipt('');setFiles([]);batch.current='';count.current=0;setCaptcha('')}}>{t('Send more files','और फ़ाइलें भेजें')}</button></section>
 const ready=files.length>0&&files.every(file=>file.state==='ready')
 return <form className="card stack simple-upload" onSubmit={submit}>
  <div className="upload-heading"><span>{t('Customer upload','ग्राहक अपलोड')}</span><small>{t('No sign-in needed','लॉगिन की ज़रूरत नहीं')}</small></div>
  <div className={'dropzone '+(dragging?'dragging':'')} onDragOver={e=>{e.preventDefault();setDragging(true)}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);add(e.dataTransfer.files)}}>
   <span className="upload-symbol"><UploadCloud size={34}/></span><h2>{t('Upload your files','अपनी फ़ाइलें अपलोड करें')}</h2><p>{t('Choose files or drop them here.','फ़ाइलें चुनें या यहाँ छोड़ें।')}</p>
   <button type="button" className="button primary" disabled={busy||files.length>=maxFiles} onClick={()=>picker.current?.click()}>{t('Choose files','फ़ाइलें चुनें')}</button>
   <small>{allowed.map(type=>type.toUpperCase()).join(', ')} · {maxMb} MB/{t('file','फ़ाइल')} · {maxFiles} {t('files max','फ़ाइलें अधिकतम')}</small>
   <input ref={picker} type="file" multiple aria-label="Upload documents" className="sr-only" accept={allowed.flatMap(ext=>ext==='jpg'?['.jpg','.jpeg']:['.'+ext]).join(',')} disabled={busy} onChange={e=>{if(e.target.files)add(e.target.files);e.target.value=''}}/>
  </div>
  <div className="selected-files" aria-label="Selected files">{files.map(file=><div className="upload-file" key={file.id}><FileText size={22}/><div className="file-meta"><strong>{file.file.name}</strong><small>{file.state==='ready'?t('Uploaded','अपलोड हो गया'):file.state==='uploading'?file.progress+'%':file.state==='waiting'?t('Waiting to upload','अपलोड की प्रतीक्षा'):file.error}</small>{file.state==='uploading'&&<progress aria-label={'Uploading '+file.file.name} max={100} value={file.progress}/>}</div>
   {file.state==='failed'&&<button type="button" className="button soft small" onClick={()=>{update(file.id,{state:'waiting'});pending.current.push(file);pump()}}>{t('Retry','फिर कोशिश करें')}</button>}
   <button type="button" className="icon-button" disabled={busy} aria-label={'Remove '+file.file.name} onClick={()=>void remove(file)}><Trash2 size={17}/></button></div>)}</div>
  <div className="two"><label className="field">{t('Name (optional)','नाम (वैकल्पिक)')}<input name="customerName" autoComplete="name" maxLength={80}/></label><label className="field">{t('Phone (optional)','फ़ोन (वैकल्पिक)')}<input name="customerPhone" type="tel" autoComplete="tel" maxLength={24}/></label></div>
  <small>{t('By sending, you share these files with this shop. Files are automatically deleted after '+(autoDeleteMinutes>0?autoDeleteMinutes+' minutes':retention+' hours')+'.','भेजने पर ये फ़ाइलें दुकान को मिलेंगी। '+(autoDeleteMinutes>0?autoDeleteMinutes+' मिनट':retention+' घंटे')+' बाद फ़ाइलें अपने आप मिट जाएँगी।')} <Link className="link" href="/privacy">{t('Privacy','गोपनीयता')}</Link></small>
  {sitekey&&<><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={()=>setLoaded(true)}/><div ref={widget}/></>}
  {error&&<p className="notice error" role="alert">{error}</p>}
  <div className={'send-dock'+(files.length?' has-files':'')}><div aria-live="polite"><strong>{files.length} {t('files selected','फ़ाइलें चुनी गईं')}</strong><small>{ready?t('Ready to send','भेजने के लिए तैयार'):t('Choose files and wait for upload','फ़ाइलें चुनें और अपलोड होने दें')}</small></div><button className="button primary send-files" disabled={busy||!ready||Boolean(sitekey&&!captcha)}>{busy?t('Sending…','भेज रहे हैं…'):t('Send to shop','दुकान को भेजें')}</button></div>
 </form>
}
