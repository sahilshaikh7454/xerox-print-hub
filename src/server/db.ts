import {PrismaClient} from '@prisma/client'
import pino from 'pino'
const state=globalThis as typeof globalThis & {prismaPrint?:PrismaClient}
export const db=state.prismaPrint ?? new PrismaClient({datasourceUrl:(()=>{
 if(!process.env.DATABASE_URL)return undefined
 const url=new URL(process.env.DATABASE_URL)
 if(!url.searchParams.has('connection_limit'))url.searchParams.set('connection_limit','5')
 if(!url.searchParams.has('pool_timeout'))url.searchParams.set('pool_timeout','10')
 return url.toString()
})()})
state.prismaPrint=db
export const log=pino({level:process.env.LOG_LEVEL??'info',redact:['password','email','token','headers','filename']})
