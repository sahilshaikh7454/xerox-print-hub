'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import Link from 'next/link'
import {AnimatePresence,motion,useReducedMotion} from 'motion/react'
import {Bell,BellOff,ClipboardList,Clock3,FileStack,Printer,QrCode,ShoppingBag} from 'lucide-react'
import {api} from '@/lib/api-client'
import {money} from '@/lib/print'
import {options} from '@/lib/schemas'
import {OrderDetail} from './order-detail'
const states=['RECEIVED','PRINTING','READY'] as const
type QueueOrder={id:string;code:string;status:(typeof states)[number];customerName:string;customerPhone:string|null;totalPages:number;amount:number;paidAt:string|null;createdAt:string;_count:{files:number};files:{options:unknown}[]}
export function Queue({initial,hi,sound,desktop,slug}:{initial:QueueOrder[];hi:boolean;sound:boolean;desktop:boolean;slug:string}){
 const t=(en:string,hindi:string)=>hi?hindi:en
 const [orders,setOrders]=useState(initial),[active,setActive]=useState<(typeof states)[number]>('RECEIVED'),[live,setLive]=useState(false),[selected,setSelected]=useState<string|null>(null),[notice,setNotice]=useState(''),[muted,setMuted]=useState(true),[unread,setUnread]=useState(0),[desktopEnabled,setDesktopEnabled]=useState(false)
 const known=useRef(new Set(initial.map(order=>order.id))),audio=useRef<AudioContext|null>(null),dialog=useRef<HTMLDialogElement>(null),fetching=useRef(false),queued=useRef<boolean|null>(null)
 const preferences=useRef({muted,desktopEnabled})
 const reduce=useReducedMotion()
 useEffect(()=>{preferences.current={muted,desktopEnabled}},[muted,desktopEnabled])
 const refresh=useCallback(async(announce=false)=>{
  if(fetching.current){queued.current=Boolean(queued.current||announce);return}
  fetching.current=true
  try{
   do{
    queued.current=null
    const items=await api<QueueOrder[]>('/api/shop/queue')
    const fresh=items.filter(item=>item.status==='RECEIVED'&&!known.current.has(item.id))
    for(const item of items)known.current.add(item.id)
    if(announce&&fresh.length){
     setUnread(n=>n+fresh.length)
     const audioContext=audio.current
     if(!preferences.current.muted&&audioContext?.state==='running'){
      const tone=audioContext.createOscillator(), volume=audioContext.createGain()
      tone.type='sine';tone.frequency.setValueAtTime(740,audioContext.currentTime)
      volume.gain.setValueAtTime(.16,audioContext.currentTime);volume.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+.34)
      tone.connect(volume);volume.connect(audioContext.destination);tone.start();tone.stop(audioContext.currentTime+.34)
     }
     if(preferences.current.desktopEnabled&&'Notification' in window&&Notification.permission==='granted')new Notification('New print order',{body:fresh.map(item=>item.code).join(', '),tag:'print-order'})
    }
    setOrders(items)
    announce=queued.current===true
   }while(queued.current!==null)
  }catch(error){if((error as Error).message.includes('Sign in'))location.reload()}finally{fetching.current=false}
 },[])
 useEffect(()=>{
  let closed=false
  const source=new EventSource('/api/shop/stream')
  source.onopen=()=>{if(!closed)setLive(true)}
  source.onerror=()=>{if(!closed)setLive(false)}
  const sync=()=>void refresh(false)
  const change=()=>void refresh(true)
  source.addEventListener('sync',sync);source.addEventListener('change',change)
  source.addEventListener('revoked',()=>{source.close();location.reload()})
  const fallback=setInterval(()=>{if(source.readyState!==EventSource.OPEN)void refresh(true)},4500)
  return()=>{closed=true;source.close();clearInterval(fallback)}
 },[refresh])
 useEffect(()=>{
  const original=document.title
  if(unread)document.title='('+unread+') '+original
  const read=()=>{if(!document.hidden)setUnread(0)}
  document.addEventListener('visibilitychange',read)
  return()=>{document.title=original;document.removeEventListener('visibilitychange',read)}
 },[unread])
 useEffect(()=>{
  if(selected&&!dialog.current?.open)dialog.current?.showModal()
  if(!selected&&dialog.current?.open)dialog.current.close()
 },[selected])
 async function notifications(){
  const next=muted
  setMuted(!next)
  if(next&&sound&&'AudioContext' in window){audio.current??=new AudioContext();await audio.current.resume().catch(()=>{})}
  if(desktop&&'Notification' in window&&next){const result=await Notification.requestPermission().catch(()=>null);setDesktopEnabled(result==='granted')}
  if(!next)setDesktopEnabled(false)
  setNotice(next?t('Notifications enabled for this tab.','इस टैब के लिए सूचनाएँ चालू हैं।'):t('Notifications muted.','सूचनाएँ म्यूट हैं।'))
 }
 const stateText=hi?['मिला','प्रिंट हो रहा है','तैयार']:['New orders','Printing','Ready']
 const icons=[ClipboardList,Printer,ShoppingBag]
 return <><div className="row spread wrap">
  <div className="section-heading"><span className="queue-live"><i className="cyan-dot"/>{live?t('Live queue','लाइव कतार'):t('Checking for updates','अपडेट देख रहे हैं')}</span><h1>{t('Print orders','प्रिंट ऑर्डर')}</h1><p>{orders.length} {t('orders in progress','ऑर्डर चल रहे हैं')}</p><p className="queue-guide">{t('Open an order to view files, print, or mark it ready for pickup.','फ़ाइलें देखने, प्रिंट करने या तैयार करने के लिए ऑर्डर खोलें।')}</p></div>
  <div className="row wrap"><Link className="button soft small" href={'/'+slug} target="_blank">{t('Open customer page','ग्राहक पेज खोलें')}</Link><button className="button soft small" onClick={()=>void notifications()}>{muted?<BellOff size={17}/>:<Bell size={17}/>} {t('Notifications','सूचनाएँ')}{unread>0&&<span className="pill received">{unread}</span>}</button></div>
 </div>
 {notice&&<div role="status" className="notice">{notice}</div>}
 <div className="tabs queue-tabs" aria-label={t('Queue columns','कतार कॉलम')}>{states.map((state,index)=><button className={'button small '+(active===state?'selected':'')} aria-pressed={active===state} key={state} onClick={()=>setActive(state)}>{stateText[index]} {orders.filter(o=>o.status===state).length}</button>)}</div>
 <div className="queue-grid">
 {states.map((state,index)=>{
  const Icon=icons[index],list=orders.filter(order=>order.status===state)
  return <section className={'queue-column '+(active===state?'show':'')} key={state} aria-label={stateText[index]}><div className="row spread column-heading"><h2 className={'pill '+state.toLowerCase()}><Icon size={17}/>{stateText[index]}</h2><span className="mono muted">{list.length}</span></div>
   <div className="stack"><AnimatePresence initial={false}>{list.map(order=>{
    const values=order.files.flatMap(file=>{const result=options.safeParse(file.options);return result.success?[result.data]:[]})
    const summary=Array.from(new Set(values.map(value=>[value.paper,value.color==='bw'?'B/W':t('Colour','रंगीन'),value.sides==='double'?t('Duplex','दोनों तरफ़'):''].filter(Boolean).join(' · ')))).join(' / ')
    return <motion.button key={order.id} type="button" onClick={()=>{setSelected(order.id);setUnread(0)}} className="card queue-order stack" initial={reduce?false:{opacity:0,y:-10}} animate={{opacity:1,y:0}} exit={{opacity:0}}>
     <div className="row spread"><strong className="mono">{order.code}</strong><small>{new Date(order.createdAt).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})}</small></div><strong>{order.customerName}</strong>{order.customerPhone&&<small>{order.customerPhone}</small>}
     <div className="row"><FileStack size={16}/><small>{order._count.files} {t('files','फ़ाइलें')} · {order.totalPages} {t('sides','साइड')}</small></div>{summary&&<small>{summary}</small>}
     <div className="row spread"><b className="mono">{money(order.amount)}</b><span className={'pill '+(order.paidAt?'ready':'')}>{order.paidAt?t('Paid','भुगतान हुआ'):t('Unpaid','भुगतान बाकी')}</span></div>
    </motion.button>
   })}</AnimatePresence>{!list.length&&<div className="queue-empty"><Clock3 size={23}/><p>{state==='RECEIVED'?t('New orders will appear here automatically.','नए ऑर्डर यहाँ अपने आप दिखाई देंगे।'):state==='PRINTING'?t('No orders are being printed right now.','अभी कोई ऑर्डर प्रिंट नहीं हो रहा है।'):t('No orders are waiting for pickup.','कोई ऑर्डर लेने के लिए बाकी नहीं है।')}</p></div>}</div>
  </section>
 })}
 </div>
 {!orders.length&&<div className="card row spread wrap"><p>{t('Place your QR poster at the counter to receive print orders.','प्रिंट ऑर्डर लेने के लिए QR पोस्टर काउंटर पर रखें।')}</p><Link className="button primary small" href="/dashboard/poster"><QrCode size={17}/>{t('View QR poster','QR पोस्टर देखें')}</Link></div>}
 <dialog ref={dialog} className="order-drawer" onClose={()=>setSelected(null)} onCancel={()=>setSelected(null)}>{selected&&<OrderDetail id={selected} hi={hi} close={()=>setSelected(null)} changed={()=>void refresh()}/>}</dialog>
 </>
}
