import {ownShopPage} from '@/server/page-access'
import {db} from '@/server/db'
import {Metric} from '@/components/metric'
import {Trend} from '@/components/trend'
import {orderDay} from '@/lib/print'
import {dateStart} from '@/lib/query'
import {locale,copy} from '@/i18n/config'
export default async function Earnings(){
 const [{shop},lang]=await Promise.all([ownShopPage(),locale()])
 const t=(en:string,hi:string)=>copy(lang,en,hi)
 if(shop.status!=='ACTIVE')return <section className="card stack"><h1>{t('Earnings','कमाई')}</h1><p>{t('Earnings become available after shop approval.','दुकान स्वीकृत होने के बाद कमाई देख सकते हैं।')}</p></section>
 const now=new Date(),start=dateStart(orderDay(new Date(now.getTime()-29*86400000)))
 const [paid,printed]=await Promise.all([
  db.$queryRaw<{day:string;value:number}[]>`SELECT to_char(("paidAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS day, sum(amount)::float AS value FROM "Order" WHERE "shopId"=${shop.id} AND "paidAt">=${start} AND status!='CANCELLED' GROUP BY 1`,
  db.order.aggregate({where:{shopId:shop.id,status:'COLLECTED',completedAt:{gte:start}},_count:true,_sum:{totalPages:true,colorPages:true}}),
 ])
 const rows=Array.from({length:30},(_,i)=>{const day=orderDay(new Date(start.getTime()+i*86400000));return {day:day.slice(5),value:paid.find(row=>row.day===day)?.value??0}})
 const sum=(days:number)=>rows.slice(-days).reduce((total,day)=>total+day.value,0)
 return <><div className="section-heading"><h1>{t('Earnings','कमाई')}</h1><p>{t('Payments recorded at your counter and collected print volumes.','काउंटर पर दर्ज भुगतान और लिए गए प्रिंट की संख्या।')}</p></div>
 <div className="metric-grid"><Metric label={t('Paid today','आज का भुगतान')} value={sum(1)} currency accent="metric-cyan"/><Metric label={t('Paid in 7 days','7 दिनों का भुगतान')} value={sum(7)} currency/><Metric label={t('Paid in 30 days','30 दिनों का भुगतान')} value={sum(30)} currency/><Metric label={t('Orders collected (30 days)','लिए गए ऑर्डर (30 दिन)')} value={printed._count}/></div>
 <section className="card stack"><h2>{t('Payments in the past 7 days','पिछले 7 दिनों के भुगतान')}</h2><Trend name={t('Paid','भुगतान')} currency data={rows.slice(-7)}/></section>
 <div className="metric-grid"><Metric label={t('Printed sides (30 days)','मुद्रित साइड (30 दिन)')} value={printed._sum.totalPages??0}/><Metric label={t('Colour','रंगीन')} value={printed._sum.colorPages??0}/><Metric label={t('Black and white','श्याम-श्वेत')} value={(printed._sum.totalPages??0)-(printed._sum.colorPages??0)}/></div></>
}
