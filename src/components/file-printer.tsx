'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {Download,Printer,X} from 'lucide-react'
import {api} from '@/lib/api-client'
export function FilePrinter({id,name,mime,automatic,hi=false,close}:{id:string;name:string;mime:string;automatic:boolean;hi?:boolean;close?:()=>void}){
 const t=(en:string,hindi:string)=>hi?hindi:en
 const [url,setUrl]=useState(''),[ready,setReady]=useState(false),[error,setError]=useState('')
 const frame=useRef<HTMLIFrameElement>(null),attempted=useRef(false)
 const picture=mime.startsWith('image/')
 useEffect(()=>{
  let cancelled=false,object=''
  const controller=new AbortController()
  void (async()=>{
   try{
    const link=await api<{url:string}>('/api/file-link/'+id+'?mode=preview')
    const response=await fetch(link.url,{signal:controller.signal})
    if(!response.ok)throw Error('File unavailable. Return to the inbox and try again.')
    object=URL.createObjectURL(await response.blob())
    if(cancelled)URL.revokeObjectURL(object)
    else setUrl(object)
   }catch(e){if(!cancelled)setError((e as Error).message)}
  })()
  return()=>{cancelled=true;controller.abort();if(object)URL.revokeObjectURL(object)}
 },[id])
 const print=useCallback(()=>{
  try{
   if(picture)window.print()
   else{const viewer=frame.current?.contentWindow;if(!viewer)throw Error();viewer.focus();viewer.print()}
  }catch{setError(hi?'प्रिंट डायलॉग नहीं खुला। फ़ाइल डाउनलोड करके अपने डिवाइस से प्रिंट करें।':'Your browser could not open the print dialog. Download the file and print it from your device.')}
 },[picture,hi])
 useEffect(()=>{
  if(!ready||!automatic||attempted.current)return
  const timer=setTimeout(()=>{attempted.current=true;print()},350)
  return()=>clearTimeout(timer)
 },[ready,automatic,print])
 return <section className="file-printer"><header className="print-toolbar"><div className="print-title"><h1>{name}</h1><p>{t('Preview your file or choose a printer.','फ़ाइल देखें या प्रिंटर चुनें।')}</p></div><div className="print-controls"><button className="button primary" disabled={!ready} onClick={print}><Printer size={17}/>{t('Print now','अभी प्रिंट करें')}</button>{url&&<a className="button soft" href={url} download={name}><Download size={17}/>{t('Download','डाउनलोड')}</a>}{close?<button className="icon-button close-preview" onClick={close} aria-label={t('Close preview','प्रीव्यू बंद करें')}><X size={22}/></button>:<Link className="button soft" href="/dashboard">{t('Back to files','फ़ाइलों पर वापस')}</Link>}</div></header>

 {error&&<p className="notice error" role="alert">{error}</p>}{!url&&!error&&<p role="status">Loading file…</p>}
 {url&&(picture?<Image className="print-image" src={url} alt={name} width={1200} height={1600} unoptimized onLoad={()=>setReady(true)} onError={()=>setError('This image could not be opened.')}/>:<iframe ref={frame} className="print-pdf" title="Document to print" src={url} onLoad={()=>setReady(true)}/>)}
 </section>
}
