import type {Metadata} from 'next'
import {FileUp,FolderOpen,Link2,ShieldCheck} from 'lucide-react'
import {redirect} from 'next/navigation'
import {Header,Footer} from '@/components/header'
import {LoginForm} from '@/components/login-form'
import {locale} from '@/i18n/config'
import {env} from '@/lib/env'
import {mailEnabled} from '@/server/account'
import {principal} from '@/server/access'
import {platform,shopStatus} from '@/server/platform'
export const metadata:Metadata={title:'Sign in',robots:{index:false,follow:false}}
export default async function Login({searchParams}:{searchParams:Promise<{role?:string;mode?:string;error?:string}>}){
 const [q,user,config,l]=await Promise.all([searchParams,principal(),platform(),locale()])
 const t=(en:string,hi:string)=>l==='hi'?hi:en
 const admin=q.role==='admin',e=env()
 if(user?.role===(admin?'SUPER_ADMIN':'SHOPKEEPER')&&(!user.shop||['PENDING','ACTIVE'].includes(shopStatus(user.shop))))redirect(admin?'/admin':'/dashboard')
 return <><Header simple/><main className="shell page simple-auth"><aside className="auth-story"><span className="story-kicker">PRINT HUB / {admin?'ADMIN':'WORKSPACE'}</span><h2>{admin?t('A clear view of every shop.','हर दुकान की जानकारी, एक जगह।'):t('Your counter. One simple inbox.','आपका काउंटर। एक आसान इनबॉक्स।')}</h2><p>{admin?t('Manage shop access and keep your platform organised.','दुकानों की पहुँच और प्लेटफ़ॉर्म को व्यवस्थित रखें।'):t('Less back-and-forth. More time for your customers.','फ़ाइलें लेने में कम समय। ग्राहकों के लिए ज़्यादा समय।')}</p><div className="auth-story-steps"><div><Link2 size={21}/><span>{admin?t('Manage shop access','दुकानों की पहुँच सँभालें'):t('One link for every customer','हर ग्राहक के लिए एक लिंक')}</span></div><div><FileUp size={21}/><span>{admin?t('Review upload activity','अपलोड गतिविधि देखें'):t('Documents and photos, together','दस्तावेज़ और फ़ोटो, एक साथ')}</span></div><div><FolderOpen size={21}/><span>{admin?t('Keep shops organised','दुकानें व्यवस्थित रखें'):t('Open files right at your counter','काउंटर पर सीधे फ़ाइलें खोलें')}</span></div></div><small><ShieldCheck size={17}/>{t('Private files. Simple access.','निजी फ़ाइलें। आसान पहुँच।')}</small></aside><LoginForm admin={admin} open={config.signupOpen&&!config.maintenance} google={Boolean(e.GOOGLE_CLIENT_ID&&e.GOOGLE_CLIENT_SECRET)} initial={q.mode==='signup'} mail={mailEnabled()||process.env.NODE_ENV==='development'} domain={new URL(e.APP_URL).host} hi={l==='hi'} oauthError={Boolean(q.error)} support={[config.supportEmail,config.supportPhone,config.supportWhatsapp].filter(Boolean).join(' · ')}/></main><Footer/></>
}
