import 'dotenv/config'
import {randomBytes,randomUUID} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import {PDFDocument} from 'pdf-lib'
import {db} from '@/server/db'
import {env} from '@/lib/env'
import {issueToken} from '@/server/account'
import {storage} from '@/server/storage'
import {documents} from './fixtures'

const config=env()
const base=(process.argv[2]||config.APP_URL).replace(/\/$/,'')
const origin=new URL(config.APP_URL).origin
const expect=(value:unknown,message:string)=>{if(!value)throw Error(message)}
const pass=(message:string)=>console.log('PASS '+message)
class Client {
 private cookies=new Map<string,string>()
 async fetch(path:string,options:RequestInit={}){
  const headers=new Headers(options.headers)
  headers.set('Origin',origin)
  headers.set('Cookie',[...this.cookies].map(([key,value])=>key+'='+value).join('; '))
  const result=await fetch(base+path,{...options,headers,redirect:'manual',signal:options.signal||AbortSignal.timeout(35000)})
  for(const cookie of result.headers.getSetCookie()){
   const pair=cookie.split(';')[0],index=pair.indexOf('=')
   if(index>0){if(pair.slice(index+1))this.cookies.set(pair.slice(0,index),pair.slice(index+1));else this.cookies.delete(pair.slice(0,index))}
  }
  return result
 }
 async json(path:string,input?:unknown,method=input===undefined?'GET':'POST'){
  const result=await this.fetch(path,{method,headers:input===undefined?undefined:{'Content-Type':'application/json'},body:input===undefined?undefined:JSON.stringify(input)})
  if(!result.ok){const body=await result.json().catch(()=>null);throw Error(path.split('?')[0]+' returned '+result.status+(body?.error?': '+body.error:''))}
  return result.json()
 }
 async login(credentials:Record<string,string>){
  const {csrfToken}=await this.json('/api/auth/csrf')
  await this.fetch('/api/auth/callback/credentials',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','X-Auth-Return-Redirect':'1'},
   body:new URLSearchParams({...credentials,csrfToken,callbackUrl:origin+'/'})})
  const session=await this.json('/api/auth/session')
  expect(session?.user?.role===(credentials.role==='admin'?'SUPER_ADMIN':'SHOPKEEPER'),'Sign-in did not create the expected session.')
 }
}
const testEmails:string[]=[]
async function run(){
 const admin=new Client(),customer=new Client(),shopA=new Client(),shopB=new Client()
 const fixture=await documents()
 const slug='smoke-'+randomBytes(5).toString('hex'),other=slug+'-b',password=randomBytes(18).toString('hex')
 const publicHealth=await customer.json('/api/health'),deep=await customer.fetch('/api/health/deep',{headers:{'X-Cron-Secret':config.CRON_SECRET}})
 expect(publicHealth.ok&&deep.ok&&(await deep.json()).ok,'Application, database, uploads or worker is unhealthy.')
 pass('Application and deep health')
 for(const path of ['/','/login','/privacy'])expect((await customer.fetch(path)).status===200,path+' did not return 200.')
 pass('Public page responses')
 const seeded=await db.user.findFirst({where:{email:config.ADMIN_EMAIL.toLowerCase(),role:'SUPER_ADMIN',disabled:false}})
 expect(seeded,'Seed administrator is unavailable.')
 await admin.login({role:'admin',smokeToken:await issueToken(seeded!.id,'smoke',5)})
 pass('Seeded administrator login with a single-use token')
 async function temporaryShop(link:string,owner:Client){
  const email=link+'@example.test'
  testEmails.push(email)
  const result=await customer.json('/api/signup',{fullName:'Smoke Operator',name:'Smoke Print Shop',slug:link,email,password})
  if(result.verify)await db.user.update({where:{email},data:{emailVerifiedAt:new Date()}})
  const shop=await db.shop.findUniqueOrThrow({where:{slug:link}})
  if(shop.status==='PENDING')await admin.json('/api/admin/shops/'+shop.id,{action:'status',status:'ACTIVE'})
  await owner.login({role:'shopkeeper',identity:email,password})
  return shop
 }
 const shop=await temporaryShop(slug,shopA)
 expect((await customer.fetch('/'+slug)).status===200,'Temporary customer page returned an error.')
 const batch=randomUUID(),query=new URLSearchParams({slug,batch})
 const upload=async(name:string,value:Buffer)=>{
  const fileId=randomUUID(),body=new FormData()
  body.append('file',new Blob([new Uint8Array(value)]),name)
  const result=await customer.fetch('/api/upload?'+query+'&id='+fileId,{method:'POST',body})
  if(!result.ok)throw Error('Fixture upload failed with HTTP '+result.status+': '+(await result.text()).slice(0,240))
  return fileId
 }
 const ids=await Promise.all([upload('page.pdf',fixture.pdf),upload('photo.png',fixture.png)])
 async function awaitReady(fileIds:string[],seconds:number){
  for(let i=0;i<seconds;i++){
   const result=await customer.json('/api/upload?'+query)
   if(result.some((file:{status:string})=>file.status==='CONVERSION_FAILED'))throw Error('Document conversion failed; check the worker logs.')
   if(fileIds.every(id=>result.some((file:{id:string;status:string;pages?:number})=>file.id===id&&file.status==='READY'&&file.pages)))return
   await sleep(1000)
  }
  throw Error('Timed out waiting for document conversion.')
 }
 await awaitReady(ids,30)
 const streamer=new AbortController()
 try{
  const stream=await shopA.fetch('/api/shop/stream',{signal:streamer.signal})
  expect(stream.ok&&stream.body,'Could not open the authenticated order stream.')
  const reader=stream.body!.getReader(),decoder=new TextDecoder()
  let event=''
  const readUntil=async(needle:string)=>{while(!event.includes(needle)){const next=await reader.read();if(next.done)throw Error('The order stream closed.');event+=decoder.decode(next.value,{stream:true})}}
  const timeout=async<T>(work:Promise<T>,ms:number)=>{
   const timer=new AbortController()
   try{return await Promise.race([work,sleep(ms,undefined,{signal:timer.signal}).then(()=>{throw Error('The live queue did not update within '+ms+'ms.')})])}finally{timer.abort()}
  }
  await timeout(readUntil('event: sync'),4000)
  const placed=await customer.json('/api/orders',{slug,batch,consent:true,customerName:'Smoke Customer',files:ids.map(id=>({id,options:{}}))})
  await timeout(readUntil('event: change'),3000)
  const queue=await shopA.json('/api/shop/queue')
  const order=queue.find((item:{code:string})=>item.code===placed.code)
  expect(order,'The new order was missing from the shop queue.')
  expect((await customer.json('/api/track/'+slug+'/'+placed.trackingToken)).status==='RECEIVED','The order tracking link failed.')
  const print=await shopA.fetch('/api/print/'+order.id)
  expect(print.ok,'The print-ready PDF could not be fetched.')
  expect((await PDFDocument.load(await print.arrayBuffer())).getPageCount()===2,'The merged print-ready PDF must contain two pages.')
  for(const status of ['PRINTING','READY','COLLECTED'])await shopA.json('/api/orders/'+order.id,{action:'status',status},'PATCH')
  pass('Temporary shop, PDF and PNG order, live queue under three seconds, printing and collection')
  const office=await upload('letter.docx',fixture.docx)
  await awaitReady([office],105)
  pass('LibreOffice DOCX conversion')
  await temporaryShop(other,shopB)
  const {url}=await shopA.json('/api/file-link/'+ids[0])
  expect((await shopA.fetch(url)).ok,'Owner could not access a valid signed document.')
  for(const path of ['/api/orders/'+order.id,'/api/file-link/'+ids[0],url]){
   expect([403,404].includes((await shopB.fetch(path)).status),'Tenant isolation failed.')
  }
  expect((await admin.fetch('/api/file-link/'+ids[0])).status===403,'An administrator could access a customer document.')
  pass('Tenant isolation and admin document restriction')
  await admin.json('/api/admin/shops/'+shop.id,{action:'status',status:'INACTIVE',reason:'Smoke test deactivation.'})
  expect((await (await customer.fetch('/'+slug)).text()).includes('This shop is temporarily unavailable'),'Deactivation was not visible on the customer page.')
  expect((await shopA.fetch('/api/shop/queue')).status===401,'The old shop session was not revoked.')
  await admin.json('/api/admin/shops/'+shop.id,{action:'status',status:'ACTIVE'})
  pass('Immediate deactivation and session revocation')
  const keys=await db.upload.findMany({where:{orderId:order.id},select:{storageKey:true,convertedKey:true}})
  await db.order.update({where:{id:order.id},data:{purgeAfter:new Date(0)}})
  expect((await admin.fetch('/api/cron/cleanup',{method:'POST',headers:{'X-Cron-Secret':config.CRON_SECRET}})).ok,'Cleanup endpoint failed.')
  expect((await db.order.findUnique({where:{id:order.id}}))?.filesPurgedAt,'Cleanup did not mark the order purged.')
  for(const row of keys)for(const key of [row.storageKey,row.convertedKey])if(key){
   const exists=await storage().read(key).then(async stream=>{try{for await(const chunk of stream){void chunk;break}return true}catch{return false}},()=>false)
   expect(!exists,'Cleanup left a document object in storage.')
  }
  pass('Retention job removed the document blobs')
 }finally{streamer.abort()}
}
async function cleanup(){
 if(!testEmails.length)return
 const rows=await db.upload.findMany({where:{shop:{owner:{email:{in:testEmails}}}},select:{storageKey:true,convertedKey:true}})
 for(const row of rows)for(const key of [row.storageKey,row.convertedKey])if(key)await storage().remove(key).catch(()=>{})
 const shops=await db.shop.findMany({where:{owner:{email:{in:testEmails}}},select:{id:true}})
 await db.$transaction([db.auditLog.deleteMany({where:{entity:'shop',entityId:{in:shops.map(shop=>shop.id)}}}),db.user.deleteMany({where:{email:{in:testEmails},role:'SHOPKEEPER'}})])
}
run().catch(error=>{console.error('FAIL '+(error as Error).message);process.exitCode=1}).finally(async()=>{
 try{await cleanup()}catch{console.error('FAIL Temporary smoke data cleanup');process.exitCode=1}
 await db.$disconnect()
})
