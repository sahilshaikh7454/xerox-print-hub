'use client'
import Link from 'next/link'
import {usePathname,useRouter} from 'next/navigation'
import {signOut} from 'next-auth/react'
import {Activity,Bell,ClipboardList,FileClock,History,LayoutDashboard,LogOut,Ellipsis,QrCode,Settings,Store,Users,LifeBuoy} from 'lucide-react'
import {useEffect,useRef,useState} from 'react'
import {api} from '@/lib/api-client'

const shopNav=[
 ['/dashboard','Files','फ़ाइलें',LayoutDashboard],['/dashboard/history','History','इतिहास',History],
 ['/dashboard/poster','QR poster','QR पोस्टर',QrCode],['/dashboard/settings','Settings','सेटिंग्स',Settings],['/dashboard/help','Help','सहायता',LifeBuoy],
] as const
const adminNav=[
 ['/admin','Overview','अवलोकन',LayoutDashboard],['/admin/shops','Shops','दुकानें',Store],['/admin/orders','Uploads','ऑर्डर',ClipboardList],['/admin/announcements','Announcements','घोषणाएँ',Bell],
 ['/admin/settings','Settings','सेटिंग्स',Settings],['/admin/audit-log','Audit log','ऑडिट लॉग',FileClock],['/admin/admins','Admins','व्यवस्थापक',Users],['/admin/health','Health','स्वास्थ्य',Activity],
] as const
const mobileAdminPrimary=new Set(['/admin','/admin/shops','/admin/orders','/admin/health'])
export function WorkNav({admin=false,hi=false}:{admin?:boolean;hi?:boolean}){
 const path=usePathname(),moreRef=useRef<HTMLDetailsElement>(null)
 const items=admin?adminNav:shopNav
 const isPrimary=(href:string,index:number)=>admin?mobileAdminPrimary.has(href):index<4
 useEffect(()=>{
  moreRef.current?.removeAttribute('open')
 },[path])
 useEffect(()=>{
  if(admin)return
  const key='printhub-session-refresh'
  const sync=()=>{
   try{
    const last=Number(localStorage.getItem(key)||0)
    if(Date.now()-last<21600000)return
    localStorage.setItem(key,String(Date.now()))
   }catch{}
   void fetch('/api/auth/session',{cache:'no-store'}).catch(()=>{})
  }
  sync()
  const timer=setInterval(sync,21600000)
  return()=>clearInterval(timer)
 },[admin])
 const handleSignOut=()=>{
  try{localStorage.removeItem('printhub-session-refresh')}catch{}
  void signOut({redirectTo:admin?'/login?role=admin':'/login'})
 }
 return <nav className={'work-nav '+(admin?'admin-nav':'shop-nav')} aria-label={admin?'Administration':'Shop'}>
 {items.map(([href,en,hindi,Icon],i)=>{
  const selected=path===href||(i>0&&path.startsWith(href+'/'))
  const extra=!isPrimary(href,i)
  return <Link className={[selected?'selected':'',extra?'desktop-nav-extra':''].filter(Boolean).join(' ')} key={href} href={href} aria-label={hi?hindi:en} title={hi?hindi:en} aria-current={selected?'page':undefined}><Icon size={19}/><span>{hi?hindi:en}</span></Link>
 })}
 <button className="work-signout desktop-nav-extra" aria-label={hi?'लॉग आउट':'Sign out'} onClick={handleSignOut}><LogOut size={19}/><span>{hi?'लॉग आउट':'Sign out'}</span></button>
 <details className="mobile-nav-more" ref={moreRef}><summary aria-label={hi?'और विकल्प':'More options'}><Ellipsis size={20}/><span>{hi?'और':'More'}</span></summary><div className="mobile-nav-menu" onClick={event=>{if((event.target as Element).closest('a,button'))moreRef.current?.removeAttribute('open')}}>{items.map(([href,en,hindi,Icon],i)=>{
  if(isPrimary(href,i))return null
  const selected=path===href||(i>0&&path.startsWith(href+'/'))
  return <Link key={href} href={href} className={selected?'selected':''} aria-current={selected?'page':undefined}><Icon size={18}/>{hi?hindi:en}</Link>
 })}<button onClick={handleSignOut}><LogOut size={18}/>{hi?'लॉग आउट':'Sign out'}</button></div></details>
 </nav>
}
export function OpenToggle({open,hi}:{open:boolean;hi:boolean}){
 const router=useRouter()
 const [value,setValue]=useState(open),[busy,setBusy]=useState(false),[error,setError]=useState('')
 async function toggle(){
  setBusy(true);setError('');setValue(!value)
  try{await api('/api/shop/open',{isOpen:!value});router.refresh()}catch(e){setValue(value);setError((e as Error).message)}finally{setBusy(false)}
 }
 return <div className="upload-toggle-wrap"><button className={'upload-toggle '+(value?'is-open':'')} aria-pressed={value} onClick={toggle} disabled={busy} title={value?(hi?'अपलोड रोकें':'Pause customer uploads'):(hi?'अपलोड शुरू करें':'Resume customer uploads')}><span className="toggle-track" aria-hidden="true"/><span>{value?(hi?'अपलोड चालू':'Uploads open'):(hi?'अपलोड बंद':'Uploads paused')}</span></button>{error&&<span className="upload-toggle-error" role="alert">{error}</span>}</div>
}
