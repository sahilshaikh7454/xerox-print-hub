import type {Prisma} from '@prisma/client'
import {db} from './db'
import {dateStart,dateEnd,filters,pageSize} from '@/lib/query'
import {shopAccess,adminAccess} from './access'
import type {z} from 'zod'
type Filter=z.infer<typeof filters>
export function orderFilter(query:Filter,shopId?:string):Prisma.OrderWhereInput{
 const {q,from,to}=query
 return {shopId,createdAt:{gte:from?dateStart(from):undefined,lt:to?dateEnd(to):undefined},
 ...(q?{OR:[{code:{contains:q,mode:'insensitive'}},...(shopId?[{customerName:{contains:q,mode:'insensitive' as const}},{customerPhone:{contains:q}}]:[{shop:{name:{contains:q,mode:'insensitive' as const}}}])]}:{})}
}
const select={id:true,code:true,customerName:true,createdAt:true,filesPurgedAt:true,_count:{select:{files:true}},shop:{select:{name:true,id:true}}} as const
export async function history(query:Filter,admin=false){
 let shopId:string|undefined
 if(admin)await adminAccess()
 else shopId=(await shopAccess()).shop.id
 const where=orderFilter(query,shopId)
 const [rows,total]=await Promise.all([db.order.findMany({where,select,orderBy:{createdAt:'desc'},skip:(query.page-1)*pageSize,take:pageSize}),db.order.count({where})])
 return {rows,total}
}
export function csvCell(value:string){
 const cleaned=/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value)?"'"+value:value
 return '"'+cleaned.replaceAll('"','""')+'"'
}
export async function exportHistory(query:Filter){
 const {shop}=await shopAccess()
 const where=orderFilter(query,shop.id)
 // Pull one bounded page at a time; stop work when the download is cancelled.
 let cursor:string|undefined,header=true,pages=0
 const enc=new TextEncoder()
 return new ReadableStream<Uint8Array>({
  async pull(controller){
   try{
    if(header){header=false;controller.enqueue(enc.encode('Code,Customer,Files,Created (UTC)\r\n'));return}
    if(++pages>100){controller.close();return}
    const batch=await db.order.findMany({where,select,orderBy:[{createdAt:'desc'},{id:'desc'}],take:300,skip:cursor?1:0,cursor:cursor?{id:cursor}:undefined})
    if(!batch.length){controller.close();return}
    controller.enqueue(enc.encode(batch.map(row=>[row.code,row.customerName,String(row._count.files),row.createdAt.toISOString()].map(csvCell).join(',')).join('\r\n')+'\r\n'))
    cursor=batch.at(-1)?.id
   }catch(error){controller.error(error)}
  }
 })
}
