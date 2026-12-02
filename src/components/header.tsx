import Link from 'next/link'
import Image from 'next/image'
import brandLogo from '../../public/printhub-logo.png'
import {Controls} from './controls'
import {common,locale} from '@/i18n/config'

export function Brand({preload=false}:{preload?:boolean}={}) {
  return <Link className="brand" href="/" aria-label="Print Hub home"><Image className="brand-image" src={brandLogo} alt="Print Hub" sizes="(max-width: 760px) 144px, 200px" preload={preload}/></Link>
}
export async function Header({simple=false,actions}:{simple?:boolean;actions?:React.ReactNode}) {
  const [t,lang]=await Promise.all([common(),locale()])
  return <header className="top"><div className="shell top-inner"><Brand preload/>
    {!simple&&<nav className="marketing-nav" aria-label="Site"><Link href="/#how">{t('how')}</Link><Link href="/#faq">FAQ</Link></nav>}
    <div className="row header-controls">{actions}<Controls lang={lang}/>{!simple&&<Link href="/login" className="button soft small">{t('signIn')}</Link>}</div>
  </div></header>
}
export async function Footer({customer=false}:{customer?:boolean}={}) {
  const t=await common()
  return <footer className="shell footer"><Brand/><nav className="footer-links" aria-label="Footer"><Link href="/privacy">{t('privacy')}</Link><Link href="/terms">{t('terms')}</Link>{!customer&&<Link href="/login?role=admin">{t('admin')}</Link>}</nav></footer>
}
