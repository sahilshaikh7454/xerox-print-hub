import {Readable} from 'node:stream'
import {z} from 'zod'
import {db} from './db'
import {stage,staged} from './uploads'
import {changeOrder,createOrder,fileLink,authorizeFile,ownedOrder,track} from './orders'
import {shopAccess} from './access'
import {clientIp,data,json,limited,privateHeaders,Problem} from './http'
import {stream} from './events'
import {slug} from '@/lib/schemas'
import {storage} from './storage'
import {purgeExpiredShopOrders,purgeFile} from './maintenance'

import {queueSelect} from './orders'
export {queueSelect} from './orders'
function fileResponse(body:BodyInit,type:string,disposition:string){
 return new Response(body,{headers:{...privateHeaders,'Content-Type':type,'Content-Disposition':disposition,'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'SAMEORIGIN','Content-Security-Policy':"default-src 'none'; frame-ancestors 'self'"}})
}
export async function documentApi(request:Request,path:string[]){
 const [area,id,action]=path
 const get=request.method==='GET'
 if(area==='upload'){
  await limited('upload-'+request.method,clientIp(request),get?600:90,60)
  if(id)throw new Problem(404,'Route not found.')
  if(get)return json(await staged(request))
  if(request.method==='DELETE')return json(await staged(request,true))
  if(request.method==='POST')return json(await stage(request),201)
 }
 if(area==='orders'&&!id&&request.method==='POST'){
  await limited('new-order',clientIp(request),40,60)
  return json(await createOrder(await data(request),request),201)
 }
 if(area==='orders'&&id){
  if(get)return json(await ownedOrder(id))
  if(request.method==='PATCH')return json(await changeOrder(id,await data(request)))
 }
 if(area==='shop'&&id==='queue'&&get){
  const {shop}=await shopAccess()
  await purgeExpiredShopOrders(shop.id)
  const orders=await db.order.findMany({where:{shopId:shop.id,filesPurgedAt:null},orderBy:{createdAt:'desc'},take:150,select:queueSelect})
  return json(orders)
 }
 if(area==='shop'&&id==='stream'&&get){
  const {shop,user}=await shopAccess()
  return stream(request,{shopId:shop.id,viewer:{id:user.id,sessionVersion:user.sessionVersion}})
 }
 if(area==='track'&&get){
  await limited('tracking',clientIp(request),200,60)
  const order=await track(slug.parse(id),action)
  if(!order)throw new Problem(404,'Tracking link not found.')
  if(path[3])throw new Problem(404,'Route not found.')
  return json(order)
 }
 if(area==='file-link'&&get){
  const mode=z.enum(['preview','download']).parse(new URL(request.url).searchParams.get('mode')||'preview')
  return json({url:await fileLink(id,mode)})
 }
 if(area==='file'&&id){
  if(request.method==='DELETE'){
   const {shop}=await shopAccess()
   const result=await purgeFile(z.uuid().parse(id),shop.id)
   if(!result)throw new Problem(404,'File is unavailable.')
   return json({ok:true,...result})
  }
  if(get){
   const {file,key,mode}=await authorizeFile(id,request)
   const body=Readable.toWeb(await storage().read(key)) as ReadableStream
   if(mode==='preview')return fileResponse(body,file.mime,'inline')
   return fileResponse(body,'application/octet-stream',"attachment; filename*=UTF-8''"+encodeURIComponent(file.originalName).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16)))
  }
 }
 if(area==='print')throw new Problem(410,'Open an individual file to print from your browser.')
 if(area==='poster'&&get)return (await import('./poster')).posterApi(request,id)
}
