import Link from 'next/link'
import {Header} from '@/components/header'
import {locale,copy} from '@/i18n/config'
export default async function NotFound(){
 const l=await locale()
 return <><Header simple/><main className="shell page"><div className="narrow card stack"><h1>{copy(l,'Page not found','पेज नहीं मिला')}</h1><p>{copy(l,'Check the address or ask the shop for a fresh link.','पता जाँचें या दुकान से नया लिंक माँगें।')}</p><Link className="button primary" href="/">{copy(l,'Go home','होम पर जाएँ')}</Link></div></main></>
}
