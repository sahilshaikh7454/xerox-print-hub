import type {Prisma,OrderStatus} from '@prisma/client'
import {db} from './db'
import {dateStart,dateEnd,filters,pageSize} from '@/lib/query'
import {statuses} from '@/lib/schemas'
import {shopAccess,adminAccess} from './access'
import type {z} from 'zod'
type Filter=z.infer<typeof filters>
export function orderFilter(query:Filter,shopId?:string):Prisma.OrderWhereInput{
 const {q,status,from,to,payment}=query
 return {shopId,status:statuses.includes(status as OrderStatus)?status as OrderStatus:undefined,
  paidAt:payment==='paid'?{not:null}:payment==='unpaid'?null:undefined,
  createdAt:{gte:from?dateStart(from):undefined,lt:to?dateEnd(to):undefined},
  ...(q?{OR:[{code:{contains:q,mode:'insensitive'}},...(shopId?[{customerName:{contains:q,mode:'insensitive' as const}},{customerPhone:{contains:q}}]:[{shop:{name:{contains:q,mode:'insensitive' as const}}}])]}:{}),
 }
}
const select={id:true,code:true,status:true,customerName:true,totalPages:true,amount:true,paidAt:true,paymentMethod:true,createdAt:true,shop:{select:{name:true,id:true}}} as const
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
 const body=new ReadableStream<Uint8Array>({
  async start(controller){
   const enc=new TextEncoder()
   controller.enqueue(enc.encode('Order,Customer,Status,Printed sides,Amount (INR),Payment,Created (UTC)\r\n'))
   try{
    let cursor:string|undefined
    const rows=()=>db.order.findMany({where,select,orderBy:[{createdAt:'desc'},{id:'desc'}],take:300,skip:cursor?1:0,cursor:cursor?{id:cursor}:undefined})
    for(let index=0;index<100;index++){
     const batch=await rows()
     if(!batch.length)break
     controller.enqueue(enc.encode(batch.map(row=>[row.code,row.customerName,row.status,String(row.totalPages),(row.amount/100).toFixed(2),row.paymentMethod??'Unpaid',row.createdAt.toISOString()].map(csvCell).join(',')).join('\r\n')+'\r\n'))
     cursor=batch.at(-1)?.id
    }
    controller.close()
   }catch(error){controller.error(error)}
  },
 })
 return body
}
