import bcrypt from 'bcryptjs'
import {z} from 'zod'
import {db} from './db'
import {principal,shopAccess} from './access'
import {attemptLogin,consumeToken,onboard,register,requestReset} from './account'
import {clientIp,data,json,limited,Problem} from './http'
import {slugAvailable} from './platform'
import {email,password,slug} from '@/lib/schemas'
const token=z.string().regex(/^[\w-]{43}$/)

export async function accountApi(request:Request,path:string[]){
 const [action,id]=path
 if(request.method==='GET'&&action==='slug'){
  await limited('slug',clientIp(request),60,60)
  const result=slug.safeParse(id)
  return json({available:result.success&&await slugAvailable(result.data)})
 }
 if(request.method!=='POST')return
 if(action==='login-access'){
  await limited('login-access',clientIp(request),12,600)
  const values=z.object({identity:z.string().trim().toLowerCase().min(1).max(254),password:z.string().min(1).max(128)}).parse(await data(request))
  try{await attemptLogin(values.identity,values.password,'shopkeeper')}
  catch(error){if(error instanceof Problem&&error.status===403)return json({message:error.message})}
  return json({message:null})
 }
 const publicActions=['signup','forgot-password','reset-password','verify-email']
 if(publicActions.includes(action)){
  await limited(action,clientIp(request),action==='signup'?12:15,600)
  const input=await data(request)
  if(action==='signup')return json(await register(input),201)
  if(action==='forgot-password'){await requestReset(z.object({email}).parse(input).email);return json({ok:true})}
  if(action==='verify-email'){
   await consumeToken(z.object({token}).parse(input).token,'verify',async(tx,id)=>{await tx.user.update({where:{id},data:{emailVerifiedAt:new Date()}})})
   return json({ok:true})
  }
  const value=z.object({token,password}).parse(input)
  const passwordHash=await bcrypt.hash(value.password,12)
  await consumeToken(value.token,'reset',async(tx,id)=>{
   await tx.user.update({where:{id},data:{passwordHash,sessionVersion:{increment:1},failedLogins:0,lockedUntil:null}})
   await tx.accountToken.deleteMany({where:{userId:id,purpose:'reset'}})
  })
  return json({ok:true})
 }
 if(action==='onboarding'){
  const user=await principal()
  if(!user||user.role!=='SHOPKEEPER'||user.shop)throw new Problem(403,'This account cannot create a shop.')
  return json({slug:(await onboard(user.id,await data(request))).slug},201)
 }
 if(action==='password'){
  const {user}=await shopAccess(false)
  await limited('change-password',user.id,8,600)
  const value=z.object({current:z.string().max(128),password}).parse(await data(request))
  if(!user.passwordHash||!await bcrypt.compare(value.current,user.passwordHash))throw new Problem(401,'The current password is incorrect. Google-only accounts can use password reset.')
  if(!(await db.user.updateMany({where:{id:user.id,sessionVersion:user.sessionVersion},data:{passwordHash:await bcrypt.hash(value.password,12),sessionVersion:{increment:1}}})).count)throw new Problem(409,'The account changed. Sign in again.')
  return json({ok:true})
 }
}
