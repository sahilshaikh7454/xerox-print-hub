import {randomUUID} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {freemem,totalmem} from 'node:os'
import {connect} from 'node:tls'
import {Readable} from 'node:stream'
import {db} from './db'
import {env} from '@/lib/env'
import {disk,temporaryDir} from './storage'
import {adminAccess} from './access'
import {clientIp,checkSecret,json,Problem,privateHeaders} from './http'
import {audit} from './admin'
import {backups} from './backup'
import {mailEnabled} from './account'
import {tasks,recordRun} from './maintenance'

export async function deepHealth(){
 const [database,writable,heartbeat]=await Promise.all([
  db.$queryRaw`SELECT 1`.then(()=>true,()=>false),
  (async()=>{const path=join(await temporaryDir(),'.health-'+randomUUID());await writeFile(path,'ok',{flag:'wx',mode:0o600});await rm(path);return true})().catch(()=>false),
  db.workerHeartbeat.findUnique({where:{id:'worker'}}).catch(()=>null),
 ])
 const worker=Boolean(heartbeat&&Date.now()-heartbeat.updatedAt.getTime()<45000)
 return {ok:database&&writable&&worker,database,writable,worker}
}
async function certificate(){
 const url=new URL(env().APP_URL)
 if(url.protocol!=='https:')return null
 return new Promise<string|null>(resolve=>{
  const socket=connect({host:process.env.CERTIFICATE_HOST||url.hostname,port:Number(url.port)||443,servername:url.hostname,rejectUnauthorized:true})
  socket.setTimeout(1800)
  socket.on('timeout',()=>{socket.destroy();resolve(null)})
  socket.on('error',()=>{socket.destroy();resolve(null)})
  socket.once('secureConnect',()=>{const value=socket.getPeerCertificate()?.valid_to;socket.end();resolve(value?new Date(value).toISOString():null)})
 })
}
export async function systemHealth(){
 await adminAccess()
 const e=env()
 const [deep,drive,queue,failures,latest,runs,metrics,expires]=await Promise.all([
  deepHealth(),disk(),db.job.count({where:{status:{in:['QUEUED','PROCESSING']}}}),
  db.upload.count({where:{status:'CONVERSION_FAILED',createdAt:{gte:new Date(Date.now()-86400000)}}}),
  backups(),db.jobRun.findMany({orderBy:{finishedAt:'desc'},take:30}),
  db.$queryRaw<{bytes:bigint;connections:number}[]>`SELECT pg_database_size(current_database()) AS bytes, (SELECT count(*)::int FROM pg_stat_activity WHERE datname=current_database()) AS connections`,
  certificate(),
 ])
 const scheduler=runs.find(item=>item.name==='heartbeat')
 return {deep,drive,queue,failures,latest:latest[0],runs,bytes:Number(metrics[0]?.bytes??0),connections:metrics[0]?.connections??0,
  uptime:process.uptime(),version:e.APP_VERSION,ramUsed:totalmem()-freemem(),ramTotal:totalmem(),expires,
  schedulerOk:Boolean(scheduler?.ok&&Date.now()-scheduler.finishedAt.getTime()<150000),
  google:Boolean(e.GOOGLE_CLIENT_ID&&e.GOOGLE_CLIENT_SECRET),smtp:mailEnabled(),
 }
}
export async function healthApi(request:Request,path:string[]){
 const [area,id]=path
 if(area==='health'&&request.method==='GET'){
  if(id==='deep'){
   if(!checkSecret(request))await adminAccess()
   const result=await deepHealth()
   return json(result,result.ok?200:503)
  }
  if(!id){
   const ok=await db.$queryRaw`SELECT 1`.then(()=>true,()=>false)
   return json({ok,version:env().APP_VERSION},ok?200:503)
  }
 }
 if(area==='cron'&&id&&request.method==='POST'){
  if(!checkSecret(request))throw new Problem(403,'Invalid scheduler credentials.')
  const name=id as keyof typeof tasks
  if(!Object.hasOwn(tasks,name))throw new Problem(404,'Unknown scheduled operation.')
  return json({ok:true,result:await recordRun(name,tasks[name])})
 }
 if(area==='admin'&&id==='backup'){
  const person=await adminAccess()
  const actor={id:person.id,ip:clientIp(request)}
  if(request.method==='POST'){
   await db.$transaction(async tx=>{
    await tx.platformSetting.upsert({where:{key:'backupRequest'},create:{key:'backupRequest',value:true},update:{value:true}})
    await audit(tx,actor,'request','backup')
   })
   return json({ok:true},202)
  }
  if(request.method==='GET'){
   const newest=(await backups())[0]
   if(!newest)throw new Problem(404,'No backup is available yet.')
   await audit(db,actor,'download','backup',newest.name)
   return new Response(Readable.toWeb(createReadStream(newest.path)) as ReadableStream,{headers:{...privateHeaders,'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+newest.name+'"','Content-Length':String(newest.size)}})
  }
 }
}
