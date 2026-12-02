import NextAuth,{CredentialsSignin} from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import Google from 'next-auth/providers/google'
import {z} from 'zod'
import {env} from '@/lib/env'
import {db} from '@/server/db'
import {attemptLogin,consumeToken} from '@/server/account'
import {clientIp,limited,Problem} from '@/server/http'
import {platform,shopStatus} from '@/server/platform'
import type {Role} from '@prisma/client'

declare module 'next-auth' {
 interface Session { user: {id:string;name?:string|null;email?:string|null;role:Role;version:number} }
 interface User {role?:Role;version?:number}
}
class LoginProblem extends CredentialsSignin {
 code='invalid'
 constructor(code:string){super();this.code=code}
}

const SESSION_MAX_AGE=60*60*24*90
export const {handlers,auth,signIn,signOut}=NextAuth(()=>{
 const e=env(), google=Boolean(e.GOOGLE_CLIENT_ID&&e.GOOGLE_CLIENT_SECRET)
 return {
  trustHost:true, secret:e.AUTH_SECRET,useSecureCookies:new URL(e.APP_URL).protocol==='https:',
  pages:{signIn:'/login',error:'/login'},session:{strategy:'jwt',maxAge:SESSION_MAX_AGE,updateAge:60*60*24},
  providers:[
   Credentials({credentials:{identity:{},password:{},role:{},smokeToken:{}},async authorize(input,request){
    try{
     await limited('auth-credentials',clientIp(request),60,60)
     if(input.smokeToken){
      const token=z.string().regex(/^[\w-]{43}$/).parse(input.smokeToken)
      const id=await consumeToken(token,'smoke',async(tx,userId)=>{
       if(!await tx.user.findFirst({where:{id:userId,role:'SUPER_ADMIN',disabled:false}})) throw new Problem(401,'Invalid smoke token.')
      })
      const user=await db.user.findUniqueOrThrow({where:{id}})
      return {id:user.id,name:user.name,email:user.email,role:user.role,version:user.sessionVersion}
     }
     const value=z.object({identity:z.string().trim().toLowerCase().min(1).max(254),password:z.string().min(1).max(128),role:z.enum(['shopkeeper','admin'])}).parse(input)
     const user=await attemptLogin(value.identity,value.password,value.role)
     return {id:user.id,name:user.name,email:user.email,role:user.role,version:user.sessionVersion}
    }catch(error){
     const code=error instanceof Problem?String(error.status):'invalid'
     throw new LoginProblem(code)
    }
   }}),
   ...(google?[Google({clientId:e.GOOGLE_CLIENT_ID,clientSecret:e.GOOGLE_CLIENT_SECRET})]:[]),
  ],
  callbacks:{
   async signIn({account,profile}){
    if(account?.provider!=='google')return true
    if(!profile?.email || profile.email_verified!==true)return false
    const email=profile.email.toLowerCase()
    const user=await db.user.findUnique({where:{googleId:account.providerAccountId},include:{shop:true}})
    if(user) return user.role==='SHOPKEEPER'&&!user.disabled&&user.googleId===account.providerAccountId&&(!user.shop||!['INACTIVE','SUSPENDED'].includes(shopStatus(user.shop)))
    const config=await platform()
    if(!config.signupOpen||config.maintenance)return false
    const inserted=await db.user.createMany({skipDuplicates:true,data:{name:(profile.name??email.split('@')[0]).slice(0,80),email,googleId:account.providerAccountId,emailVerifiedAt:new Date()}})
    if(inserted.count)return true
    const existing=await db.user.findUnique({where:{googleId:account.providerAccountId},include:{shop:true}})
    return Boolean(existing && existing.role==='SHOPKEEPER' && !existing.disabled && (!existing.shop||!['INACTIVE','SUSPENDED'].includes(shopStatus(existing.shop))))
   },
   async jwt({token,user,account}){
    if(account?.provider==='google') {
     const local=await db.user.findUnique({where:{googleId:account.providerAccountId}})
     if(!local)return null
     return {...token,sub:local.id,role:local.role,version:local.sessionVersion,checkedAt:Date.now()}
    }
    if(user)return {...token,sub:user.id,role:user.role,version:user.version,checkedAt:Date.now()}
    if(token.sub&&Date.now()-Number(token.checkedAt??0)>3600_000){
     const current=await db.user.findUnique({where:{id:token.sub},select:{disabled:true,role:true,sessionVersion:true,shop:{select:{status:true,validUntil:true,deletedAt:true}}}})
     if(!current||current.disabled||current.sessionVersion!==Number(token.version))return null
     if(current.role==='SHOPKEEPER'&&current.shop&&['INACTIVE','SUSPENDED'].includes(shopStatus(current.shop)))return null
     return {...token,checkedAt:Date.now()}
    }
    return token
   },
   session({session,token}){
    session.user.id=String(token.sub)
    session.user.role=token.role as Role
    session.user.version=Number(token.version)
    return session
   }
  }
 }
})
