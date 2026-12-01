import type {Metadata} from 'next'
import {locale} from '@/i18n/config'
import './globals.css'
import './work.css'
import './light-ui.css'
import './professional.css'
const metadata:Metadata={
  title:{default:'Print Hub | Scan, send and print',template:'%s | Print Hub'},
  description:'Give your print shop a QR code, a customer upload link and a live print queue.',
  openGraph:{title:'Print Hub',description:'From your customer’s phone to your print queue.',images:[{url:'/printhub-logo.png',width:1774,height:887,alt:'Print Hub'}]},
}
export async function generateMetadata():Promise<Metadata>{
 const origin=process.env.APP_URL||(process.env.DOMAIN?'https://'+process.env.DOMAIN:'http://localhost:3000')
 return {...metadata,metadataBase:new URL(origin)}
}
export default async function RootLayout({children}:{children:React.ReactNode}) {
  const lang=await locale()
  return <html lang={lang} data-theme="light"><body>{children}</body></html>
}
