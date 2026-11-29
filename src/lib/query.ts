import {z} from 'zod'
export const pageSize=30
export const filters=z.object({
 q:z.string().trim().max(120).catch('').default(''),
 page:z.coerce.number().int().min(1).max(10000).catch(1).default(1),
 status:z.string().max(30).catch('').default(''),
 payment:z.enum(['paid','unpaid','']).catch('').default(''),
 from:z.iso.date().or(z.literal('')).catch('').default(''),
 to:z.iso.date().or(z.literal('')).catch('').default(''),
 sort:z.enum(['new','old','name']).catch('new').default('new'),
 deleted:z.enum(['yes','']).catch('').default(''),
})
export const dateStart=(value:string)=>new Date(value+'T00:00:00+05:30')
export const dateEnd=(value:string)=>new Date(dateStart(value).getTime()+86400000)
export const dateLabel=(date:Date|string)=>new Date(date).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})
export function pager(path:string,query:Record<string,string|number>,page:number){
 return path+'?'+new URLSearchParams(Object.entries({...query,page}).filter(([,value])=>Boolean(value)).map(([key,value])=>[key,String(value)]))
}
