import Link from 'next/link'
import {notFound} from 'next/navigation'
import type {Metadata} from 'next'
import {Header,Footer} from '@/components/header'
import {track} from '@/server/orders'
import {slug as slugSchema} from '@/lib/schemas'
export const metadata:Metadata={title:'Files received',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function Receipt({params}:{params:Promise<{slug:string;token:string}>}){
 const {slug,token}=await params
 if(!slugSchema.safeParse(slug).success)notFound()
 const receipt=await track(slug,token)
 if(!receipt)notFound()
 return <><Header simple/><main className="shell page"><section className="card narrow stack sent-receipt"><h1>Files received</h1><p>{receipt.shop.name} received {receipt._count.files} file(s).</p><strong className="mono">{receipt.code}</strong><Link className="button primary" href={'/'+slug}>Send more files</Link></section></main><Footer customer/></>
}
