import Link from 'next/link'
import {redirect} from 'next/navigation'
import {QrCode,Settings} from 'lucide-react'
import {principal} from '@/server/access'
import {db} from '@/server/db'
import {queueSelect} from '@/server/api-documents'
import {purgeExpiredShopOrders} from '@/server/maintenance'
import {shopStatus} from '@/server/platform'
import {rules} from '@/lib/schemas'
import {locale,copy} from '@/i18n/config'
import {Queue} from '@/components/queue'
export default async function DashboardHome(){
 const [user,lang]=await Promise.all([principal(),locale()])
 if(!user||user.role!=='SHOPKEEPER')redirect('/login')
 if(!user.shop)redirect('/onboarding')
 const shop=user.shop,status=shopStatus(shop)
 const t=(en:string,hi:string)=>copy(lang,en,hi)
 if(status!=='ACTIVE')return status==='PENDING'?<><h1>{t('Print queue','प्रिंट कतार')}</h1><section className="card stack"><h2>{t('Prepare for your first order','पहले ऑर्डर की तैयारी करें')}</h2><p>{t('Check your shop details and QR poster while your shop is reviewed.','समीक्षा के दौरान दुकान की जानकारी और QR पोस्टर देखें।')}</p><div className="row wrap"><Link href="/dashboard/poster" className="button primary"><QrCode size={17}/>{t('QR poster','QR पोस्टर')}</Link><Link href="/dashboard/settings" className="button soft"><Settings size={17}/>{t('Shop settings','दुकान सेटिंग्स')}</Link></div></section></>:null
 await purgeExpiredShopOrders(shop.id)
 const prefs=rules.parse(shop.settings)
 const rows=await db.order.findMany({where:{shopId:shop.id,filesPurgedAt:null},orderBy:{createdAt:'desc'},take:150,select:queueSelect})
 const orders=rows.map(row=>({...row,createdAt:row.createdAt.toISOString(),purgeAfter:row.purgeAfter.toISOString()}))
 return <Queue initial={orders} hi={lang==='hi'} slug={shop.slug} name={shop.name} initialAutoDelete={prefs.autoDeleteMinutes} retentionHours={prefs.retention}/>
}
