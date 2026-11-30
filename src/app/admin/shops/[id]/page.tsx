import {adminText} from '@/i18n/admin'
import {locale} from '@/i18n/config'
import Link from 'next/link'
import {notFound} from 'next/navigation'
import {headers} from 'next/headers'
import {adminAccess} from '@/server/access'
import {db} from '@/server/db'
import {mailEnabled} from '@/server/account'
import {lookupId} from '@/server/orders'
import {mutateShop} from '@/server/admin'
import {env} from '@/lib/env'
import {dateLabel} from '@/lib/query'
import {label,orderDay} from '@/lib/print'
import {ShopActions} from '@/components/shop-actions'
export default async function ShopDetail({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{view?:string}>}){
 const t=adminText(await locale())
 const [actor,{id},query]=await Promise.all([adminAccess(),params,searchParams])
 if(!lookupId.safeParse(id).success)notFound()
 const view=query.view==='readonly'
 const shop=await db.shop.findUnique({where:{id},include:{owner:{select:{name:true,email:true,phone:true}},notes:{orderBy:{createdAt:'desc'},take:20}}})
 if(!shop)notFound()
 if(view){const request=await headers();await mutateShop({id:actor.id,ip:env().TRUST_PROXY?request.get('x-forwarded-for')?.split(',').at(-1)?.trim()||'unknown':'loopback'},id,{action:'view'})}
 const [orders,usage,history]=await Promise.all([
  db.order.findMany({where:{shopId:id},orderBy:{createdAt:'desc'},take:12,select:{code:true,id:true,createdAt:true,_count:{select:{files:true}}}}),
  db.order.aggregate({where:{shopId:id},_count:true}),
  db.auditLog.findMany({where:{entity:'shop',entityId:id},orderBy:{createdAt:'desc'},take:25}),
 ])
 return <>{view&&<p className="notice"><strong>{t("Read-only shop view.")}</strong> {t("Your access to this view is recorded.")}</p>}<div className="row spread wrap"><div className="section-heading"><span className={'pill '+shop.status.toLowerCase()}>{t(label(shop.status))}</span><h1>{shop.name}</h1><p>/{shop.slug} · {shop.owner.name} · {shop.owner.email}</p></div><Link className="button soft" href={view?'/admin/shops/'+id:'?view=readonly'} prefetch={false}>{view?t("Return to shop controls"):t("View as shopkeeper")}</Link></div>
 <div className="card stack"><h2>{t("Shop profile")}</h2><p>{shop.address||t("Address not set.")} {shop.phone||''}</p>{shop.greeting&&<p>{shop.greeting}</p>}{shop.statusReason&&<p>{shop.statusReason}</p>}<p>{usage._count} uploads</p></div>
 {!view&&<ShopActions id={id} slug={shop.slug} date={shop.validUntil?orderDay(shop.validUntil):''} deleted={Boolean(shop.deletedAt)} status={shop.status} mail={mailEnabled()}/>}
 <div className="card stack"><h2>Recent uploads</h2><div className="table-wrap"><table><thead><tr><th>Code</th><th>Files</th><th>Created</th></tr></thead><tbody>{orders.map(order=><tr key={order.id}><td>{order.code}</td><td>{order._count.files}</td><td>{dateLabel(order.createdAt)}</td></tr>)}</tbody></table></div></div>
 {!view&&<div className="two admin-split"><section className="card stack"><h2>{t("Internal notes")}</h2>{shop.notes.length?shop.notes.map(note=><div key={note.id} className="notice"><p>{note.text}</p><small>{dateLabel(note.createdAt)}</small></div>):<p>{t("No internal notes.")}</p>}</section><section className="card stack"><h2>{t("Shop activity")}</h2>{history.length?history.map(item=><div key={item.id} className="row spread"><span>{label(item.action)}</span><small>{dateLabel(item.createdAt)}</small></div>):<p>{t("No recorded administrator actions.")}</p>}</section></div>}</>
}
