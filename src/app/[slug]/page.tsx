import Image from 'next/image'
import {notFound} from 'next/navigation'
import {FileUp,MapPin,Phone,Send,ShieldCheck,Store} from 'lucide-react'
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
 const [shop,conf,l]=await Promise.all([db.shop.findUnique({where:{slug},select:{id:true,name:true,slug:true,logoKey:true,address:true,phone:true,greeting:true,status:true,validUntil:true,deletedAt:true,isOpen:true,settings:true}}),platform(),locale()])
 if(!shop||shop.deletedAt)notFound()
 const t=(en:string,hi:string)=>copy(l,en,hi),status=shopStatus(shop),prefs=rules.parse(shop.settings),e=env(),open=!conf.maintenance&&takingOrders(shop)
 const message=status==='PENDING'?t('This shop is not live yet','यह दुकान अभी लाइव नहीं है'):status!=='ACTIVE'||conf.maintenance?t('This shop is temporarily unavailable','यह दुकान अस्थायी रूप से उपलब्ध नहीं है'):t('This shop is closed for uploads','यह दुकान अभी अपलोड के लिए बंद है')
 const retentionLabel=prefs.autoDeleteMinutes>0?t(prefs.autoDeleteMinutes+' minutes',prefs.autoDeleteMinutes+' मिनट'):t(prefs.retention+' hours',prefs.retention+' घंटे')
 return <><Header simple/><main className="shell page"><div className="customer-width stack">
  <section className="card customer-shop stack"><div className="row"><div className="shop-icon">{shop.logoKey&&status==='ACTIVE'&&!conf.maintenance?<Image src={'/api/logo/'+slug} alt="" width={54} height={54} unoptimized/>:<Store size={26}/>}</div><div><h1>{shop.name}</h1><span className={'pill '+(open?'active':'inactive')}>{open?t('Accepting uploads','फ़ाइलें भेज सकते हैं'):t('Closed','बंद')}</span></div></div>
  {(shop.address||shop.phone)&&<div className="row wrap shop-contact">{shop.address&&<p className="row"><MapPin size={17}/>{shop.address}</p>}{shop.phone&&<a className="row link" href={'tel:'+shop.phone}><Phone size={16}/>{shop.phone}</a>}</div>}{shop.greeting&&status==='ACTIVE'&&<p>{shop.greeting}</p>}
  {open&&<div className="customer-guide"><span className="eyebrow">{t('From your phone to the counter','आपके फ़ोन से काउंटर तक')}</span><div><FileUp size={20}/><p><strong>{t('Choose your files','अपनी फ़ाइलें चुनें')}</strong><small>{t('Documents or photos, in one upload.','दस्तावेज़ या फ़ोटो, एक साथ अपलोड करें।')}</small></p></div><div><Send size={20}/><p><strong>{t('Send to this shop','इस दुकान को भेजें')}</strong><small>{t('Your name and phone are optional.','नाम और फ़ोन देना वैकल्पिक है।')}</small></p></div><div><ShieldCheck size={20}/><p><strong>{t('Shared only with this shop','सिर्फ़ इसी दुकान के साथ साझा')}</strong><small>{t('Files are automatically removed after '+retentionLabel+'.','फ़ाइलें '+retentionLabel+' बाद अपने आप मिट जाती हैं।')}</small></p></div></div>}
  </section>
  {open?<CustomerUpload slug={slug} hi={l==='hi'} maxFiles={e.MAX_FILES_PER_ORDER} maxMb={Math.min(conf.maxFileMb,prefs.maxFileMb,e.MAX_FILE_MB)} allowed={prefs.allowed.filter(type=>conf.allowed.includes(type))} retention={prefs.retention} autoDeleteMinutes={prefs.autoDeleteMinutes} sitekey={e.TURNSTILE_SECRET?e.TURNSTILE_SITE_KEY:''}/>:<section className="card stack"><h2>{message}</h2>{prefs.timings.from&&prefs.timings.to&&<p>{t('Usual hours (IST)','सामान्य समय (IST)')} · {prefs.timings.from}–{prefs.timings.to}</p>}</section>}
 </div></main><Footer customer/></>
}
