import type {Metadata} from 'next'
import localFont from 'next/font/local'
import {cookies} from 'next/headers'
import {locale} from '@/i18n/config'
import './globals.css'
import './work.css'
const headings=localFont({src:'../../node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2',variable:'--heading',display:'swap',weight:'200 800'})
const body=localFont({src:'../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2',variable:'--body',display:'swap',weight:'200 800'})
const mono=localFont({src:'../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',variable:'--mono',display:'swap',weight:'100 800',preload:false})
const hindi=localFont({src:'../../node_modules/@fontsource-variable/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-wght-normal.woff2',variable:'--hindi',display:'swap',weight:'100 900',preload:false})
const metadata:Metadata={
  title:{default:'Xerox Print Hub | Scan, send and print',template:'%s | Xerox Print Hub'},
  description:'Give your print shop a QR code, a customer upload link and a live print queue.',
  openGraph:{title:'Xerox Print Hub',description:'From your customer’s phone to your print queue.'},
}
export async function generateMetadata():Promise<Metadata>{
 const origin=process.env.APP_URL||(process.env.DOMAIN?'https://'+process.env.DOMAIN:'http://localhost:3000')
 return {...metadata,metadataBase:new URL(origin)}
}
export default async function RootLayout({children}:{children:React.ReactNode}) {
  const lang=await locale(), theme=(await cookies()).get('print_theme')?.value
  return <html lang={lang} data-theme={theme==='light'||theme==='dark'?theme:undefined} className={[headings.variable,body.variable,mono.variable,hindi.variable].join(' ')}><body>{children}</body></html>
}
