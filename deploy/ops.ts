import 'dotenv/config'
import bcrypt from 'bcryptjs'
import {setTimeout as delay} from 'node:timers/promises'
import {db} from '@/server/db'
import {env} from '@/lib/env'
import {issueToken} from '@/server/account'
import {createBackup,withBackupLock} from '@/server/backup'
import {cleanup,recordRun,tasks} from '@/server/maintenance'
import {mutateShop} from '@/server/admin'
import {email,password,shopStatuses,slug} from '@/lib/schemas'
import {z} from 'zod'
async function main(){
 const config=env(), [command,...args]=process.argv.slice(2)
 switch(command){
  case 'wait-db':{
   for(let i=0;i<35;i++){try{await db.$queryRaw`SELECT 1`;return}catch{await delay(2000)}}
   throw Error('Database not reachable. Check DATABASE_URL and Postgres health.')
  }
  case 'worker-health':{
   const pulse=await db.workerHeartbeat.findUnique({where:{id:'worker'}})
   if(!pulse||Date.now()-pulse.updatedAt.getTime()>45000)throw Error('Worker heartbeat is stale.')
   return
  }
  case 'scheduler-health':{
   const pulse=await db.jobRun.findFirst({where:{name:'heartbeat',ok:true},orderBy:{finishedAt:'desc'}})
   if(!pulse||Date.now()-pulse.finishedAt.getTime()>150000)throw Error('Scheduler heartbeat is stale.')
   return
  }
  case 'backup':{
   const mode=z.enum(['daily','scratch','rollback']).parse(args[0]||'daily')
   const result=await recordRun('backup',()=>withBackupLock(()=>createBackup(mode))) as {name:string;size:number}
   console.log(result.name)
   return
  }
  case 'smoke-token':{
   const actor=await db.user.findFirst({where:{email:config.ADMIN_EMAIL.toLowerCase(),role:'SUPER_ADMIN',disabled:false}})
   if(!actor)throw Error('The seeded administrator was not found.')
   console.log(await issueToken(actor.id,'smoke',5))
   return
  }
  case 'set-shop-status':{
   const link=slug.parse(args[0]),status=z.enum(shopStatuses).parse(args[1])
   const shop=await db.shop.findUnique({where:{slug:link}})
   if(!shop)throw Error('Unknown shop link.')
   await mutateShop({id:'local-cli',ip:'local'},shop.id,{action:'status',status,reason:args.slice(2).join(' ')||'Updated by server operator.'})
   console.log('Shop updated.')
   return
  }
  case 'purge-files':{
   console.log(JSON.stringify(await recordRun('cleanup',cleanup)))
   return
  }
  case 'reconcile-restore':{
   await db.$transaction([
    db.order.updateMany({where:{filesPurgedAt:null},data:{filesPurgedAt:new Date()}}),
    db.user.updateMany({data:{sessionVersion:{increment:1}}}),
    db.platformSetting.deleteMany({where:{key:'backupRequest'}}),
   ])
   return
  }
  case 'run-task':{
   const name=z.enum(['cleanup','expiry','recover','disk','prune']).parse(args[0])
   console.log(JSON.stringify(await recordRun(name,tasks[name])))
   return
  }
  case 'create-admin':
  case 'reset-admin-password':{
   const account=email.parse(args[0]||config.ADMIN_EMAIL), name=z.string().trim().min(1).max(80).parse(args[1]||config.ADMIN_NAME)
   const parts:Buffer[]=[]
   for await(const part of process.stdin)parts.push(Buffer.from(part))
   const value=password.parse(Buffer.concat(parts).toString('utf8').replace(/\r?\n$/,''))
   const passwordHash=await bcrypt.hash(value,12)
   await db.$transaction(async tx=>{
    if(command==='create-admin')await tx.user.create({data:{email:account,name,passwordHash,role:'SUPER_ADMIN',emailVerifiedAt:new Date()}})
    else if(!(await tx.user.updateMany({where:{email:account,role:'SUPER_ADMIN'},data:{passwordHash,disabled:false,lockedUntil:null,failedLogins:0,sessionVersion:{increment:1}}})).count)throw Error('No administrator matches that email.')
    await tx.auditLog.create({data:{actorId:'local-cli',entity:'admin',action:command,after:{email:account}}})
   })
   console.log('Administrator updated.')
   return
  }
  default:throw Error('Unknown operations command.')
 }
}
main().catch(error=>{const message=error instanceof z.ZodError?error.issues.map(issue=>issue.message).join(', '):(error as Error).message;console.error(message);process.exitCode=1}).finally(()=>db.$disconnect())
