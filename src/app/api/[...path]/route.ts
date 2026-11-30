import {checkOrigin,errorResponse,json,privateHeaders} from '@/server/http'
async function handler(request:Request,{params}:{params:Promise<{path:string[]}>}){
 try{
  const {path}=await params,area=path[0]
  if(request.method!=='GET'&&area!=='cron')checkOrigin(request)
  if(request.method==='GET'&&area==='history'){
   const [{exportHistory},{filters}]=await Promise.all([import('@/server/history'),import('@/lib/query')])
   return new Response(await exportHistory(filters.parse(Object.fromEntries(new URL(request.url).searchParams))),{headers:{...privateHeaders,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="upload-history.csv"'}})
  }
  let result:Response|undefined
  if(area==='health'||area==='cron'||area==='admin'&&path[1]==='backup')result=await (await import('@/server/health')).healthApi(request,path)
  else if(area==='admin')result=await (await import('@/server/admin')).adminApi(request,path)
  else if(area==='logo'||area==='shop'&&!['queue','stream'].includes(path[1]))result=await (await import('@/server/shop')).shopApi(request,path)
  else if(['upload','orders','shop','track','file-link','file','print','poster'].includes(area))result=await (await import('@/server/api-documents')).documentApi(request,path)
  else result=await (await import('@/server/api-account')).accountApi(request,path)
  return result??json({error:'This route does not exist.'},404)
 }catch(error){return errorResponse(error)}
}
export {handler as GET,handler as POST,handler as PATCH,handler as DELETE}
