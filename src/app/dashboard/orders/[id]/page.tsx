import {notFound} from 'next/navigation'
import {ownedOrder,lookupId} from '@/server/orders'
import {Problem} from '@/server/http'
import {locale} from '@/i18n/config'
import {OrderDetail} from '@/components/order-detail'
export default async function Page({params}:{params:Promise<{id:string}>}){
 const {id}=await params
 if(!lookupId.safeParse(id).success)notFound()
 await ownedOrder(id).catch(error=>{if(error instanceof Problem)notFound();throw error})
 return <OrderDetail id={id} hi={await locale()==='hi'}/>
}
