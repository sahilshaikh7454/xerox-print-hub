'use client'
export async function api<T=Record<string,unknown>>(path:string,body?:unknown,method=body===undefined?'GET':'POST'):Promise<T>{
 const response=await fetch(path,{method,cache:'no-store',headers:body===undefined?undefined:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)})
 const data=await response.json().catch(()=>({error:'The server is temporarily unavailable.'}))
 if(!response.ok)throw new Error(data.error||'This request failed. Try again.')
 return data as T
}
