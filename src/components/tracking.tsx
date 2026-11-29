'use client'
import {useEffect,useState} from 'react'
import {Check,ClipboardList,FileText,Printer,ShoppingBag} from 'lucide-react'
import {motion,useReducedMotion} from 'motion/react'
import Image from 'next/image'
import Link from 'next/link'
import {money} from '@/lib/print'
import {api} from '@/lib/api-client'
import QRCode from 'qrcode'
const steps=['RECEIVED','PRINTING','READY','COLLECTED']
const icons=[ClipboardList,Printer,FileText,ShoppingBag]
export type TrackingData={code:string;status:string;amount:number;paidAt:string|null;cancelReason:string|null;totalPages:number;shop:{name:string;phone:string|null;upiId:string|null}}
export function Tracking({initial,slug,token,hi,sent}:{initial:TrackingData;slug:string;token:string;hi:boolean;sent:boolean}){
 const [order,setOrder]=useState(initial),[qr,setQr]=useState(''),[copied,setCopied]=useState(false)
 const t=(en:string,hindi:string)=>hi?hindi:en, reduced=useReducedMotion()
 const path='/api/track/'+slug+'/'+token
 useEffect(()=>{
  const source=new EventSource(path+'/stream')
  const refresh=()=>void api<TrackingData>(path).then(setOrder).catch(()=>{})
  source.addEventListener('change',refresh);source.addEventListener('sync',refresh)
  const poll=setInterval(()=>{if(source.readyState!==EventSource.OPEN)refresh()},5000)
  return()=>{source.close();clearInterval(poll)}
 },[path])
 const upi=order.status==='READY'&&!order.paidAt&&order.amount>0&&order.shop.upiId?'upi://pay?'+new URLSearchParams({pa:order.shop.upiId,pn:order.shop.name,am:(order.amount/100).toFixed(2),cu:'INR',tn:order.code}):''
 useEffect(()=>{let valid=true;if(upi)void QRCode.toDataURL(upi,{width:192,margin:2}).then(value=>{if(valid)setQr(value)}).catch(()=>{});return()=>{valid=false}},[upi])
 const state=steps.indexOf(order.status)
 const labels=hi?['मिला','प्रिंट हो रहा है','तैयार','ले लिया']:['Received','Printing','Ready','Collected']
 return <div className="customer-width stack">
  <section className="card track-hero center stack"><span className="eyebrow">{order.shop.name}</span>{sent&&<div className="track-confirm"><Check size={21}/>{t('Order sent to the shop','ऑर्डर दुकान को भेज दिया गया')}</div>}<div><small>{t('YOUR ORDER CODE','आपका ऑर्डर कोड')}</small><h1 className="mono">{order.code}</h1></div>
   <p>{t('Show this code at the counter when you collect your prints.','अपने प्रिंट लेते समय काउंटर पर यह कोड दिखाएँ।')}</p><div className="row wrap" style={{justifyContent:'center'}}><button className="button soft" onClick={async()=>{try{await navigator.clipboard.writeText(location.origin+'/'+slug+'/track/'+token);setCopied(true)}catch{setCopied(false)}}}>{copied?t('Link copied','लिंक कॉपी हुआ'):t('Copy tracking link','ट्रैकिंग लिंक कॉपी करें')}</button>{order.shop.phone&&<a href={'tel:'+order.shop.phone} className="button soft">{t('Call shop','दुकान को कॉल करें')}</a>}</div></section>
  {state<0?<div className="notice error" role="status">{t('This order was cancelled.','यह ऑर्डर रद्द कर दिया गया।')} {order.cancelReason}</div>:<section className="card stack"><h2>{t('Order status','ऑर्डर की स्थिति')}</h2><ol className="track-steps" aria-live="polite">{steps.map((step,index)=>{const Icon=icons[index];return <li key={step} className={index<=state?'done':''} aria-current={index===state?'step':undefined}>{index===state&&<motion.i layoutId="track-position" transition={reduced?{duration:0}:{type:'spring',stiffness:400,damping:30}}/>}<span>{index<state?<Check size={19}/>:<Icon size={19}/>}</span><b>{labels[index]}</b></li>})}</ol></section>}
  <section className="card stack"><div className="row spread"><div><h2>{order.paidAt?t('Paid','भुगतान हो गया'):t('Pay at the shop','दुकान पर भुगतान करें')}</h2><p>{order.totalPages} {t('printed sides','मुद्रित साइड')}</p></div><strong className="mono">{money(order.amount)}</strong></div>{upi&&<div className="row wrap">{qr&&<Image src={qr} width={145} height={145} alt={t('UPI payment QR','UPI भुगतान QR')} unoptimized/>}<a href={upi} className="button primary">{t('Open UPI app','UPI ऐप खोलें')}</a></div>}</section>
  <Link href={'/'+slug} className="link">{t('Back to shop','दुकान पर वापस जाएँ')}</Link>
 </div>
}
