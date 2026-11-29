import {Prisma} from '@prisma/client'
import {z} from 'zod'
import bcrypt from 'bcryptjs'
import {db} from './db'
import {adminAccess} from './access'
import {clientIp,Problem,data,json} from './http'
import {accountLink,mailEnabled,sendMail} from './account'
import {lookupId} from './orders'
import {email,password,platformInput,shopStatuses,slug,text} from '@/lib/schemas'
import {slugAvailable} from './platform'
import {shopWakeup} from './events'
type Actor={id:string;ip:string}
type Json=Prisma.InputJsonValue
export async function audit(tx:Prisma.TransactionClient,actor:Actor,action:string,entity:string,entityId?:string,before?:Json,after?:Json){
 await tx.auditLog.create({data:{actorId:actor.id,ip:actor.ip,action,entity,entityId,before,after}})
}
const shopAction=z.discriminatedUnion('action',[
 z.object({action:z.literal('status'),status:z.enum(shopStatuses),reason:z.string().trim().max(300).default('')}),
 z.object({action:z.literal('expiry'),date:z.iso.date().or(z.literal(''))}),
 z.object({action:z.literal('slug'),slug}),
 z.object({action:z.literal('note'),text:text(1000)}),
 z.object({action:z.literal('reset'),send:z.boolean().default(false)}),
 z.object({action:z.enum(['delete','restore','logout','view'])}),
])
export async function mutateShop(actor:Actor,id:string,input:z.infer<typeof shopAction>){
 if(input.action==='reset'){
  const shop=await db.shop.findUnique({where:{id:lookupId.parse(id)},include:{owner:{select:{email:true}}}})
  if(!shop)throw new Problem(404,'Shop not found.')
  if(input.send&&!mailEnabled())throw new Problem(503,'SMTP is unavailable. Generate a manual reset link.')
  const url=await accountLink(shop.ownerId,'reset')
  await audit(db,actor,input.send?'send_reset':'generate_reset','shop',id)
  if(input.send){await sendMail(shop.owner.email,'Reset your Print Hub password',url);return {ok:true,sent:true}}
  return {ok:true,url}
 }
 return db.$transaction(async tx=>{
  await tx.$executeRaw`SELECT 1 FROM "Shop" WHERE id=${lookupId.parse(id)} FOR UPDATE`
  const shop=await tx.shop.findUnique({where:{id}})
  if(!shop)throw new Problem(404,'Shop not found.')
  if(input.action==='note'){
   await tx.shopNote.create({data:{shopId:id,author:actor.id,text:input.text}})
   await audit(tx,actor,'add_note','shop',id)
   return {ok:true}
  }
  if(input.action==='view'){await audit(tx,actor,'view_read_only','shop',id);return {ok:true}}
  if(input.action==='logout'){
   await tx.user.update({where:{id:shop.ownerId},data:{sessionVersion:{increment:1}}})
   await shopWakeup(tx,id);await audit(tx,actor,'force_logout','shop',id)
   return {ok:true}
  }
  let change:Prisma.ShopUpdateInput
  if(input.action==='status'){
   if(shop.deletedAt)throw new Problem(409,'Restore this shop before changing its status.')
   if(input.status==='ACTIVE'&&shop.validUntil&&shop.validUntil<=new Date())throw new Problem(409,'Set a future expiry or clear the expired date first.')
   if(input.status==='SUSPENDED'&&!input.reason)throw new Problem(400,'Enter a reason for the shopkeeper.')
   change={status:input.status,statusReason:input.reason||null}
  }else if(input.action==='expiry'){
   const expiry=input.date?new Date(input.date+'T23:59:59.999+05:30'):null
   change={validUntil:expiry,...(expiry&&expiry<=new Date()?{status:'INACTIVE',statusReason:'Access expired.'}:{})}
  }else if(input.action==='slug'){
   if(input.slug!==shop.slug&&!await slugAvailable(input.slug))throw new Problem(409,'That link is already taken or reserved.')
   change={slug:input.slug}
  }else if(input.action==='delete')change={deletedAt:new Date(),status:'INACTIVE',statusReason:'Shop account deleted.'}
  else change={deletedAt:null,status:'INACTIVE',statusReason:'Shop restored and waiting for activation.'}
  const updated=await tx.shop.update({where:{id},data:change})
  if(updated.status!==shop.status||updated.deletedAt?.getTime()!==shop.deletedAt?.getTime()){
   await tx.user.update({where:{id:shop.ownerId},data:{sessionVersion:{increment:1}}})
  }
  await shopWakeup(tx,id)
  const summary=(row:typeof updated)=>({status:row.status,statusReason:row.statusReason,slug:row.slug,validUntil:row.validUntil?.toISOString()??null,deletedAt:row.deletedAt?.toISOString()??null})
  await audit(tx,actor,input.action,'shop',id,summary(shop),summary(updated))
  return {ok:true}
 })
}
export async function adminApi(request:Request,path:string[]){
 const [area,resource,id]=path
 if(area!=='admin'||request.method!=='POST'||resource==='backup')return
 const admin=await adminAccess(),actor={id:admin.id,ip:clientIp(request)},input=await data(request)
 if(resource==='shops'&&id==='bulk'){
  const value=z.object({ids:z.array(lookupId).min(1).max(30),status:z.enum(shopStatuses),reason:z.string().trim().max(300).default('')}).parse(input)
  let updated=0,failed=0
  for(const shop of new Set(value.ids)){
   try{await mutateShop(actor,shop,{action:'status',status:value.status,reason:value.reason});updated++}catch{failed++}
  }
  return json({ok:true,updated,failed})
 }
 if(resource==='shops'&&id) return json(await mutateShop(actor,id,shopAction.parse(input)))
 if(resource==='settings'){
  const value=platformInput.parse(input)
  if(value.verifyEmail&&!mailEnabled()&&process.env.NODE_ENV!=='development')throw new Problem(409,'Configure SMTP before requiring email verification.')
  await db.$transaction(async tx=>{
   const before=await tx.platformSetting.findUnique({where:{key:'platform'}})
   await tx.platformSetting.upsert({where:{key:'platform'},create:{key:'platform',value},update:{value}})
   await audit(tx,actor,'update','settings','platform',before?.value as Json|undefined,value)
  })
  return json({ok:true})
 }
 if(resource==='announcements'){
  if(id){
   await db.$transaction(async tx=>{
    const prior=await tx.announcement.findUnique({where:{id:lookupId.parse(id)}})
    if(!prior)throw new Problem(404,'Announcement not found.')
    await tx.announcement.delete({where:{id}})
    await audit(tx,actor,'delete','announcement',id,{message:prior.message,shopIds:prior.shopIds})
   })
  }else{
   const value=z.object({message:text(500),shopIds:z.array(lookupId).max(150)}).parse(input),ids=[...new Set(value.shopIds)]
   if(ids.length!==await db.shop.count({where:{id:{in:ids},deletedAt:null}}))throw new Problem(400,'One or more shops are unavailable.')
   await db.$transaction(async tx=>{
    const announcement=await tx.announcement.create({data:{message:value.message,shopIds:ids}})
    await audit(tx,actor,'create','announcement',announcement.id,undefined,{message:value.message,shopIds:ids})
   })
  }
  return json({ok:true})
 }
 if(resource==='admins'&&id){
  const value=z.object({disabled:z.boolean()}).parse(input)
  if(id===actor.id)throw new Problem(400,'You cannot disable your own administrator account.')
  await db.$transaction(async tx=>{
   const user=await tx.user.findFirst({where:{id:lookupId.parse(id),role:'SUPER_ADMIN'}})
   if(!user)throw new Problem(404,'Administrator not found.')
   await tx.user.update({where:{id},data:{disabled:value.disabled,sessionVersion:{increment:1}}})
   await audit(tx,actor,value.disabled?'disable':'enable','admin',id,{disabled:user.disabled},value)
  })
  return json({ok:true})
 }
 if(resource==='admins'){
  const value=z.object({name:text(80),email,password}).parse(input),passwordHash=await bcrypt.hash(value.password,12)
  await db.$transaction(async tx=>{
   const user=await tx.user.create({data:{name:value.name,email:value.email,passwordHash,role:'SUPER_ADMIN',emailVerifiedAt:new Date()}})
   await audit(tx,actor,'create','admin',user.id,undefined,{name:user.name,email:user.email})
  })
  return json({ok:true},201)
 }
 if(resource==='password'){
  const value=z.object({current:z.string().min(1).max(72),password}).parse(input)
  if(!admin.passwordHash||!await bcrypt.compare(value.current,admin.passwordHash))throw new Problem(401,'The current password is incorrect.')
  const passwordHash=await bcrypt.hash(value.password,12)
  await db.$transaction(async tx=>{
   if(!(await tx.user.updateMany({where:{id:admin.id,sessionVersion:admin.sessionVersion},data:{passwordHash,sessionVersion:{increment:1}}})).count)throw new Problem(409,'Sign in again and retry.')
   await audit(tx,actor,'change_password','admin',admin.id)
  })
  return json({ok:true})
 }
}
