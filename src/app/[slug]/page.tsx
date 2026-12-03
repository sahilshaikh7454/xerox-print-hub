import {notFound} from 'next/navigation'
import type {Metadata} from 'next'
import {Header,Footer} from '@/components/header'
import {CustomerUpload} from '@/components/customer-upload'
import {env} from '@/lib/env'
import {rules,slug as slugSchema} from '@/lib/schemas'
import {locale,copy} from '@/i18n/config'
import {db} from '@/server/db'
import {platform,shopStatus,takingOrders} from '@/server/platform'
export async function generateMetadata({params}:{params:Promise<{slug:string}>}):Promise<Metadata>{
 const {slug}=await params
 const shop=slugSchema.safeParse(slug).success?await db.shop.findUnique({where:{slug},select:{name:true,status:true,validUntil:true,deletedAt:true}}):null
 return shop&&shopStatus(shop)==='ACTIVE'?{title:shop.name,description:'Send documents to '+shop.name+' for printing.'}:{title:'Shop link',robots:{index:false}}
}
export default async function CustomerShop({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params
 if(!slugSchema.safeParse(slug).success)notFound()
 const [shop,conf,l]=await Promise.all([db.shop.findUnique({where:{slug},select:{id:true,name:true,slug:true,status:true,validUntil:true,deletedAt:true,isOpen:true,settings:true}}),platform(),locale()])
 if(!shop||shop.deletedAt)notFound()
 const t=(en:string,hi:string)=>copy(l,en,hi),status=shopStatus(shop),prefs=rules.parse(shop.settings),e=env(),open=!conf.maintenance&&takingOrders(shop)
 const message=status==='PENDING'?t('This shop is not live yet','यह दुकान अभी लाइव नहीं है'):status!=='ACTIVE'||conf.maintenance?t('This shop is temporarily unavailable','यह दुकान अस्थायी रूप से उपलब्ध नहीं है'):t('This shop is closed for uploads','यह दुकान अभी अपलोड के लिए बंद है')
 return <><Header simple/><main className="shell page"><div className="customer-width stack">
  {open?<CustomerUpload slug={slug} hi={l==='hi'} maxFiles={e.MAX_FILES_PER_ORDER} maxMb={Math.min(conf.maxFileMb,prefs.maxFileMb,e.MAX_FILE_MB)} allowed={prefs.allowed.filter(type=>conf.allowed.includes(type))} retention={prefs.retention} autoDeleteMinutes={prefs.autoDeleteMinutes} sitekey={e.TURNSTILE_SECRET?e.TURNSTILE_SITE_KEY:''}/>:<section className="card stack"><h2>{message}</h2>{prefs.timings.from&&prefs.timings.to&&<p>{t('Usual hours (IST)','सामान्य समय (IST)')} · {prefs.timings.from}–{prefs.timings.to}</p>}</section>}
 </div></main><Footer customer/></>
}
