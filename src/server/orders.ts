import {createHmac,randomBytes} from 'node:crypto'
import {z} from 'zod'
import {type Shop} from '@prisma/client'
import {env} from '@/lib/env'
import {orderAction,orderInput,rules} from '@/lib/schemas'
import {orderDay,previewable} from '@/lib/print'
export {previewable}
import {db} from './db'
import {shopAccess} from './access'
import {orderEvent} from './events'
import {clientIp,hash,match,Problem} from './http'
import {platform,takingOrders} from './platform'
import {purgeOrder} from './maintenance'

export const lookupId=z.string().min(16).max(40).regex(/^[a-z0-9]+$/)
const tokenSchema=z.string().regex(/^[\w-]{43}$/)
export const fileSelect={id:true,originalName:true,mime:true,size:true} as const
export const queueSelect={id:true,code:true,customerName:true,customerPhone:true,createdAt:true,purgeAfter:true,filesPurgedAt:true,
 files:{where:{storageKey:{not:null}},orderBy:{createdAt:'asc'},select:fileSelect}} as const
export async function ownedOrder(id:string){
 const {shop}=await shopAccess()
 const order=await db.order.findFirst({where:{id:lookupId.parse(id),shopId:shop.id},select:queueSelect})
 if(!order)throw new Problem(404,'Upload not found.')
 return order
}
export async function createOrder(raw:unknown,request:Request){
 const input=orderInput.extend({captcha:z.string().max(2048).optional()}).parse(raw),conf=env()
 if(new Set(input.files.map(f=>f.id)).size!==input.files.length||input.files.length>conf.MAX_FILES_PER_ORDER)throw new Problem(400,'Check the selected files.')
 if(conf.TURNSTILE_SITE_KEY&&conf.TURNSTILE_SECRET){
  const answer=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:conf.TURNSTILE_SECRET,response:input.captcha??'',remoteip:clientIp(request)}),signal:AbortSignal.timeout(5000)}).catch(()=>null)
  if(!answer?.ok||!(await answer.json()).success)throw new Problem(400,'Complete the verification and try again.')
 }
 if((await platform()).maintenance)throw new Problem(503,'Uploads are paused for maintenance.')
 return db.$transaction(async tx=>{
  const [shop]=await tx.$queryRaw<Shop[]>`SELECT * FROM "Shop" WHERE "slug"=${input.slug} FOR SHARE`
  if(!shop||!takingOrders(shop))throw new Problem(403,'This shop is closed for uploads.')
  const batchHash=hash(input.batch),ids=input.files.map(file=>file.id)
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${shop.id+batchHash},0))`
  const uploads=await tx.upload.findMany({where:{id:{in:ids},shopId:shop.id,batchHash},select:{id:true,orderId:true,storageKey:true}})
  if(uploads.length!==ids.length)throw new Problem(400,'A file is missing or expired. Upload it again.')
  const prior=uploads[0].orderId
  if(prior&&uploads.every(file=>file.orderId===prior)){
   const existing=await tx.order.findFirst({where:{id:prior,shopId:shop.id},select:{code:true,trackingToken:true}})
   if(existing)return existing
  }
  if(uploads.some(file=>file.orderId||!file.storageKey))throw new Problem(409,'A file was already sent or removed.')
  const day=orderDay()
  const [counter]=await tx.$queryRaw<{seq:number}[]>`INSERT INTO "ShopCounter" ("shopId","day","seq") VALUES (${shop.id},${day},1) ON CONFLICT ("shopId","day") DO UPDATE SET "seq"="ShopCounter"."seq"+1 RETURNING "seq"`
  // Retain legacy columns for non-destructive upgrades; the file inbox never uses them.
  const prefs=rules.parse(shop.settings)
  const retentionMs=prefs.autoDeleteMinutes>0?prefs.autoDeleteMinutes*60000:prefs.retention*3600000
  const order=await tx.order.create({data:{shopId:shop.id,code:'A-'+(1000+counter.seq),day,dailySeq:counter.seq,trackingToken:randomBytes(32).toString('base64url'),
   customerName:input.customerName||'Walk-in customer',customerPhone:input.customerPhone||null,totalPages:0,colorPages:0,amount:0,
   purgeAfter:new Date(Date.now()+retentionMs)},select:{id:true,code:true,trackingToken:true}})
  const linked=await tx.upload.updateMany({where:{id:{in:ids},shopId:shop.id,batchHash,orderId:null},data:{orderId:order.id}})
  if(linked.count!==ids.length)throw new Problem(409,'A file was removed. Review your files and try again.')
  await orderEvent(tx,shop.id,order.id,'FILES_RECEIVED')
  return {code:order.code,trackingToken:order.trackingToken}
 })
}
export async function track(link:string,raw:string){
 const token=tokenSchema.safeParse(raw)
 if(!token.success)return null
 return db.order.findFirst({where:{trackingToken:token.data,shop:{slug:link,deletedAt:null}},select:{code:true,createdAt:true,shop:{select:{name:true}},_count:{select:{files:true}}}})
}
export async function changeOrder(id:string,raw:unknown){
 const {shop}=await shopAccess()
 orderAction.parse(raw)
 if(!await purgeOrder(lookupId.parse(id),shop.id))throw new Problem(404,'Upload not found.')
 return {ok:true}
}
export function signFile(id:string,shopId:string,version:number,expires:number,mode:string){
 return createHmac('sha256',env().SIGNING_SECRET).update([id,shopId,version,expires,mode].join(':')).digest('base64url')
}
export async function fileLink(id:string,mode:'preview'|'download'){
 const {shop,user}=await shopAccess()
 const file=await db.upload.findFirst({where:{id:z.uuid().parse(id),shopId:shop.id,order:{filesPurgedAt:null}},select:{storageKey:true,mime:true}})
 if(!file?.storageKey)throw new Problem(404,'File is unavailable.')
 if(mode==='preview'&&!previewable(file.mime))throw new Problem(415,'Download this file and open it in its original app.')
 const expires=Date.now()+90000
 return '/api/file/'+id+'?'+new URLSearchParams({mode,expires:String(expires),signature:signFile(id,shop.id,user.sessionVersion,expires,mode)})
}
export async function authorizeFile(id:string,request:Request){
 const {shop,user}=await shopAccess()
 const query=z.object({mode:z.enum(['preview','download']),expires:z.coerce.number().int(),signature:tokenSchema}).parse(Object.fromEntries(new URL(request.url).searchParams))
 if(query.expires<Date.now()||query.expires>Date.now()+90000||!match(query.signature,signFile(id,shop.id,user.sessionVersion,query.expires,query.mode)))throw new Problem(403,'This file link expired or is invalid.')
 const file=await db.upload.findFirst({where:{id:z.uuid().parse(id),shopId:shop.id,order:{filesPurgedAt:null}},select:{storageKey:true,mime:true,originalName:true,size:true}})
 if(!file?.storageKey)throw new Problem(404,'File is unavailable.')
 if(query.mode==='preview'&&!previewable(file.mime))throw new Problem(415,'Download this file to open it.')
 return {file,key:file.storageKey,mode:query.mode}
}
