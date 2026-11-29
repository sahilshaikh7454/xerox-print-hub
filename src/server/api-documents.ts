import {Readable} from 'node:stream'
import {buffer} from 'node:stream/consumers'
import {z} from 'zod'
import {db} from './db'
import {stage,staged,stagedThumbnail} from './uploads'
import {changeOrder,createOrder,fileLink,authorizeFile,lookupId,ownedOrder,track} from './orders'
import {shopAccess} from './access'
import {clientIp,data,json,limited,privateHeaders,Problem} from './http'
import {stream} from './events'
import {options,slug} from '@/lib/schemas'
import {storage} from './storage'
import {browserPrinter} from '../../worker/converters/pdf'
import {posterApi} from './poster'

export const queueSelect={id:true,code:true,status:true,customerName:true,customerPhone:true,totalPages:true,amount:true,paidAt:true,createdAt:true,_count:{select:{files:true}},files:{take:3,select:{options:true}}} as const
const idSchema=z.uuid()
function fileResponse(body:BodyInit,type:string,disposition:string){
 return new Response(body,{headers:{...privateHeaders,'Content-Type':type,'Content-Disposition':disposition,'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'SAMEORIGIN','Content-Security-Policy':"default-src 'none'; frame-ancestors 'self'"}})
}
let printCount=0
export async function documentApi(request:Request,path:string[]){
 const [area,id,action]=path
 const get=request.method==='GET'
 if(area==='upload'){
  await limited('upload-'+request.method,clientIp(request),get?600:90,60)
  if(get&&id){
   const image=await stagedThumbnail(request,id)
   return new Response(Readable.toWeb(image) as ReadableStream,{headers:{...privateHeaders,'Content-Type':'image/png','Cross-Origin-Resource-Policy':'same-origin'}})
  }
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
  const orders=await db.order.findMany({where:{shopId:shop.id,status:{in:['RECEIVED','PRINTING','READY']}},orderBy:{createdAt:'asc'},take:150,select:queueSelect})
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
  if(path[3]==='stream')return stream(request,{shopId:order.shopId,orderId:order.id})
  return json(order)
 }
 if(area==='file-link'&&get){
  const mode=z.enum(['preview','download']).parse(new URL(request.url).searchParams.get('mode')||'preview')
  return json({url:await fileLink(id,mode)})
 }
 if(area==='file'&&get){
  const {file,key,mode}=await authorizeFile(id,request)
  const body=Readable.toWeb(await storage().read(key)) as ReadableStream
  if(mode==='preview')return fileResponse(body,'application/pdf','inline; filename="preview.pdf"')
  return fileResponse(body,'application/octet-stream',"attachment; filename*=UTF-8''"+encodeURIComponent(file.originalName).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16)))
 }
 if(area==='print'&&get){
  const {shop}=await shopAccess(), fileId=z.optional(idSchema).parse(new URL(request.url).searchParams.get('file')??undefined)
  await limited('print',shop.id,40,60)
  const order=await db.order.findFirst({where:{id:lookupId.parse(id),shopId:shop.id,filesPurgedAt:null},include:{files:{where:{id:fileId},orderBy:{createdAt:'asc'}}}})
  if(!order?.files.length||order.files.some(f=>!f.convertedKey))throw new Problem(404,'Print files are unavailable.')
  if(order.files.reduce((sum,file)=>sum+file.size,0)>90*1024*1024)throw new Problem(413,'Print the files individually for this large order.')
  if(printCount>=2)throw new Problem(503,'Other files are being prepared for printing. Try again in a moment.')
  printCount++
  try{
   const files=[]
   for(const file of order.files)files.push({pdf:await buffer(await storage().read(file.convertedKey!)),options:options.parse(file.options)})
   const bytes=await browserPrinter.render(files).catch(error=>{throw new Problem(422,(error as Error).message)})
   return fileResponse(new Uint8Array(bytes),'application/pdf','inline; filename="'+order.code+'.pdf"')
  }finally{printCount--}
 }
 if(area==='poster'&&get)return posterApi(request,id)
}
