'use client'
import {useEffect,useRef,useState} from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {api} from '@/lib/api-client'
export function FilePrinter({id,name,mime,automatic}:{id:string;name:string;mime:string;automatic:boolean}){
 const [url,setUrl]=useState(''),[ready,setReady]=useState(false),[error,setError]=useState('')
 const frame=useRef<HTMLIFrameElement>(null),attempted=useRef(false)
 const picture=mime.startsWith('image/')
 useEffect(()=>{
  let cancelled=false,object=''
  void (async()=>{
   try{
    const link=await api<{url:string}>('/api/file-link/'+id+'?mode=preview')
    const response=await fetch(link.url)
    if(!response.ok)throw Error('File unavailable. Return to the inbox and try again.')
    object=URL.createObjectURL(await response.blob())
    if(cancelled)URL.revokeObjectURL(object)
    else setUrl(object)
   }catch(e){if(!cancelled)setError((e as Error).message)}
  })()
  return()=>{cancelled=true;if(object)URL.revokeObjectURL(object)}
 },[id])
 function print(){
  try{
   if(picture)window.print()
   else{const viewer=frame.current?.contentWindow;if(!viewer)throw Error();viewer.focus();viewer.print()}
  }catch{setError('Your browser could not open the print dialog. Open the file below and use its Print command.')}
 }
 useEffect(()=>{
  if(!ready||!automatic||attempted.current)return
  attempted.current=true
  const timer=setTimeout(()=>{
   try{if(picture)window.print();else{frame.current?.contentWindow?.focus();frame.current?.contentWindow?.print()}}
   catch{setError('Use Print now, or open the file in your browser viewer.')}
  },350)
  return()=>clearTimeout(timer)
 },[ready,automatic,picture])
 return <section className="file-printer"><header className="print-toolbar"><div><h1>{name}</h1><p>Choose your printer in the print dialog.</p></div><div className="row wrap"><button className="button primary" disabled={!ready} onClick={print}>Print now</button>{url&&<a className="button soft" href={url} target="_blank" rel="noopener noreferrer">Open file</a>}<Link className="button soft" href="/dashboard">Back to files</Link></div></header>
 {error&&<p className="notice error" role="alert">{error}</p>}{!url&&!error&&<p role="status">Loading file…</p>}
 {url&&(picture?<Image className="print-image" src={url} alt={name} width={1200} height={1600} unoptimized onLoad={()=>setReady(true)} onError={()=>setError('This image could not be opened.')}/>:<iframe ref={frame} className="print-pdf" title="Document to print" src={url} onLoad={()=>setReady(true)}/>)}
 </section>
}
