import {createHash, timingSafeEqual,randomUUID} from 'node:crypto'
import {ZodError} from 'zod'
import {Prisma} from '@prisma/client'
import {env} from '@/lib/env'
import {db,log} from './db'

export class Problem extends Error {
 constructor(readonly status:number,message:string){super(message)}
}
export function hash(value:string){return createHash('sha256').update(value).digest('hex')}
export function match(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
export function clientIp(request:Request) {
 return env().TRUST_PROXY ? (request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown') : 'loopback'
}
export function checkOrigin(request:Request){
 const origin=request.headers.get('origin')
 if(!origin || origin!==new URL(env().APP_URL).origin) throw new Problem(403,'This request came from an untrusted origin.')
}
export function checkSecret(request:Request){return match(request.headers.get('x-cron-secret') || '',env().CRON_SECRET)}
export async function limited(bucket:string,client:string,max:number,seconds:number){
 const slot=Math.floor(Date.now()/1000/seconds)
 const key=hash(bucket+':'+client+':'+slot)
 const expiresAt=new Date((slot+1)*seconds*1000)
 const [row] = await db.$queryRaw<{count:number}[]>`INSERT INTO "RateLimit" ("key","count","expiresAt") VALUES (${key},1,${expiresAt}) ON CONFLICT ("key") DO UPDATE SET "count"="RateLimit"."count"+1 RETURNING "count"`
 if(row.count>max) throw new Problem(429,'Too many requests. Please wait and try again.')
}
export const privateHeaders={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}
export function json(data:unknown,status=200){return Response.json(data,{status,headers:privateHeaders})}
export async function data(request:Request){
 if(!request.headers.get('content-type')?.startsWith('application/json')) throw new Problem(415,'Send JSON for this request.')
 const reader=request.body?.getReader()
 if(!reader) throw new Problem(400,'Missing request body.')
 const parts:Uint8Array[]=[]
 let total=0
 for(;;){const part=await reader.read();if(part.done)break;total+=part.value.byteLength;if(total>65536){await reader.cancel();throw new Problem(413,'This request is too large.')}parts.push(part.value)}
 try{return JSON.parse(Buffer.concat(parts).toString('utf8')) as unknown}catch{throw new Problem(400,'Invalid JSON.')}
}
export function errorResponse(error:unknown) {
 if(error instanceof Problem) return json({error:error.message},error.status)
 if(error instanceof ZodError) return json({error:error.issues[0]?.message||'Check your input.',issues:error.issues.map(issue=>({field:issue.path.join('.'),message:issue.message}))},400)
 if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2002') return json({error:'That value is already in use.'},409)
 const requestId=randomUUID()
 log.error({requestId,errorType:error instanceof Error?error.name:'Unknown'},'Request failed')
 return json({error:'Something went wrong. Try again or share this reference with support: '+requestId},500)
}
