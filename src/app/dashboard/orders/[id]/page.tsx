import {notFound} from 'next/navigation'
import {ownedOrder,lookupId} from '@/server/orders'
import {Problem} from '@/server/http'
import {locale} from '@/i18n/config'
import {OrderDetail} from '@/components/order-detail'
export default async function Page({params}:{params:Promise<{id:string}>}){
 const {id}=await params
 if(!lookupId.safeParse(id).success)notFound()
 const order=await ownedOrder(id).catch(error=>{if(error instanceof Problem)notFound();throw error})
 return <OrderDetail id={id} hi={await locale()==='hi'} initial={{...order,createdAt:order.createdAt.toISOString(),paidAt:order.paidAt?.toISOString()??null,filesPurgedAt:order.filesPurgedAt?.toISOString()??null,events:order.events.map(event=>({...event,createdAt:event.createdAt.toISOString()}))}}/>
}
