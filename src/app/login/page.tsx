import type {Metadata} from 'next'
import {redirect} from 'next/navigation'
import {Header,Footer} from '@/components/header'
import {LoginForm} from '@/components/login-form'
import {PrintArt} from '@/components/print-art'
import {locale,copy} from '@/i18n/config'
import {env} from '@/lib/env'
import {mailEnabled} from '@/server/account'
import {principal} from '@/server/access'
import {platform,shopStatus} from '@/server/platform'
export const metadata:Metadata={title:'Sign in',robots:{index:false,follow:false}}
export default async function Login({searchParams}:{searchParams:Promise<{role?:string;mode?:string;error?:string}>}){
 const [q,user,config,l]=await Promise.all([searchParams,principal(),platform(),locale()])
 const admin=q.role==='admin',e=env()
 if(user?.role===(admin?'SUPER_ADMIN':'SHOPKEEPER')&&(!user.shop||['PENDING','ACTIVE'].includes(shopStatus(user.shop))))redirect(admin?'/admin':'/dashboard')
 return <><Header simple/><main className="shell page auth-grid"><aside><PrintArt hi={l==='hi'}/><h2>{copy(l,'Your counter, connected.','आपका काउंटर, जुड़ा हुआ।')}</h2></aside><LoginForm admin={admin} open={config.signupOpen&&!config.maintenance} google={Boolean(e.GOOGLE_CLIENT_ID&&e.GOOGLE_CLIENT_SECRET)} initial={q.mode==='signup'} mail={mailEnabled()||process.env.NODE_ENV==='development'} domain={new URL(e.APP_URL).host} hi={l==='hi'} oauthError={Boolean(q.error)} support={[config.supportEmail,config.supportPhone,config.supportWhatsapp].filter(Boolean).join(' · ')}/></main><Footer/></>
}
