import {db,log} from './db'
import {storage,staleLocalObjects,disk,thumbKey,removeDocument} from './storage'
import {orderEvent,shopWakeup} from './events'
const HOUR=3600000

export async function purgeOrder(id:string,shopId?:string){
 const order=await db.order.findFirst({where:{id,shopId},include:{files:{select:{storageKey:true,convertedKey:true}}}})
 if(!order)return false
 if(order.filesPurgedAt)return true
 for(const {storageKey,convertedKey} of order.files)await removeDocument(storageKey,convertedKey)
 await db.$transaction(async tx=>{
  const result=await tx.order.updateMany({where:{id,shopId:order.shopId,filesPurgedAt:null},data:{filesPurgedAt:new Date()}})
  if(!result.count)return
  await tx.upload.updateMany({where:{orderId:id,shopId:order.shopId},data:{storageKey:null,convertedKey:null,batchHash:null,originalName:'Deleted document'}})
  await orderEvent(tx,order.shopId,id,'FILES_DELETED')
 })
 return true
}
export async function cleanup(take=100) {
 const now=new Date()
 const expired=await db.order.findMany({where:{filesPurgedAt:null,purgeAfter:{lte:now}},orderBy:{purgeAfter:'asc'},take,select:{id:true}})
 let purged=0
 for(const order of expired){if(await purgeOrder(order.id))purged++}
 const stale=await db.upload.findMany({where:{orderId:null,createdAt:{lt:new Date(Date.now()-2*HOUR)}},take,select:{id:true,storageKey:true,convertedKey:true}})
 for(const file of stale) {
  const removed=await db.upload.deleteMany({where:{id:file.id,orderId:null}})
  if(removed.count){
   await removeDocument(file.storageKey,file.convertedKey)
  }
 }
 const objects=await staleLocalObjects(new Date(Date.now()-3*HOUR))
 for(let i=0;i<objects.length;i+=100){
  const keys=objects.slice(i,i+100)
  const [uploads,logos]=await Promise.all([
   db.upload.findMany({where:{OR:[{storageKey:{in:keys}},{convertedKey:{in:keys.flatMap(key=>[key,key.replace(/\.png$/,'.pdf')])}}]},select:{storageKey:true,convertedKey:true}}),
   db.shop.findMany({where:{logoKey:{in:keys}},select:{logoKey:true}}),
  ])
  const present=new Set([...uploads.flatMap(row=>[row.storageKey,row.convertedKey,row.convertedKey?thumbKey(row.convertedKey):null]),...logos.map(row=>row.logoKey)])
  for(const key of keys)if(!present.has(key))await storage().remove(key)
 }
 return {purged,abandoned:stale.length}
}
export async function expireShops(){
 const now=new Date()
 const shops=await db.shop.findMany({where:{status:{in:['PENDING','ACTIVE']},validUntil:{lte:now},deletedAt:null},take:1000,select:{id:true,ownerId:true}})
 for(const shop of shops)await db.$transaction(async tx=>{
  const result=await tx.shop.updateMany({where:{id:shop.id,validUntil:{lte:now},status:{in:['PENDING','ACTIVE']}},data:{status:'INACTIVE',statusReason:'Access expired.'}})
  if(!result.count)return
  await tx.user.update({where:{id:shop.ownerId},data:{sessionVersion:{increment:1}}})
  await tx.auditLog.create({data:{actorId:'system',entity:'shop',entityId:shop.id,action:'expire',after:{status:'INACTIVE'}}})
  await shopWakeup(tx,shop.id)
 })
 return {expired:shops.length}
}
export async function recoverJobs(){
 const stale={status:'PROCESSING' as const,lockedAt:{lt:new Date(Date.now()-600000)}}
 return db.$transaction(async tx=>{
  const exhausted=await tx.job.findMany({where:{...stale,attempts:{gte:3}},take:100,select:{id:true,uploadId:true}})
  let failed=0
  for(const job of exhausted){
   if((await tx.job.updateMany({where:{id:job.id,...stale},data:{status:'FAILED',lease:null,lockedAt:null}})).count){
    await tx.upload.updateMany({where:{id:job.uploadId},data:{status:'CONVERSION_FAILED',error:'Document preparation did not finish. Try exporting a new PDF copy.'}})
    failed++
   }
  }
  const updated=await tx.job.updateMany({where:{...stale,attempts:{lt:3}},data:{status:'QUEUED',lease:null,lockedAt:null,runAfter:new Date()}})
  return {requeued:updated.count,failed}
 })
}
export async function prune(){
 const now=new Date()
 await db.$transaction([
  db.accountToken.deleteMany({where:{expiresAt:{lt:now}}}),db.rateLimit.deleteMany({where:{expiresAt:{lt:now}}}),
  db.jobRun.deleteMany({where:{finishedAt:{lt:new Date(now.getTime()-30*24*HOUR)}}}),
  db.job.deleteMany({where:{status:{in:['DONE','FAILED']},runAfter:{lt:new Date(now.getTime()-7*24*HOUR)}}}),
 ])
 return {ok:true}
}
export async function recordRun(name:string,operation:()=>Promise<unknown>){
 try{
  const result=await operation()
  await db.jobRun.create({data:{name,ok:true,detail:JSON.stringify(result).slice(0,900)}})
  return result
 }catch(error){
  await db.jobRun.create({data:{name,ok:false,detail:'Operation failed. Check the service logs.'}}).catch(()=>{})
  log.error({job:name,errorType:(error as Error).name},'Scheduled operation failed')
  throw error
 }
}
export const tasks={
 cleanup,expiry:expireShops,recover:recoverJobs,prune,
 async disk(){const stats=await disk();if(stats.used>=.92)throw Error('Disk full');return stats},
}
