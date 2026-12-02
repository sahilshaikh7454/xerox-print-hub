import {randomUUID} from 'node:crypto'
import {rm} from 'node:fs/promises'
import {z} from 'zod'
import {db} from './db'
import {shopAccess} from './access'
import {clientIp,data,json,limited,privateHeaders,Problem} from './http'
import {receiveFile} from './multipart'
import {temporaryDir,storage} from './storage'
import {join} from 'node:path'
import {Readable} from 'node:stream'
import {profile,rules,slug} from '@/lib/schemas'
import {platform,shopStatus} from './platform'
import {shopWakeup} from './events'

export async function shopApi(request:Request,path:string[]){
 const [area,action]=path
 if(area==='logo'&&request.method==='GET'){
  const shop=await db.shop.findUnique({where:{slug:slug.parse(action)}})
  if(!shop?.logoKey||shopStatus(shop)!=='ACTIVE'||(await platform()).maintenance)throw new Problem(404,'Logo unavailable.')
  const stream=await storage().read(shop.logoKey)
  return new Response(Readable.toWeb(stream) as ReadableStream,{headers:{'Content-Type':'image/png','Cache-Control':'public, max-age=300'}})
 }
 if(area!=='shop'||request.method!=='POST')return
 if(action==='profile'){
  const {shop}=await shopAccess(false)
  const value=profile.parse(await data(request))
  await db.shop.update({where:{id:shop.id},data:value})
  return json({ok:true})
 }
 if(action==='open'){
  const {shop}=await shopAccess()
  const {isOpen}=z.object({isOpen:z.boolean()}).parse(await data(request))
  await db.shop.update({where:{id:shop.id},data:{isOpen}})
  return json({isOpen})
 }
 if(action==='auto-delete'){
  const {shop}=await shopAccess()
  const {minutes}=z.object({minutes:z.number().int().min(0).max(10080)}).parse(await data(request))
  const prefs=rules.parse(shop.settings)
  const next={...prefs,autoDeleteMinutes:minutes}
  await db.$transaction(async tx=>{
   await tx.shop.update({where:{id:shop.id},data:{settings:next}})
   if(minutes>0){
    await tx.order.updateMany({where:{shopId:shop.id,filesPurgedAt:null},data:{purgeAfter:new Date(Date.now()+minutes*60000)}})
   }else{
    await tx.$executeRaw`UPDATE "Order" SET "purgeAfter"="createdAt"+make_interval(hours=>${prefs.retention}) WHERE "shopId"=${shop.id} AND "filesPurgedAt" IS NULL`
   }
   await shopWakeup(tx,shop.id)
  })
  return json({ok:true,minutes})
 }
 if(action==='logo'){
  const {shop}=await shopAccess(false)
  await limited('upload-logo',shop.id+clientIp(request),10,3600)
  const file=await receiveFile(request,2*1024*1024)
  const output=join(await temporaryDir(),randomUUID()+'.png'), key='logos/'+randomUUID()+'.png'
  try {
   const {default:sharp}=await import('sharp')
   const image=sharp(file.path,{limitInputPixels:6_000_000})
   const {format}=await image.metadata().catch(()=>({format:''}))
   if(!['jpeg','png','webp'].includes(format??''))throw new Problem(415,'Choose a JPG, PNG or WebP logo.')
   await image.rotate().resize(512,512,{fit:'inside',withoutEnlargement:true}).png().toFile(output)
   await storage().put(key,output,'image/png')
   const updated=await db.shop.updateMany({where:{id:shop.id,logoKey:shop.logoKey},data:{logoKey:key}})
   if(!updated.count){await storage().remove(key);throw new Problem(409,'A logo was changed elsewhere. Try again.')}
   if(shop.logoKey)await storage().remove(shop.logoKey).catch(()=>{})
   return json({ok:true})
  }finally{await Promise.all([rm(file.path,{force:true}),rm(output,{force:true})])}
 }
 if(action==='delete-request'){
  const {user,shop}=await shopAccess(false)
  await limited('request-delete',user.id,1,86400)
  const confirmation=z.object({confirmation:z.literal('DELETE')}).parse(await data(request))
  if(confirmation.confirmation)await db.shopNote.create({data:{shopId:shop.id,author:user.id,text:'Account deletion requested by the owner.'}})
  return json({ok:true})
 }
 if(action==='logo-remove'){
  const {shop}=await shopAccess(false)
  await db.shop.updateMany({where:{id:shop.id,logoKey:shop.logoKey},data:{logoKey:null}})
  if(shop.logoKey)await storage().remove(shop.logoKey).catch(()=>{})
  return new Response(JSON.stringify({ok:true}),{headers:{...privateHeaders,'Content-Type':'application/json'}})
 }
}
