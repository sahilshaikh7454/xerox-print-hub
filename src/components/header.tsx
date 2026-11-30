import Link from 'next/link'
import {Layers3} from 'lucide-react'
import {Controls} from './controls'
import {common,locale} from '@/i18n/config'

export function Brand() {
  return <Link className="brand" href="/" aria-label="Print Hub home"><span aria-hidden="true"><Layers3 size={23} strokeWidth={2.4}/></span><span className="brand-hub">Print Hub</span></Link>
}
export async function Header({simple=false}:{simple?:boolean}) {
  const [t,lang]=await Promise.all([common(),locale()])
  return <header className="top"><div className="shell top-inner"><Brand/>
    {!simple&&<nav className="marketing-nav" aria-label="Site"><Link href="/#how">{t('how')}</Link><Link href="/#faq">FAQ</Link></nav>}
    <div className="row header-controls"><Controls lang={lang}/>{!simple&&<Link href="/login" className="button soft small">{t('signIn')}</Link>}</div>
  </div></header>
}
export async function Footer({customer=false}:{customer?:boolean}={}) {
  const t=await common()
  return <footer className="shell footer"><Brand/><nav className="footer-links" aria-label="Footer"><Link href="/privacy">{t('privacy')}</Link><Link href="/terms">{t('terms')}</Link>{!customer&&<Link href="/login?role=admin">{t('admin')}</Link>}</nav></footer>
}
