import {notFound} from 'next/navigation'
import {ownedOrder,lookupId} from '@/server/orders'
import {Problem} from '@/server/http'
import {options} from '@/lib/schemas'
import {locale} from '@/i18n/config'
import {PrintPanel} from '@/components/print-panel'
export default async function PrintPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{file?:string}>}){
 const [{id},{file},lang]=await Promise.all([params,searchParams,locale()])
 if(!lookupId.safeParse(id).success)notFound()
 const order=await ownedOrder(id).catch(error=>{if(error instanceof Problem)notFound();throw error})
 const files=order.files.filter(item=>!file||item.id===file)
 if(order.filesPurgedAt||!files.length)notFound()
 return <PrintPanel id={id} code={order.code} status={order.status} hi={lang==='hi'} files={files.map(item=>({id:item.id,name:item.originalName,options:options.parse(item.options)}))}/>
}
