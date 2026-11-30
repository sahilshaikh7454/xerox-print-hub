import {notFound} from 'next/navigation'
import {z} from 'zod'
import {shopAccess} from '@/server/access'
import {db} from '@/server/db'
import {previewable} from '@/server/orders'
import {FilePrinter} from '@/components/file-printer'
export default async function PrintFile({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{print?:string}>}){
 const {shop}=await shopAccess(),{id}=await params
 if(!z.uuid().safeParse(id).success)notFound()
 const file=await db.upload.findFirst({where:{id,shopId:shop.id,storageKey:{not:null},order:{filesPurgedAt:null}},select:{originalName:true,mime:true}})
 if(!file||!previewable(file.mime))notFound()
 return <FilePrinter id={id} name={file.originalName} mime={file.mime} automatic={(await searchParams).print==='1'}/>
}
