'use client'
import {useEffect,useRef} from 'react'
import {createPortal} from 'react-dom'
import {FilePrinter} from './file-printer'

export function FilePreviewModal({id,name,mime,automatic,hi,close}:{id:string;name:string;mime:string;automatic:boolean;hi:boolean;close:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  const surface=dialog.current,previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow
  surface?.showModal()
  document.body.style.overflow='hidden'
  return()=>{surface?.close();document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus()}
 },[])
 return createPortal(<dialog ref={dialog} className="file-modal" aria-label={(hi?'फ़ाइल प्रीव्यू: ':'File preview: ')+name} onCancel={event=>{event.preventDefault();close()}} onClick={event=>{
  if(event.target!==event.currentTarget)return
  const box=event.currentTarget.getBoundingClientRect()
  if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)close()
 }}><FilePrinter key={id} id={id} name={name} mime={mime} automatic={automatic} hi={hi} close={close}/></dialog>,document.body)
}
