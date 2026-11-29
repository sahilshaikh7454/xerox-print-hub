'use client'
import Link from 'next/link'
import {usePathname,useRouter} from 'next/navigation'
import {signOut} from 'next-auth/react'
import {Activity,BarChart3,Bell,ClipboardList,FileClock,History,LayoutDashboard,LogOut,Menu,Printer,QrCode,Settings,Store,Users,LifeBuoy} from 'lucide-react'
import {useState} from 'react'
import {api} from '@/lib/api-client'

const shopNav=[
 ['/dashboard','Queue','कतार',LayoutDashboard],['/dashboard/history','History','इतिहास',History],['/dashboard/earnings','Earnings','कमाई',BarChart3],
 ['/dashboard/poster','QR poster','QR पोस्टर',QrCode],['/dashboard/settings','Settings','सेटिंग्स',Settings],['/dashboard/help','Help','सहायता',LifeBuoy],
] as const
const adminNav=[
 ['/admin','Overview','अवलोकन',LayoutDashboard],['/admin/shops','Shops','दुकानें',Store],['/admin/orders','Orders','ऑर्डर',ClipboardList],['/admin/announcements','Announcements','घोषणाएँ',Bell],
 ['/admin/settings','Settings','सेटिंग्स',Settings],['/admin/audit-log','Audit log','ऑडिट लॉग',FileClock],['/admin/admins','Admins','व्यवस्थापक',Users],['/admin/health','System health','सिस्टम स्वास्थ्य',Activity],
] as const
export function WorkNav({admin=false,hi=false}:{admin?:boolean;hi?:boolean}){
 const path=usePathname(),[collapsed,setCollapsed]=useState(false)
 return <nav className={'work-nav '+(collapsed?'collapsed':'')} aria-label={admin?'Administration':'Shop'}>
 <button className="icon-button collapse" aria-label={collapsed?'Expand menu':'Collapse menu'} onClick={()=>setCollapsed(!collapsed)}><Menu size={19}/></button>
 {(admin?adminNav:shopNav).map(([href,en,hindi,Icon],i)=>{
  const selected=path===href||(i>0&&path.startsWith(href+'/'))
  return <Link className={selected?'selected':''} key={href} href={href} aria-label={hi?hindi:en} title={hi?hindi:en} aria-current={selected?'page':undefined}><Icon size={19}/><span>{hi?hindi:en}</span></Link>
 })}
 <button className="work-signout" aria-label={hi?'लॉग आउट':'Sign out'} onClick={()=>void signOut({redirectTo:admin?'/login?role=admin':'/login'})}><LogOut size={19}/><span>{hi?'लॉग आउट':'Sign out'}</span></button>
 </nav>
}
export function OpenToggle({open,hi}:{open:boolean;hi:boolean}){
 const router=useRouter()
 const [value,setValue]=useState(open),[busy,setBusy]=useState(false),[error,setError]=useState('')
 async function toggle(){
  setBusy(true);setError('');setValue(!value)
  try{await api('/api/shop/open',{isOpen:!value});router.refresh()}catch(e){setValue(value);setError((e as Error).message)}finally{setBusy(false)}
 }
 return <div className="row"><button className="button soft small" aria-pressed={value} onClick={toggle} disabled={busy}><span className={'pill '+(value?'active':'inactive')}><Printer size={13}/> {value?(hi?'खुली':'Open'):(hi?'बंद':'Closed')}</span></button>{error&&<span role="alert">{error}</span>}</div>
}
