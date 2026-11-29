'use client'
import {Languages,Moon,Sun} from 'lucide-react'
import {useSyncExternalStore} from 'react'
function subscribe(update:()=>void) {
  window.addEventListener('print-theme',update)
  return ()=>window.removeEventListener('print-theme',update)
}
export function Controls({lang}:{lang:string}) {
  const dark=useSyncExternalStore(subscribe,()=>document.documentElement.dataset.theme==='dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches),()=>false)
  function toggleTheme(){
    const next=dark?'light':'dark'
    document.documentElement.dataset.theme=next
    document.cookie='print_theme='+next+'; Path=/; Max-Age=31536000; SameSite=Lax'
    window.dispatchEvent(new Event('print-theme'))
  }
  function toggleLocale(){
    document.cookie='print_locale='+(lang==='en'?'hi':'en')+'; Path=/; Max-Age=31536000; SameSite=Lax'
    window.location.reload()
  }
  return <><button className="icon-button" aria-label={dark?'Use light theme':'Use dark theme'} onClick={toggleTheme}>{dark?<Sun size={18}/>:<Moon size={18}/>}</button><button className="icon-button language" aria-label={lang==='en'?'Switch to Hindi':'Switch to English'} onClick={toggleLocale}><Languages size={18}/><span>{lang==='en'?'हिं':'EN'}</span></button></>
}
