'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import {Download,Eye,FileText,Image as ImageIcon,Printer,Trash2} from 'lucide-react'
import {api} from '@/lib/api-client'
export type InboxFile={id:string;originalName:string;mime:string;size:number}
export type InboxItem={id:string;code:string;customerName:string;customerPhone:string|null;createdAt:string;files:InboxFile[]}
export function FileList({files,hi}:{files:InboxFile[];hi:boolean}){
 const [error,setError]=useState(''),[busy,setBusy]=useState<string|null>(null)
 async function open(file:InboxFile,mode:'preview'|'download'){
  setError('');setBusy(file.id)
  const tab=mode==='preview'?window.open('about:blank','_blank'):null
  if(tab)tab.opener=null
  try{
   const {url}=await api<{url:string}>('/api/file-link/'+file.id+'?mode='+mode)
   if(tab)tab.location.replace(url)
   else if(mode==='preview')setError(hi?'पॉप-अप की अनुमति दें या फ़ाइल डाउनलोड करें।':'Allow pop-ups or download the file.')
   else{const link=document.createElement('a');link.href=url;link.download=file.originalName;document.body.append(link);link.click();link.remove()}
  }catch(e){tab?.close();setError((e as Error).message)}finally{setBusy(null)}
 }
 return <>{files.map(file=><div className="inbox-file" key={file.id}><div className="file-identity"><span className={'file-symbol '+(file.mime.startsWith('image/')?'image-symbol':'')} aria-hidden="true">{file.mime.startsWith('image/')?<ImageIcon size={22}/>:<FileText size={22}/>}</span><div className="file-meta"><strong>{file.originalName}</strong><small>{file.size<1048576?(file.size/1024).toFixed(1)+' KB':(file.size/1048576).toFixed(2)+' MB'}</small></div></div><div className="file-actions">
 {['application/pdf','image/jpeg','image/png','image/webp'].includes(file.mime)&&<><Link className="button primary small" href={'/dashboard/file/'+file.id+'?print=1'} target="_blank" rel="noopener"><Printer size={16}/>{hi?'प्रिंट':'Print'}</Link><Link className="button soft small" href={'/dashboard/file/'+file.id} target="_blank" rel="noopener"><Eye size={16}/>{hi?'देखें':'Preview'}</Link></>}

 <button className="button soft small" disabled={busy===file.id} onClick={()=>void open(file,'download')}><Download size={16}/>{hi?'डाउनलोड':'Download'}</button></div></div>)}{error&&<p role="alert" className="notice error">{error}</p>}</>
}
export function ClearUpload({id,hi,changed}:{id:string;hi:boolean;changed:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 async function clear(){
  if(!confirm(hi?'इन फ़ाइलों को स्थायी रूप से मिटाएँ?':'Permanently delete these files?'))return
  setBusy(true);setError('')
  try{await api('/api/orders/'+id,{action:'purge'},'PATCH');changed()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <><button className="button soft small" disabled={busy} onClick={()=>void clear()}><Trash2 size={15}/>{hi?'फ़ाइलें मिटाएँ':'Clear files'}</button>{error&&<p role="alert">{error}</p>}</>
}
export function OrderDetail({id,hi,close,changed}:{id:string;hi:boolean;close?:()=>void;changed?:()=>void}){
 const [item,setItem]=useState<InboxItem|null>(null),[error,setError]=useState('')
 useEffect(()=>{let active=true;api<InboxItem>('/api/orders/'+id).then(data=>{if(active)setItem(data)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[id])
 return <section className="card stack">{close&&<button className="button soft" onClick={close}>{hi?'बंद करें':'Close'}</button>}{error&&<p role="alert">{error}</p>}{item?<><h2>{item.customerName} <small>{item.code}</small></h2>{item.customerPhone&&<p>{item.customerPhone}</p>}<FileList files={item.files} hi={hi}/>{!!item.files.length&&<ClearUpload id={id} hi={hi} changed={()=>{setItem({...item,files:[]});changed?.()}}/>}{!item.files.length&&<p>{hi?'फ़ाइलें मिटाई गईं।':'Files have been cleared.'}</p>}</>:!error&&<p>Loading…</p>}</section>
}
