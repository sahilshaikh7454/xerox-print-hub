import {randomUUID} from 'node:crypto'
import {rm} from 'node:fs/promises'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {z} from 'zod'
import {env} from '@/lib/env'
import {rules,slug} from '@/lib/schemas'
import {db} from './db'
import {disk,storage,thumbKey,removeDocument} from './storage'
import {identify,mimeByType} from './file-type'
import {receiveFile} from './multipart'
import {hash,Problem} from './http'
import {takingOrders,platform} from './platform'
import {cleanup} from './maintenance'
const uuid=z.uuid()
const exec=promisify(execFile)
export async function publicShop(link:string){
 const [shop,settings]=await Promise.all([db.shop.findUnique({where:{slug:link},include:{prices:true,addons:{orderBy:{name:'asc'}}}}),platform()])
 if(!shop)throw new Problem(404,'This shop link was not found.')
 if(settings.maintenance||!takingOrders(shop))throw new Problem(403,'This shop is not accepting orders right now.')
 const prefs=rules.parse(shop.settings)
 return {shop,prefs,limits:{bytes:Math.min(env().MAX_FILE_MB,settings.maxFileMb,prefs.maxFileMb)*1024*1024,types:prefs.allowed.filter(type=>settings.allowed.includes(type))}}
}
const select={id:true,pages:true,status:true,error:true,originalName:true} as const
export async function stage(request:Request){
 const query=new URL(request.url).searchParams
 const input=z.object({slug,batch:uuid,id:uuid}).parse(Object.fromEntries(query))
 const {shop,limits}=await publicShop(input.slug)
 const batchHash=hash(input.batch)
 const prior=await db.upload.findFirst({where:{id:input.id,shopId:shop.id,batchHash,orderId:null},select})
 if(prior)return prior
 if((await disk()).used>=.92){await cleanup(20);if((await disk()).used>=.92)throw new Problem(503,'Storage is full. Ask the shop to try again later.')}
 const file=await receiveFile(request,limits.bytes)
 const key='orders/'+input.id+'-'+randomUUID()
 let saved=false
 try{
  const kind=await identify(file.path)
  if(!limits.types.includes(kind))throw new Problem(415,'This shop does not accept that file type.')
  if(env().CLAMSCAN_PATH){try{await exec(env().CLAMSCAN_PATH,['--no-summary',file.path],{timeout:20000,maxBuffer:4096})}catch{throw new Problem(422,'The file did not pass scanning. Try exporting a new copy.')}}
  const mime=mimeByType[kind]
  const extension=new RegExp(kind==='jpg'?'\\.jpe?g$':'\\.'+kind+'$','i')
  const originalName=extension.test(file.filename)?file.filename:file.filename.replace(/[.][^.]{1,12}$/, '').slice(0,145)+'.'+kind
  await storage().put(key,file.path,mime);saved=true
  const response=await db.$transaction(async tx=>{
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${shop.id+batchHash},0))`
   const existing=await tx.upload.findFirst({where:{id:input.id,shopId:shop.id,batchHash,orderId:null},select})
   if(existing)return {file:existing,reused:true}
   if(await tx.upload.count({where:{shopId:shop.id,batchHash,orderId:null}})>=env().MAX_FILES_PER_ORDER)throw new Problem(400,'This order already has the maximum number of files.')
   const result=await tx.upload.create({data:{id:input.id,shopId:shop.id,batchHash,storageKey:key,originalName,mime,size:file.size,conversion:{create:{}}},select})
   return {file:result,reused:false}
  })
  if(response.reused)await storage().remove(key)
  return response.file
 }catch(error){
  if(saved)await storage().remove(key).catch(()=>{})
  throw error
 }finally{await rm(file.path,{force:true})}
}
export async function staged(request:Request,remove=false){
 const query=new URL(request.url).searchParams
 const input=z.object({slug,batch:uuid,id:uuid.optional()}).parse(Object.fromEntries(query))
 const {shop}=await publicShop(input.slug)
 const where={shopId:shop.id,batchHash:hash(input.batch),orderId:null,id:input.id}
 if(!remove)return db.upload.findMany({where,select,orderBy:{createdAt:'asc'},take:env().MAX_FILES_PER_ORDER})
 if(!input.id)throw new Problem(400,'Choose a file to remove.')
 const removed=await db.$transaction(async tx=>{
  const found=await tx.upload.findFirst({where})
  if(found&&(await tx.upload.deleteMany({where})).count)return found
 })
 if(removed)await removeDocument(removed.storageKey,removed.convertedKey).catch(()=>{})
 return {ok:true}
}


export async function stagedThumbnail(request:Request,id:string){
 const query=z.object({slug,batch:uuid}).parse(Object.fromEntries(new URL(request.url).searchParams))
 const {shop}=await publicShop(query.slug)
 const file=await db.upload.findFirst({where:{id:uuid.parse(id),shopId:shop.id,batchHash:hash(query.batch),orderId:null,createdAt:{gt:new Date(Date.now()-7200000)}},select:{convertedKey:true}})
 if(!file?.convertedKey)throw new Problem(404,'Preview unavailable.')
 const image=await storage().read(thumbKey(file.convertedKey)).catch(()=>null)
 if(!image)throw new Problem(404,'Preview unavailable.')
 return image
}
