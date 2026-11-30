import {spawn} from 'node:child_process'
import {createReadStream} from 'node:fs'
import {mkdir,readdir,rename,rm,stat} from 'node:fs/promises'
import {basename,join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {env} from '@/lib/env'
import {orderDay} from '@/lib/print'

const pattern=/^printhub-\d{4}-\d{2}-\d{2}T[\d-]+Z(?:-[0-9a-f]{8})?\.dump$/
function dbEnv(){
 const url=new URL(env().DATABASE_URL)
 return {...process.env,PGHOST:url.hostname,PGPORT:url.port||'5432',PGUSER:decodeURIComponent(url.username),
  PGPASSWORD:decodeURIComponent(url.password),PGDATABASE:decodeURIComponent(url.pathname.slice(1)),PGCONNECT_TIMEOUT:'8',
  PGSSLMODE:url.searchParams.get('sslmode')??'prefer'}
}
function command(binary:string,args:string[]){
 return new Promise<void>((resolve,reject)=>{
  const suffix=process.platform==='win32'?'.exe':''
  const executable=process.env.PG_BIN?join(process.env.PG_BIN,binary+suffix):binary
  const child=spawn(executable,args,{env:dbEnv(),stdio:'ignore',windowsHide:true})
  const timeout=setTimeout(()=>{child.kill('SIGKILL');reject(Error(binary+' timed out.'))},15*60_000)
  child.once('error',()=>{clearTimeout(timeout);reject(Error(binary+' could not start. Check PostgreSQL client installation.'))})
  child.once('close',code=>{clearTimeout(timeout);if(code===0)resolve();else reject(Error(binary+' failed. Check database connectivity and disk space.'))})
 })
}
export async function backups(){
 const dir=env().BACKUP_DIR
 const names=await readdir(dir).catch(()=>[] as string[])
 return (await Promise.all(names.filter(name=>pattern.test(name)).map(async name=>{
  const path=join(dir,name),info=await stat(path).catch(()=>null)
  return info?.isFile()&&info.size>0?{name,path,size:info.size,time:info.mtime}:null
 }))).filter(item=>item!==null).sort((a,b)=>b.time.getTime()-a.time.getTime())
}
async function pruneBackups(){
 const config=env(),list=await backups(),daily=new Set<string>(),weekly=new Set<string>()
 for(const item of list){
  const day=orderDay(item.time)
  const date=new Date(day+'T00:00:00Z')
  date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7)
  const week=date.toISOString().slice(0,10)
  const keepDay=daily.size<config.BACKUP_KEEP_DAILY&&!daily.has(day)
  const keepWeek=weekly.size<config.BACKUP_KEEP_WEEKLY&&!weekly.has(week)
  if(keepDay)daily.add(day)
  if(keepWeek)weekly.add(week)
  if(!keepDay&&!keepWeek)await rm(item.path,{force:true})
 }
}
export async function createBackup(mode:'daily'|'rollback'|'scratch'='daily'){
 const config=env(),dir=config.BACKUP_DIR
 await mkdir(dir,{recursive:true,mode:0o700})
 const name=(mode==='daily'?'printhub-':mode+'-')+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8)+'.dump'
 const file=join(dir,name),temp=file+'.partial'
 try{
  await command('pg_dump',['--format=custom','--compress=6','--no-owner','--no-privileges','--file',temp,
   ...(mode==='rollback'?[]:['--exclude-table-data=Upload','--exclude-table-data=Job','--exclude-table-data=AccountToken','--exclude-table-data=Session','--exclude-table-data=RateLimit'])])
  const details=await stat(temp)
  if(details.size<100)throw Error('The database dump is empty.')
  await command('pg_restore',['--list',temp])
  await rename(temp,file)
  if(mode==='daily'){
   if(config.S3_BACKUP_BUCKET){
    const [{S3Client},{Upload}]=await Promise.all([import('@aws-sdk/client-s3'),import('@aws-sdk/lib-storage')])
    const s3=new S3Client({region:config.S3_REGION})
    try{await new Upload({client:s3,params:{Bucket:config.S3_BACKUP_BUCKET,Key:'printhub/'+basename(name),Body:createReadStream(file),ContentType:'application/octet-stream',ServerSideEncryption:'AES256'}}).done()}
    finally{s3.destroy()}
   }
   await pruneBackups()
  }
  return {name,size:details.size}
 }finally{await rm(temp,{force:true})}
}
export async function requestBackup(){
 const {db}=await import('./db')
 const pending=await db.platformSetting.deleteMany({where:{key:'backupRequest'}})
 if(!pending.count)return
 try{return await withBackupLock(()=>createBackup())}
 catch(error){
  await db.platformSetting.upsert({where:{key:'backupRequest'},create:{key:'backupRequest',value:true},update:{value:true}})
  throw error
 }
}
export async function withBackupLock<T>(work:()=>Promise<T>){
 const {Client}=await import('pg')
 const config=env(),client=new Client({connectionString:config.DATABASE_URL,connectionTimeoutMillis:4000})
 await client.connect()
 try{
  await client.query('SELECT pg_advisory_lock(9912241)')
  return await work()
 }finally{await client.end()}
}
