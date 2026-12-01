import Link from 'next/link'
import {adminAccess} from '@/server/access'
import {db} from '@/server/db'
import {Metric} from '@/components/metric'
import {orderDay} from '@/lib/print'
import {dateStart} from '@/lib/query'
export default async function Admin(){
 await adminAccess()
 const now=new Date()
 const [groups,uploads,expiring,recent]=await Promise.all([
  db.shop.groupBy({by:['status'],where:{deletedAt:null},_count:true}),
  db.order.count({where:{createdAt:{gte:dateStart(orderDay())}}}),
  db.shop.findMany({where:{status:'ACTIVE',deletedAt:null,validUntil:{gte:now,lte:new Date(now.getTime()+7*86400000)}},orderBy:{validUntil:'asc'},take:10,select:{id:true,name:true,validUntil:true}}),
  db.shop.findMany({where:{deletedAt:null},orderBy:{createdAt:'desc'},take:8,select:{id:true,name:true,slug:true,status:true}}),
 ])
 return <><div className="overview-heading"><div><span className="eyebrow">Platform administration</span><h1>Platform overview</h1><p>Your shops, access and uploads in one place.</p></div><Link className="button primary" href="/admin/shops">Manage shops</Link></div><section className="metric-grid"><Metric label="Total shops" value={groups.reduce((n,row)=>n+row._count,0)}/><Metric label="Active shops" value={groups.find(row=>row.status==='ACTIVE')?._count??0}/><Metric label="Pending approval" value={groups.find(row=>row.status==='PENDING')?._count??0}/><Metric label="Uploads today" value={uploads}/></section>
 <div className="row wrap"><Link className="button soft" href="/admin/orders">View upload history</Link></div>
 <div className="admin-overview-grid"><section className="card stack"><div className="row spread"><h2>Recent shops</h2><Link className="link" href="/admin/shops">View all</Link></div>{recent.map(shop=><Link className="shop-summary row spread" href={'/admin/shops/'+shop.id} key={shop.id}><div><strong>{shop.name}</strong><small>/{shop.slug}</small></div><span className={'pill '+shop.status.toLowerCase()}>{shop.status.toLowerCase()}</span></Link>)}{!recent.length&&<p>Registered shops will appear here for approval.</p>}</section><section className="card stack"><h2>Access expiring this week</h2>{expiring.map(shop=><div className="row spread" key={shop.id}><Link className="link" href={'/admin/shops/'+shop.id}>{shop.name}</Link><small>{shop.validUntil?.toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}</small></div>)}{!expiring.length&&<p>No upcoming expiries.</p>}</section></div></>
}
