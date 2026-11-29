import {adminText} from '@/i18n/admin'
import {locale} from '@/i18n/config'
import Link from 'next/link'
import {adminAccess} from '@/server/access'
import {db} from '@/server/db'
import {Metric} from '@/components/metric'
import {Trend} from '@/components/trend'
import {orderDay} from '@/lib/print'
import {dateStart} from '@/lib/query'
export default async function Admin(){
 const t=adminText(await locale())
 await adminAccess()
 const now=new Date(),today=dateStart(orderDay(now)),start=dateStart(orderDay(new Date(now.getTime()-6*86400000)))
 const [groups,orders,storage,signups,top,expiring]=await Promise.all([
  db.shop.groupBy({by:['status'],where:{deletedAt:null},_count:true}),
  db.order.aggregate({where:{createdAt:{gte:today}},_count:true,_sum:{totalPages:true}}),
  db.upload.aggregate({where:{storageKey:{not:null}},_sum:{size:true}}),
  db.$queryRaw<{day:string;value:number}[]>`SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS day, count(*)::int AS value FROM "Shop" WHERE "createdAt">=${start} AND "deletedAt" IS NULL GROUP BY 1`,
  db.order.groupBy({by:['shopId'],where:{createdAt:{gte:start}},_count:{id:true},orderBy:{_count:{id:'desc'}},take:5}),
  db.shop.findMany({where:{status:'ACTIVE',deletedAt:null,validUntil:{gte:now,lte:new Date(now.getTime()+7*86400000)}},orderBy:{validUntil:'asc'},take:8,select:{id:true,name:true,validUntil:true}}),
 ])
 const shops=await db.shop.findMany({where:{id:{in:top.map(row=>row.shopId)}},select:{id:true,name:true}})
 const counts=new Map(groups.map(group=>[group.status,group._count]))
 const trend=Array.from({length:7},(_,i)=>{const day=orderDay(new Date(start.getTime()+i*86400000));return {day:day.slice(5),value:signups.find(row=>row.day===day)?.value??0}})
 return <><div className="section-heading"><h1>{t("Platform overview")}</h1><p>{t("Shop access, order volume and storage across Xerox Print Hub.")}</p></div>
 <section className="metric-grid">{[
  [t("Total shops"),groups.reduce((sum,row)=>sum+row._count,0)],[t("Active shops"),counts.get('ACTIVE')??0],[t("Pending approval"),counts.get('PENDING')??0],[t("Inactive"),counts.get('INACTIVE')??0],
  [t("Suspended"),counts.get('SUSPENDED')??0],[t("Orders today"),orders._count],[t("Print sides today"),orders._sum.totalPages??0],[t("Original uploads (MB)"),Math.ceil((storage._sum.size??0)/1048576)],
 ].map(([label,value],i)=><Metric key={label} label={String(label)} value={Number(value)} accent={i===1?'metric-cyan':i===2?'metric-yellow':''}/>)}</section>
 <section className="card stack"><h2>{t("Shop signups")}</h2><Trend data={trend} name="Shop signups"/></section>
 <div className="two admin-split"><section className="card stack"><h2>{t("Top shops this week")}</h2>{top.length?top.map(item=><div className="row spread" key={item.shopId}><Link className="link" href={'/admin/shops/'+item.shopId}>{shops.find(shop=>shop.id===item.shopId)?.name||t("Shop")}</Link><strong>{item._count.id}</strong></div>):<p>{t("No orders this week.")}</p>}</section>
 <section className="card stack"><h2>{t("Upcoming expiry")}</h2>{expiring.length?expiring.map(shop=><div className="row spread" key={shop.id}><Link className="link" href={'/admin/shops/'+shop.id}>{shop.name}</Link><small>{shop.validUntil?.toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}</small></div>):<p>{t("No shops expire in the next seven days.")}</p>}</section></div></>
}
