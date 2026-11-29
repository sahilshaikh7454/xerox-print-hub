import {redirect} from 'next/navigation'
import type {Metadata} from 'next'
import {principal} from '@/server/access'
import {db} from '@/server/db'
import {platform,shopStatus} from '@/server/platform'
import {Header} from '@/components/header'
import {OpenToggle,WorkNav} from '@/components/work-nav'
import {locale,copy} from '@/i18n/config'
export const metadata:Metadata={robots:{index:false,follow:false},title:'Shop dashboard'}
export default async function Dashboard({children}:{children:React.ReactNode}){
 const user=await principal()
 if(!user||user.role!=='SHOPKEEPER')redirect('/login')
 if(!user.shop)redirect('/onboarding')
 const shop=user.shop,status=shopStatus(shop),now=new Date()
 const [lang,config,news]=await Promise.all([locale(),platform(),db.announcement.findMany({where:{OR:[{shopIds:{isEmpty:true}},{shopIds:{has:shop.id}}]},orderBy:{createdAt:'desc'},take:3})])
 const t=(en:string,hi:string)=>copy(lang,en,hi)
 if(status==='INACTIVE'||status==='SUSPENDED')return <><Header simple/><main className="shell page"><div className="card narrow stack"><h1>{t('Your shop is unavailable','आपकी दुकान उपलब्ध नहीं है')}</h1><p>{shop.statusReason||t('Please contact platform support.','प्लेटफ़ॉर्म सहायता से संपर्क करें।')}</p><p>{[config.supportEmail,config.supportPhone,config.supportWhatsapp].filter(Boolean).join(' · ')}</p></div></main></>
 return <><Header simple/><div className="hub-bar"><div className="shell row spread"><div><small>{t('Shop workspace','दुकान कार्यक्षेत्र')}</small><strong>{shop.name}</strong></div>{status==='ACTIVE'&&<OpenToggle open={shop.isOpen} hi={lang==='hi'}/>}</div></div><div className="shell workspace"><WorkNav hi={lang==='hi'}/><main className="work stack">
 {status==='PENDING'&&<p className="notice"><strong>{t('Waiting for approval','अनुमोदन की प्रतीक्षा')}</strong> · {t('You can edit settings and preview your poster while your shop is reviewed.','समीक्षा के दौरान सेटिंग बदलें और पोस्टर देखें।')}</p>}
 {config.maintenance&&<p className="notice">{t('Maintenance is on. Customer uploads are paused.','रखरखाव जारी है। ग्राहक अपलोड रुके हैं।')}</p>}
 {shop.validUntil&&shop.validUntil.getTime()-now.getTime()<7*86400000&&<p className="notice">{t('Shop access expires','दुकान की पहुँच समाप्त होगी')} {shop.validUntil.toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}.</p>}
 {news.map(item=><p className="notice" key={item.id}>{item.message}</p>)}
 {children}
 </main></div></>
}
