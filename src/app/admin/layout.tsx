import Link from 'next/link'
import {redirect} from 'next/navigation'
import type {Metadata} from 'next'
import {principal} from '@/server/access'
import {db} from '@/server/db'
import {Header} from '@/components/header'
import {AdminLanguage} from '@/i18n/admin-context'
import {WorkNav} from '@/components/work-nav'
import {locale,copy} from '@/i18n/config'
export const metadata:Metadata={title:'Administration',robots:{index:false,follow:false}}
export default async function AdminLayout({children}:{children:React.ReactNode}){
 const user=await principal()
 if(user?.role!=='SUPER_ADMIN')redirect('/login?role=admin')
 const lang=await locale(),heartbeat=await db.jobRun.findFirst({where:{name:'heartbeat',ok:true},orderBy:{finishedAt:'desc'}})
 const failing=await db.jobRun.findFirst({where:{ok:false,finishedAt:{gte:new Date(new Date().getTime()-86400000)}},orderBy:{finishedAt:'desc'}})
 const recovered=failing?await db.jobRun.findFirst({where:{name:failing.name,ok:true,finishedAt:{gt:failing.finishedAt}}}):null
 const warning=!heartbeat||new Date().getTime()-heartbeat.finishedAt.getTime()>150000||Boolean(failing&&!recovered)
 return <><Header simple/><div className="hub-bar"><div className="shell row spread"><div><small>{copy(lang,'Administration','व्यवस्थापन')}</small><strong>{user.name}</strong></div></div></div><div className="shell workspace"><WorkNav admin hi={lang==='hi'}/><main className="work stack">{warning&&<Link className="notice error" role="status" href="/admin/health">{copy(lang,'A system check needs attention. Open System health.','एक सिस्टम जाँच पर ध्यान दें। सिस्टम स्वास्थ्य खोलें।')}</Link>}<AdminLanguage language={lang}>{children}</AdminLanguage></main></div></>
}
