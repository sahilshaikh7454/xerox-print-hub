import {Client} from 'pg'
import {Prisma} from '@prisma/client'
import {env} from '@/lib/env'
import {db,log} from './db'
import {Problem,privateHeaders} from './http'
import {shopStatus} from './platform'
type Wakeup=()=>void
const subscribers=new Map<string,Set<Wakeup>>()
let listener:Client|undefined,connecting=false
function listen(){
 if(listener||connecting||!subscribers.size)return
 connecting=true
 const client=new Client({connectionString:env().DATABASE_URL,connectionTimeoutMillis:4000})
 const disconnected=()=>{if(listener===client)listener=undefined;void client.end().catch(()=>{})}
 client.on('error',disconnected)
 client.on('end',()=>{if(listener===client)listener=undefined})
 client.on('notification',message=>{if(message.channel==='print_changes'&&message.payload)for(const wakeup of subscribers.get(message.payload)??[])wakeup()})
 void client.connect().then(()=>client.query('LISTEN print_changes')).then(()=>{
  listener=client
  // Reconcile notifications missed while the shared connection was down.
  for(const set of subscribers.values())for(const wakeup of set)wakeup()
 }).catch(disconnected).finally(()=>{connecting=false})
}
export async function orderEvent(tx:Prisma.TransactionClient,shopId:string,orderId:string,label:string){
 const event=await tx.orderEvent.create({data:{shopId,orderId,label}})
 await shopWakeup(tx,shopId)
 return event
}
export async function shopWakeup(tx:Prisma.TransactionClient,shopId:string){await tx.$executeRaw`SELECT pg_notify('print_changes',${shopId})`}
export function stream(request:Request,{shopId,viewer}:{shopId:string;viewer:{id:string;sessionVersion:number}}){
 let set=subscribers.get(shopId)
 if(!set){set=new Set();subscribers.set(shopId,set)}
 if(set.size>=8)throw new Problem(429,'Close another shop tab and retry.')
 const encoded=new TextEncoder()
 let stop:()=>void=()=>{}
 const body=new ReadableStream<Uint8Array>({
  start(controller){
   let closed=false,checking=false,again=false,first=true
   const send=(message:string)=>{if(!closed)controller.enqueue(encoded.encode(message))}
   const check=async()=>{
    if(closed)return
    if(checking){again=true;return}
    checking=true
    try{
     const user=await db.user.findUnique({where:{id:viewer.id},select:{disabled:true,sessionVersion:true,shop:{select:{id:true,status:true,validUntil:true,deletedAt:true}}}})
     if(!user||user.disabled||user.sessionVersion!==viewer.sessionVersion||user.shop?.id!==shopId||shopStatus(user.shop)!=='ACTIVE'){
      send('event: revoked\ndata: {}\n\n');stop();return
     }
     send('event: '+(first?'sync':'change')+'\ndata: {}\n\n');first=false
    }catch(error){log.warn({errorType:(error as Error).name},'Live stream interrupted');stop()}
    finally{checking=false;if(again){again=false;void check()}}
   }
   const wakeup=()=>void check()
   stop=()=>{
    if(closed)return
    closed=true;clearInterval(timer);request.signal.removeEventListener('abort',stop)
    set.delete(wakeup);if(!set.size)subscribers.delete(shopId)
    try{controller.close()}catch{}
   }
   send('retry: 5000\n: connected\n\n')
   let ticks=0
   // Heartbeats do not query the database. NOTIFY wakes only the affected shop.
   // A three-minute reconciliation covers missed events and account changes.
   const timer=setInterval(()=>{listen();send(': heartbeat\n\n');if(++ticks%9===0)void check();if(ticks>=90)stop()},20000)
   set.add(wakeup);listen();void check()
   if(request.signal.aborted)stop()
   else request.signal.addEventListener('abort',stop,{once:true})
  },
  cancel(){stop()},
 })
 return new Response(body,{headers:{...privateHeaders,'Content-Type':'text/event-stream','X-Accel-Buffering':'no','Cache-Control':'no-store, no-transform'}})
}
