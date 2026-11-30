import 'dotenv/config'
import {writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {db,log} from '@/server/db'
import {env} from '@/lib/env'
import {recordRun,tasks} from '@/server/maintenance'
import {createBackup,requestBackup,withBackupLock} from '@/server/backup'

let stop=false
const wakeup=new AbortController()
for(const signal of ['SIGINT','SIGTERM'] as const)process.on(signal,()=>{stop=true;wakeup.abort()})
const formatter=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
async function schedule(){
 env()
 let lastMinute=-1
 while(!stop){
  const now=new Date(),minute=Math.floor(now.getTime()/60000)
  if(lastMinute!==minute){
   lastMinute=minute
   const wall=formatter.format(now),count=Number(wall.slice(3))
   const operations: [string,()=>Promise<unknown>][]=[['heartbeat',async()=>({ok:true})]]
   operations.push(['cleanup',()=>tasks.cleanup(250,false)])
   if(count%60===0)operations.push(['orphan-cleanup',()=>tasks.cleanup(0,true)])
   if(count%10===0)operations.push(['disk',tasks.disk])
   if(wall==='00:10')operations.push(['expiry',tasks.expiry])
   if(wall==='03:10')operations.push(['prune',tasks.prune])
   if(wall==='02:30')operations.push(['backup',()=>withBackupLock(()=>createBackup())])
   if(await db.platformSetting.count({where:{key:'backupRequest'}}).catch(()=>0))operations.push(['backup',requestBackup])
   for(const [name,work] of operations){
    if(stop)break
    try{await recordRun(name,work);if(name==='heartbeat')await writeFile(join(tmpdir(),'scheduler-ready'),String(Date.now()))}catch{}
   }
  }
  await wait(1000,undefined,{signal:wakeup.signal}).catch(()=>{})
 }
}
schedule().catch(error=>{log.error({errorType:(error as Error).name},'Scheduler stopped');process.exitCode=1}).finally(()=>db.$disconnect())
