import {accountApi} from '@/server/api-account'
import {shopApi} from '@/server/shop'
import {documentApi} from '@/server/api-documents'
import {adminApi} from '@/server/admin'
import {healthApi} from '@/server/health'
import {exportHistory} from '@/server/history'
import {filters} from '@/lib/query'
import {checkOrigin,errorResponse,json,privateHeaders} from '@/server/http'
async function handler(request:Request,{params}:{params:Promise<{path:string[]}>}){
 try{
  const {path}=await params
  if(request.method!=='GET'&&path[0]!=='cron')checkOrigin(request)
  if(request.method==='GET'&&path[0]==='history') {
   const csv=await exportHistory(filters.parse(Object.fromEntries(new URL(request.url).searchParams)))
   return new Response(csv,{headers:{...privateHeaders,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="order-history.csv"'}})
  }
  return await healthApi(request,path) ?? await accountApi(request,path) ?? await shopApi(request,path) ?? await documentApi(request,path) ?? await adminApi(request,path) ?? json({error:'This route does not exist.'},404)
 }catch(error){return errorResponse(error)}
}
export {handler as GET,handler as POST,handler as PATCH,handler as DELETE}
