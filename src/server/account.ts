import {randomBytes} from 'node:crypto'
import bcrypt from 'bcryptjs'
import nodemailer from 'nodemailer'
import {Prisma} from '@prisma/client'
import {db,log} from './db'
import {Problem,hash} from './http'
import {env} from '@/lib/env'
import {signup,shopInput} from '@/lib/schemas'
import {defaultPrices} from '@/lib/print'
import {platform,slugAvailable,shopStatus} from './platform'

const dummy='$2b$12$C6UzMDM.H6dfI/f/IKcEe.yrVVLbZ.CsUey6Kz7VzjCxj.HAE9b5a'
export function mailEnabled(){const e=env();return Boolean(e.SMTP_HOST&&e.SMTP_FROM)}
export async function sendMail(to:string,subject:string,url:string) {
 const e=env()
 if(!mailEnabled()){
  if(process.env.NODE_ENV==='development') {console.info('[development mail]',subject,url);return}
  throw new Problem(503,'Email delivery is unavailable. Contact support.')
 }
 const smtp=nodemailer.createTransport({host:e.SMTP_HOST,port:e.SMTP_PORT,secure:e.SMTP_PORT===465,requireTLS:e.SMTP_PORT!==465,
  auth:e.SMTP_USER&&e.SMTP_PASS?{user:e.SMTP_USER,pass:e.SMTP_PASS}:undefined,connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000})
 await smtp.sendMail({from:e.SMTP_FROM,to,subject,text:subject+'\n\n'+url+'\n\nIf you did not request this, you can ignore this email.'})
}
export async function issueToken(userId:string,purpose:'reset'|'verify'|'smoke',minutes:number){
 const token=randomBytes(32).toString('base64url')
 await db.accountToken.create({data:{userId,hash:hash(token),purpose,expiresAt:new Date(Date.now()+minutes*60_000)}})
 return token
}
export async function accountLink(userId:string,purpose:'reset'|'verify'){
 const token=await issueToken(userId,purpose,purpose==='reset'?30:1440)
 return new URL((purpose==='reset'?'/reset-password':'/verify-email')+'?token='+token,env().APP_URL).href
}
export async function consumeToken(token:string,purpose:string,callback:(tx:Prisma.TransactionClient,userId:string)=>Promise<void>){
 return db.$transaction(async tx=>{
  const rows=await tx.$queryRaw<{userId:string}[]>`DELETE FROM "AccountToken" WHERE "hash"=${hash(token)} AND "purpose"=${purpose} AND "expiresAt">(NOW() AT TIME ZONE 'UTC') RETURNING "userId"`
  if(!rows.length) throw new Problem(400,'This link is expired or has already been used.')
  await callback(tx,rows[0].userId)
  return rows[0].userId
 })
}
export async function requestReset(address:string) {
 const user=await db.user.findUnique({where:{email:address}})
 if(user&&!user.disabled&&(mailEnabled()||process.env.NODE_ENV==='development')){
  try{await sendMail(user.email,'Reset your Print Hub password',await accountLink(user.id,'reset'))}catch{log.warn('Password reset email delivery failed')}
 }
}
async function newShop(input:ReturnType<typeof shopInput.parse>){
 const settings=await platform()
 if(!settings.signupOpen||settings.maintenance) throw new Problem(403,'Shop signup is currently closed.')
 if(!(await slugAvailable(input.slug))) throw new Problem(409,'That shop link is already taken or reserved.')
 return {name:input.name,slug:input.slug,phone:input.phone,status:settings.autoApprove?'ACTIVE' as const:'PENDING' as const,
 settings:{retention:settings.retention,maxFileMb:settings.maxFileMb,allowed:settings.allowed},prices:{create:defaultPrices}}
}
export async function register(input:unknown){
 const value=signup.parse(input), settings=await platform()
 if(settings.verifyEmail&&!mailEnabled()&&process.env.NODE_ENV!=='development') throw new Problem(503,'Signup email delivery is temporarily unavailable.')
 const shop=await newShop(value)
 const owner=await db.user.create({data:{name:value.fullName,email:value.email,phone:value.phone,passwordHash:await bcrypt.hash(value.password,12),emailVerifiedAt:settings.verifyEmail?null:new Date(),shop:{create:shop}}})
 if(settings.verifyEmail) {
  try{await sendMail(owner.email,'Verify your Print Hub email',await accountLink(owner.id,'verify'))}catch{log.warn('Verification email delivery failed')}
 }
 return {verify:settings.verifyEmail}
}
export async function onboard(ownerId:string,input:unknown){
 return db.shop.create({data:{ownerId,...await newShop(shopInput.parse(input))}})
}
export async function attemptLogin(identity:string,password:string,role:'admin'|'shopkeeper'){
 const user=await db.user.findFirst({where:{role:role==='admin'?'SUPER_ADMIN':'SHOPKEEPER',OR:[{email:identity},...(role==='shopkeeper'?[{shop:{slug:identity}}]:[])]},include:{shop:true}})
 const safeLength=Buffer.byteLength(password)<=72
 const valid=await bcrypt.compare(safeLength?password:'invalid',user?.passwordHash??dummy)
 if(!user||user.disabled) throw new Problem(401,'The sign-in details are incorrect.')
 const now=new Date()
 if(user.lockedUntil && user.lockedUntil>now) throw new Problem(423,'Too many attempts. Try again in 15 minutes.')
 if(!valid||!safeLength||!user.passwordHash) {
  const [row]=await db.$queryRaw<{lockedUntil:Date|null}[]>`UPDATE "User" SET "failedLogins"=CASE WHEN "lockedUntil" IS NOT NULL AND "lockedUntil"<=${now} THEN 1 ELSE "failedLogins"+1 END, "lockedUntil"=CASE WHEN "lockedUntil" IS NOT NULL AND "lockedUntil"<=${now} THEN NULL WHEN "failedLogins"+1>=5 THEN ${now}+interval '15 minutes' ELSE "lockedUntil" END WHERE "id"=${user.id} AND ("lockedUntil" IS NULL OR "lockedUntil"<=${now}) RETURNING "lockedUntil"`
  if(!row||row.lockedUntil)throw new Problem(423,'Too many attempts. Try again in 15 minutes.')
  throw new Problem(401,'The sign-in details are incorrect.')
 }
 const settings=await platform()
 if(user.role==='SHOPKEEPER'){
  if(!user.emailVerifiedAt&&settings.verifyEmail)throw new Problem(403,'Verify your email before signing in.')
  if(user.shop && ['INACTIVE','SUSPENDED'].includes(shopStatus(user.shop))) {
   const contact=[settings.supportEmail,settings.supportPhone,settings.supportWhatsapp].filter(Boolean).join(' · ')
   throw new Problem(403,['Your shop is unavailable.',user.shop.validUntil&&user.shop.validUntil<=now?'Access expired.':user.shop.statusReason,contact?'Contact '+contact:''].filter(Boolean).join(' '))
  }
 }
 const updated=await db.user.updateMany({where:{id:user.id,sessionVersion:user.sessionVersion,disabled:false,OR:[{lockedUntil:null},{lockedUntil:{lte:now}}]},data:{failedLogins:0,lockedUntil:null}})
 if(!updated.count)throw new Problem(423,'Sign-in changed. Please try again.')
 return user
}
