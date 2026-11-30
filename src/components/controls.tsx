'use client'
import {Languages} from 'lucide-react'
export function Controls({lang}:{lang:string}) {
  function toggleLocale(){
    document.cookie='print_locale='+(lang==='en'?'hi':'en')+'; Path=/; Max-Age=31536000; SameSite=Lax'
    window.location.reload()
  }
  return <button className="button soft small language" aria-label={lang==='en'?'Switch to Hindi':'Switch to English'} onClick={toggleLocale}><Languages size={18}/><span>{lang==='en'?'हिन्दी':'English'}</span></button>
}
