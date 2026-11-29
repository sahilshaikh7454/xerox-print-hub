import {notFound} from 'next/navigation'
import type {Metadata} from 'next'
import {Header,Footer} from '@/components/header'
import {Tracking} from '@/components/tracking'
import {track} from '@/server/orders'
import {locale} from '@/i18n/config'
import {slug as slugSchema} from '@/lib/schemas'
export const metadata:Metadata={title:'Track order',robots:{index:false,follow:false},referrer:'no-referrer'}
export default async function TrackPage({params,searchParams}:{params:Promise<{slug:string;token:string}>;searchParams:Promise<{sent?:string}>}){
 const [{slug,token},{sent},lang]=await Promise.all([params,searchParams,locale()])
 if(!slugSchema.safeParse(slug).success)notFound()
 const order=await track(slug,token)
 if(!order)notFound()
 return <><Header simple/><main className="shell page"><Tracking initial={{...order,paidAt:order.paidAt?.toISOString()??null}} slug={slug} token={token} hi={lang==='hi'} sent={sent==='1'}/></main><Footer/></>
}
