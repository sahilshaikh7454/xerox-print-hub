import {createHmac,randomBytes} from 'node:crypto'
import {z} from 'zod'
import {Prisma,type OrderStatus,type Shop} from '@prisma/client'
import {env} from '@/lib/env'
import {orderAction,orderInput,rules} from '@/lib/schemas'
import {orderDay,quote} from '@/lib/print'
import {db} from './db'
import {shopAccess} from './access'
import {orderEvent} from './events'
import {clientIp,hash,match,Problem} from './http'
import {platform,takingOrders} from './platform'
import {purgeOrder} from './maintenance'
const hours=3600000
export const lookupId=z.string().min(16).max(40).regex(/^[a-z0-9]+$/)
const tokenSchema=z.string().regex(/^[\w-]{43}$/)
const detailInclude={files:{orderBy:{createdAt:'asc'},select:{id:true,originalName:true,mime:true,size:true,pages:true,status:true,error:true,options:true}},events:{orderBy:{id:'asc'},select:{label:true,createdAt:true},take:100}} satisfies Prisma.OrderInclude
export async function ownedOrder(id:string){
 const {shop}=await shopAccess()
 const order=await db.order.findFirst({where:{id:lookupId.parse(id),shopId:shop.id},include:detailInclude})
 if(!order)throw new Problem(404,'Order not found.')
 const {trackingToken:token,...visible}=order
 return {...visible,trackingPath:'/'+shop.slug+'/track/'+token}
}
export async function createOrder(raw:unknown,request:Request){
 const input=orderInput.extend({captcha:z.string().max(2048).optional()}).parse(raw)
 const conf=env()
 if(new Set(input.files.map(f=>f.id)).size!==input.files.length||new Set(input.addons).size!==input.addons.length||input.files.length>conf.MAX_FILES_PER_ORDER)throw new Problem(400,'Check the files and add-ons in this order.')
 if(conf.TURNSTILE_SITE_KEY&&conf.TURNSTILE_SECRET){
  const answer=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:conf.TURNSTILE_SECRET,response:input.captcha??'',remoteip:clientIp(request)}),signal:AbortSignal.timeout(5000)}).catch(()=>null)
  if(!answer?.ok||!(await answer.json()).success)throw new Problem(400,'Complete the verification and try again.')
 }
 const setting=await platform()
 if(setting.maintenance)throw new Problem(503,'Customer uploads are paused for maintenance.')
 return db.$transaction(async tx=>{
  const [shop]=await tx.$queryRaw<Shop[]>`SELECT * FROM "Shop" WHERE "slug"=${input.slug} FOR UPDATE`
  if(!shop||!takingOrders(shop))throw new Problem(403,'This shop is closed for orders.')
  const prefs=rules.parse(shop.settings)
  if(prefs.phoneRequired&&!input.customerPhone)throw new Problem(400,'Enter a phone number for this order.')
  const batchHash=hash(input.batch)
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${shop.id+batchHash},0))`
  const ids=input.files.map(file=>file.id)
  const [uploads,prices,addons]=await Promise.all([
   tx.upload.findMany({where:{id:{in:ids},shopId:shop.id,batchHash}}),
   tx.priceRule.findMany({where:{shopId:shop.id}}),
   tx.shopAddon.findMany({where:{id:{in:input.addons},shopId:shop.id},select:{id:true,name:true,paise:true}}),
  ])
  if(uploads.length!==ids.length)throw new Problem(400,'One or more files are missing or expired. Upload them again.')
  const prior=uploads[0].orderId
  if(prior&&uploads.every(file=>file.orderId===prior)){
   const existing=await tx.order.findFirst({where:{id:prior,shopId:shop.id},select:{code:true,trackingToken:true,amount:true,totalPages:true}})
   if(existing)return existing
  }
  if(uploads.some(file=>file.status!=='READY'||file.orderId||!file.pages||!file.convertedKey)||addons.length!==input.addons.length)throw new Problem(409,'Check that every file is ready and each add-on is available.')
  let totalPages=0,amount=0,colorPages=0
  for(const file of input.files){
   const upload=uploads.find(f=>f.id===file.id)!
   try{
    const cost=quote(upload.pages!,file.options,prices)
    totalPages+=cost.pages;amount+=cost.amount;colorPages+=cost.colorPages
   }catch(error){throw new Problem(400,(error as Error).message)}
  }
  amount=Math.max(prefs.minimum,amount)+addons.reduce((sum,addon)=>sum+addon.paise,0)
  if(amount>2_000_000_000||totalPages>500000)throw new Problem(400,'Split this order into smaller orders.')
  const day=orderDay()
  const [counter]=await tx.$queryRaw<{seq:number}[]>`INSERT INTO "ShopCounter" ("shopId","day","seq") VALUES (${shop.id},${day},1) ON CONFLICT ("shopId","day") DO UPDATE SET "seq"="ShopCounter"."seq"+1 RETURNING "seq"`
  const order=await tx.order.create({data:{shopId:shop.id,code:'A-'+(1000+counter.seq),day,dailySeq:counter.seq,trackingToken:randomBytes(32).toString('base64url'),
   customerName:input.customerName,customerPhone:input.customerPhone,totalPages,colorPages,amount,addons,purgeAfter:new Date(Date.now()+72*hours)},
   select:{id:true,code:true,trackingToken:true,amount:true,totalPages:true}})
  for(const file of input.files) {
   if(!(await tx.upload.updateMany({where:{id:file.id,shopId:shop.id,batchHash,orderId:null},data:{orderId:order.id,options:file.options}})).count)throw new Problem(409,'A file was removed. Review the order and try again.')
  }
  await orderEvent(tx,shop.id,order.id,'RECEIVED')
  return {code:order.code,trackingToken:order.trackingToken,amount:order.amount,totalPages:order.totalPages}
 })
}
export async function track(link:string,raw:string){
 const token=tokenSchema.safeParse(raw)
 if(!token.success)return null
 const order=await db.order.findFirst({where:{trackingToken:token.data,shop:{slug:link,deletedAt:null}},select:{
   id:true,shopId:true,code:true,status:true,amount:true,paidAt:true,cancelReason:true,totalPages:true,readyAt:true,createdAt:true,
   shop:{select:{name:true,phone:true,upiId:true}},events:{orderBy:{id:'asc'},select:{label:true,createdAt:true},take:40},
 }})
 return order
}
const steps:Record<OrderStatus,OrderStatus[]>={RECEIVED:['PRINTING','READY','CANCELLED'],PRINTING:['READY','CANCELLED'],READY:['COLLECTED','PRINTING','CANCELLED'],COLLECTED:[],CANCELLED:[]}
export async function changeOrder(id:string,raw:unknown){
 const {shop}=await shopAccess(), action=orderAction.parse(raw)
 if(action.action==='purge'){
  if(!await purgeOrder(lookupId.parse(id),shop.id))throw new Problem(404,'Order not found.')
  return {ok:true}
 }
 return db.$transaction(async tx=>{
  const [order]=await tx.$queryRaw<{id:string;status:OrderStatus;paidAt:Date|null}[]>`SELECT "id","status","paidAt" FROM "Order" WHERE "id"=${lookupId.parse(id)} AND "shopId"=${shop.id} FOR UPDATE`
  if(!order)throw new Problem(404,'Order not found.')
  if(action.action==='pay'){
   if(order.status==='CANCELLED')throw new Problem(409,'A cancelled order cannot be paid.')
   if(!order.paidAt){
    await tx.order.update({where:{id},data:{paymentMethod:action.method,paidAt:new Date()}})
    await orderEvent(tx,shop.id,id,'PAID_'+action.method)
   }
  }else if(order.status!==action.status){
   if(!steps[order.status].includes(action.status))throw new Problem(409,'That status transition is not available.')
   if(action.status==='CANCELLED'&&!action.reason)throw new Problem(400,'Enter a cancellation reason.')
   const now=new Date(),finished=['CANCELLED','COLLECTED'].includes(action.status)
   await tx.order.update({where:{id},data:{status:action.status,readyAt:action.status==='READY'?now:undefined,completedAt:finished?now:undefined,
    purgeAfter:finished?new Date(now.getTime()+rules.parse(shop.settings).retention*hours):undefined,cancelReason:action.reason}})
   await orderEvent(tx,shop.id,id,action.status)
  }
  return {ok:true}
 })
}
export function signFile(id:string,shopId:string,version:number,expires:number,mode:string){
 return createHmac('sha256',env().SIGNING_SECRET).update([id,shopId,version,expires,mode].join(':')).digest('base64url')
}
export async function fileLink(id:string,mode:'preview'|'download'){
 const {shop,user}=await shopAccess()
 const file=await db.upload.findFirst({where:{id:z.uuid().parse(id),shopId:shop.id,order:{filesPurgedAt:null}},select:{storageKey:true,convertedKey:true}})
 if(!file||(mode==='preview'?!file.convertedKey:!file.storageKey))throw new Problem(404,'File is unavailable.')
 const expires=Date.now()+90000
 return '/api/file/'+id+'?'+new URLSearchParams({mode,expires:String(expires),signature:signFile(id,shop.id,user.sessionVersion,expires,mode)})
}
export async function authorizeFile(id:string,request:Request){
 const {shop,user}=await shopAccess()
 const query=z.object({mode:z.enum(['preview','download']),expires:z.coerce.number().int(),signature:tokenSchema}).parse(Object.fromEntries(new URL(request.url).searchParams))
 if(query.expires<Date.now()||query.expires>Date.now()+90000||!match(query.signature,signFile(id,shop.id,user.sessionVersion,query.expires,query.mode)))throw new Problem(403,'This file link expired or is invalid.')
 const file=await db.upload.findFirst({where:{id:z.uuid().parse(id),shopId:shop.id,order:{filesPurgedAt:null}}})
 const key=query.mode==='preview'?file?.convertedKey:file?.storageKey
 if(!file||!key)throw new Problem(404,'File is unavailable.')
 return {file,key,mode:query.mode}
}
