'use client'
import {useEffect,useState} from 'react'
import {FilePreviewModal} from './file-preview-modal'
import {Download,FileSpreadsheet,FileText,Image as ImageIcon,Presentation,Printer,Trash2} from 'lucide-react'
import {api} from '@/lib/api-client'
import {previewable} from '@/lib/print'
export type InboxFile={id:string;originalName:string;mime:string;size:number}
export type InboxItem={id:string;code:string;customerName:string;customerPhone:string|null;createdAt:string;purgeAfter?:string;files:InboxFile[]}
export function formatBytes(bytes:number){return bytes<1048576?(bytes/1024).toFixed(1)+' KB':(bytes/1048576).toFixed(2)+' MB'}
function fileMeta(mime:string,name:string){
 const ext=name.includes('.')?name.split('.').pop()?.toUpperCase().slice(0,5):''
 if(mime==='application/pdf')return {kind:'pdf-symbol',badge:ext||'PDF',Icon:FileText}
 if(mime.startsWith('image/'))return {kind:'image-symbol',badge:ext||'IMG',Icon:ImageIcon}
 if(mime.includes('spreadsheet')||mime.includes('excel'))return {kind:'sheet-symbol',badge:ext||'XLS',Icon:FileSpreadsheet}
 if(mime.includes('presentation')||mime.includes('powerpoint'))return {kind:'slide-symbol',badge:ext||'PPT',Icon:Presentation}
 return {kind:'doc-symbol',badge:ext||'DOC',Icon:FileText}
}
export function FileList({files,hi,changed}:{files:InboxFile[];hi:boolean;changed?:()=>void}){
 const [error,setError]=useState(''),[busy,setBusy]=useState<string|null>(null),[selected,setSelected]=useState<{file:InboxFile;automatic:boolean}|null>(null)
 async function download(file:InboxFile){
  setError('');setBusy(file.id)
  try{
   const {url}=await api<{url:string}>('/api/file-link/'+file.id+'?mode=download')
   const link=document.createElement('a');link.href=url;link.download=file.originalName;document.body.append(link);link.click();link.remove()
  }catch(e){setError((e as Error).message)}finally{setBusy(null)}
 }
 async function removeFile(file:InboxFile){
  if(!confirm(hi?`"${file.originalName}" को स्थायी रूप से हटाएँ?`:`Delete "${file.originalName}" permanently?`))return
  setError('');setBusy('del:'+file.id)
  try{
   await api('/api/file/'+file.id,undefined,'DELETE')
   changed?.()
  }catch(e){setError((e as Error).message)}finally{setBusy(null)}
 }
 return <div className="inbox-files">{files.map(file=>{
  const {kind,badge,Icon}=fileMeta(file.mime,file.originalName),canPreview=previewable(file.mime),deleting=busy==='del:'+file.id
  return <div className="inbox-file" key={file.id}>
   <div className="file-identity">
    <span className={'file-symbol '+kind} aria-hidden="true"><Icon size={20}/></span>
    <div className="file-meta">
     <strong>{file.originalName}</strong>
     <small><span className="file-ext">{badge}</span> · {formatBytes(file.size)}</small>
    </div>
   </div>
   <div className={'file-actions'+(canPreview?'':' office-actions')}>
    {canPreview?<>
     <button className="button primary small" disabled={deleting} onClick={()=>setSelected({file,automatic:true})}><Printer size={15}/>{hi?'प्रिंट':'Print'}</button>
     <button className="button danger-soft small" disabled={Boolean(busy)} onClick={()=>void removeFile(file)}><Trash2 size={15}/>{hi?'हटाएँ':'Delete'}</button>
     <button className="button soft small" disabled={Boolean(busy)} onClick={()=>void download(file)}><Download size={15}/>{hi?'डाउनलोड':'Download'}</button>
    </>:<>
     <span className="office-hint">{hi?'ऐप में खोलें':'Open in app'}</span>
     <button className="button primary small" disabled={Boolean(busy)} onClick={()=>void download(file)}><Download size={15}/>{hi?'डाउनलोड':'Download'}</button>
     <button className="button danger-soft small" disabled={Boolean(busy)} onClick={()=>void removeFile(file)}><Trash2 size={15}/>{hi?'हटाएँ':'Delete'}</button>
    </>}
   </div>
  </div>
 })}{error&&<p role="alert" className="notice error">{error}</p>}{selected&&<FilePreviewModal id={selected.file.id} name={selected.file.originalName} mime={selected.file.mime} automatic={selected.automatic} hi={hi} close={()=>setSelected(null)}/>}</div >
}
export function ClearUpload({id,hi,changed}:{id:string;hi:boolean;changed:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 async function clear(){
  if(!confirm(hi?'इन फ़ाइलों को स्थायी रूप से मिटाएँ?':'Permanently delete these files?'))return
  setBusy(true);setError('')
  try{await api('/api/orders/'+id,{action:'purge'},'PATCH');changed()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <div className="clear-wrap"><button className="button soft small clear-files-btn" disabled={busy} onClick={()=>void clear()}><Trash2 size={15}/>{hi?'फ़ाइलें मिटाएँ':'Clear files'}</button>{error&&<p className="notice error" role="alert">{error}</p>}</div>
}
export function OrderDetail({id,hi,close,changed}:{id:string;hi:boolean;close?:()=>void;changed?:()=>void}){
 const [item,setItem]=useState<InboxItem|null>(null),[error,setError]=useState('')
 useEffect(()=>{let active=true;api<InboxItem>('/api/orders/'+id).then(data=>{if(active)setItem(data)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[id])
 const reload=()=>{api<InboxItem>('/api/orders/'+id).then(data=>setItem(data)).catch(()=>{});changed?.()}
 return <section className="card inbox-group">{close&&<div className="inbox-person"><button className="button soft small" onClick={close}>{hi?'बंद करें':'Close'}</button></div>}{error&&<p role="alert" className="notice error">{error}</p>}{item?<>
  <div className="inbox-person"><div className="inbox-customer"><div><h2>{item.customerName}</h2><small><span className="code-pill mono">{item.code}</span>{item.customerPhone&&<> · <a className="link" href={'tel:'+item.customerPhone}>{item.customerPhone}</a></>}</small></div></div>{!!item.files.length&&<ClearUpload id={id} hi={hi} changed={()=>{setItem({...item,files:[]});changed?.()}}/>}</div>
  <FileList files={item.files} hi={hi} changed={reload}/>{!item.files.length&&<div className="inbox-person"><p>{hi?'फ़ाइलें मिटाई गईं।':'Files have been cleared.'}</p></div>}
 </>:!error&&<div className="inbox-person"><p>{hi?'लोड हो रहा है…':'Loading…'}</p></div>}</section>
}
