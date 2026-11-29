import {Client} from 'pg'
import {Prisma} from '@prisma/client'
import {env} from '@/lib/env'
import {db,log} from './db'
import {Problem,privateHeaders} from './http'
import {shopStatus} from './platform'
type Wakeup=()=>void
const subscribers=new Map<string,Set<Wakeup>>()
let listener:Client|undefined
let connecting=false
function listen(){
 if(listener||connecting||!subscribers.size)return
 connecting=true
 const client=new Client({connectionString:env().DATABASE_URL,connectionTimeoutMillis:4000})
 const disconnected=()=>{
  if(listener===client)listener=undefined
  void client.end().catch(()=>{})
 }
 client.on('error',disconnected)
 client.on('end',()=>{if(listener===client)listener=undefined})
 client.on('notification',message=>{
  if(message.channel==='print_changes'&&message.payload)for(const wakeup of subscribers.get(message.payload)??[])wakeup()
 })
 void client.connect().then(()=>client.query('LISTEN print_changes')).then(()=>{listener=client}).catch(disconnected).finally(()=>{connecting=false})
}
export async function orderEvent(tx:Prisma.TransactionClient,shopId:string,orderId:string,label:string){
 const event=await tx.orderEvent.create({data:{shopId,orderId,label}})
 await tx.$executeRaw`SELECT pg_notify('print_changes',${shopId})`
 return event
}
export async function shopWakeup(tx:Prisma.TransactionClient,shopId:string){await tx.$executeRaw`SELECT pg_notify('print_changes',${shopId})`}

export function stream(request:Request,{shopId,orderId,viewer}:{shopId:string;orderId?:string;viewer?:{id:string;sessionVersion:number}}){
 const key=shopId
 let set=subscribers.get(key)
 if(!set){set=new Set();subscribers.set(key,set)}
 if(set.size>=100)throw new Problem(429,'Live connection limit reached. Refresh to retry.')
 const encoded=new TextEncoder()
 let stop:()=>void=()=>{}
 const body=new ReadableStream<Uint8Array>({
  start(controller){
   let closed=false,checking=false,again=false
   const raw=request.headers.get('last-event-id')??new URL(request.url).searchParams.get('event')
   let last=raw&&/^\d{1,18}$/.test(raw)?BigInt(raw):null
   const scope={shopId,...(orderId?{orderId}:{})}
   const send=(message:string)=>{if(!closed)controller.enqueue(encoded.encode(message))}
   stop=()=>{
    if(closed)return
    closed=true
    if(timer)clearInterval(timer)
    request.signal.removeEventListener('abort',stop)
    set.delete(check);if(!set.size)subscribers.delete(key)
    try{controller.close()}catch{}
   }
   const check=async()=>{
    if(closed)return
    if(checking){again=true;return}
    checking=true
    try{
     if(viewer){
      const user=await db.user.findUnique({where:{id:viewer.id},include:{shop:true}})
      if(!user||user.disabled||user.sessionVersion!==viewer.sessionVersion||user.shop?.id!==shopId||shopStatus(user.shop)!=='ACTIVE'){
       send('event: revoked\ndata: {}\n\n');stop();return
      }
     }
     if(last===null){last=(await db.orderEvent.findFirst({where:scope,orderBy:{id:'desc'},select:{id:true}}))?.id??0n;send('id: '+last+'\nevent: sync\ndata: {}\n\n');return}
     const events=await db.orderEvent.findMany({where:{...scope,id:{gt:last}},orderBy:{id:'asc'},take:100,select:{id:true,label:true}})
     for(const item of events){last=item.id;send('id: '+last+'\nevent: change\ndata: '+JSON.stringify({label:item.label})+'\n\n')}
    }catch(error){log.warn({errorType:(error as Error).name},'Live stream interrupted');stop()}finally{checking=false;if(again){again=false;void check()}}
   }
   send('retry: 2500\n: connected\n\n')
   set.add(check);listen();void check()
   let ticks=0
   const timer=setInterval(()=>{listen();void check();if(++ticks%5===0)send(': heartbeat\n\n');if(ticks>360)stop()},5000)
   if(request.signal.aborted)stop()
   else request.signal.addEventListener('abort',stop,{once:true})
  },
  cancel(){stop()},
 })
 return new Response(body,{headers:{...privateHeaders,'Content-Type':'text/event-stream','X-Accel-Buffering':'no','Cache-Control':'no-store, no-transform'}})
}
