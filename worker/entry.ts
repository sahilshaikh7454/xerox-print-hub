import 'dotenv/config'
import {randomUUID} from 'node:crypto'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {db,log} from '@/server/db'
import {env} from '@/lib/env'
import {temporaryDir,materialize,storage,thumbKey,removeDocument} from '@/server/storage'
import {mimeByType,type FileKind} from '@/server/file-type'
import {convertOffice} from './converters/libreoffice'
import {thumbnail} from './converters/thumbnail'
import {imagePdf,sanitizePdf} from './converters/pdf'

let stopping=false
process.on('SIGTERM',()=>{stopping=true})
process.on('SIGINT',()=>{stopping=true})
async function heartbeat(){await db.workerHeartbeat.upsert({where:{id:'worker'},create:{id:'worker'},update:{updatedAt:new Date()}})}
async function handle(){
 const lease=randomUUID()
 const [job]=await db.$queryRaw<{id:string;uploadId:string;attempts:number}[]>`WITH next AS (SELECT "id" FROM "Job" WHERE "status"='QUEUED' AND "runAfter"<=(NOW() AT TIME ZONE 'UTC') ORDER BY "runAfter" FOR UPDATE SKIP LOCKED LIMIT 1)
  UPDATE "Job" SET "status"='PROCESSING',"attempts"="attempts"+1,"lockedAt"=(NOW() AT TIME ZONE 'UTC'),"lease"=${lease} FROM next WHERE "Job"."id"=next."id" RETURNING "Job"."id","uploadId","attempts"`
 if(!job)return false
 const dir=await mkdtemp(join(await temporaryDir(),'process-'))
 const key='orders/'+job.uploadId+'-'+lease+'.pdf'
 let stored=false
 try{
  const file=await db.upload.findUnique({where:{id:job.uploadId}})
  if(!file?.storageKey)return true
  const kind=(Object.keys(mimeByType) as FileKind[]).find(type=>mimeByType[type]===file.mime)
  if(!kind)throw Error('Unsupported file type.')
  const input=join(dir,'input.'+kind)
  await materialize(file.storageKey,input)
  const result=kind==='pdf'?await sanitizePdf(input):file.mime.startsWith('image/')?await imagePdf(input):await sanitizePdf(await convertOffice(input,dir))
  const output=join(dir,'safe.pdf')
  await writeFile(output,result.bytes,{mode:0o600})
  await storage().put(key,output,'application/pdf');stored=true
  try{
   const preview=join(dir,'preview.png')
   await writeFile(preview,await thumbnail(result.bytes),{mode:0o600})
   await storage().put(thumbKey(key),preview,'image/png')
  }catch{log.warn({jobId:job.id},'Document thumbnail unavailable')}
  const committed=await db.$transaction(async tx=>{
   if(!(await tx.job.updateMany({where:{id:job.id,lease,status:'PROCESSING'},data:{status:'DONE',lockedAt:null,lease:null}})).count)return false
   await tx.upload.update({where:{id:job.uploadId},data:{pages:result.pages,convertedKey:key,status:'READY',error:null}})
   return true
  })
  if(!committed)await removeDocument(null,key)
 }catch(error){
  if(stored)await removeDocument(null,key).catch(()=>{})
  const failed=job.attempts>=3
  await db.$transaction(async tx=>{
   if(!(await tx.job.updateMany({where:{id:job.id,lease},data:{status:failed?'FAILED':'QUEUED',lease:null,lockedAt:null,runAfter:new Date(Date.now()+1000*job.attempts)}})).count)return
   if(failed)await tx.upload.update({where:{id:job.uploadId},data:{status:'CONVERSION_FAILED',error:'This document could not be prepared. Try an unlocked PDF or a new copy.'}})
  })
  log.warn({jobId:job.id,attempt:job.attempts,errorType:(error as Error).name},'Document preparation failed')
 }finally{await rm(dir,{recursive:true,force:true})}
 return true
}
async function run(){
 env()
 await heartbeat()
 const timer=setInterval(()=>void heartbeat().catch(()=>log.warn('Worker heartbeat delayed')),15000)
 log.info('Conversion worker ready')
 try{
  while(!stopping){
   try{if(!await handle())await delay(450)}catch(error){log.warn({errorType:(error as Error).name},'Worker will retry');await delay(2500)}
  }
 }finally{clearInterval(timer);await db.$disconnect()}
}
run().catch(error=>{console.error((error as Error).message);process.exitCode=1})
