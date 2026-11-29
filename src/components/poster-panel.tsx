'use client'
import {useState} from 'react'
import {Copy,Download,ExternalLink,MessageCircle} from 'lucide-react'
import Image from 'next/image'
export function PosterPanel({slug,url,hi}:{slug:string;url:string;hi:boolean}){
 const [size,setSize]=useState('A4'),[theme,setTheme]=useState('ink'),[message,setMessage]=useState('')
 const address='/api/poster/'+slug+'?size='+size+'&theme='+theme
 const t=(en:string,hindi:string)=>hi?hindi:en
 return <div className="poster-layout"><section className="card poster-preview"><Image unoptimized src={address+'&format=png'} width={350} height={size==='tent'?248:495} alt={t('Printable QR poster','प्रिंट करने योग्य QR पोस्टर')} style={{width:'100%',height:'auto'}}/></section>
 <section className="card stack"><h2>{t('Make it yours','पोस्टर चुनें')}</h2>
 <label className="field">{t('Paper size','कागज़ आकार')}<select value={size} onChange={event=>setSize(event.target.value)}><option>A4</option><option>A5</option><option value="tent">{t('Table tent','टेबल टेंट')}</option></select></label>
 <label className="field">{t('Design','डिज़ाइन')}<select value={theme} onChange={event=>setTheme(event.target.value)}><option value="ink">{t('Paper & ink','कागज़ और स्याही')}</option><option value="cyan">{t('Cyan','सियान')}</option><option value="magenta">{t('Magenta','मैजेंटा')}</option></select></label>
 <div className="row wrap"><a className="button primary" href={address+'&format=pdf'}><Download size={17}/> PDF</a><a className="button soft" download={slug+'.png'} href={address+'&format=png'}><Download size={17}/> PNG</a></div>
 <label className="field">{t('Customer link','ग्राहक लिंक')}<input readOnly value={url} onFocus={e=>e.currentTarget.select()}/></label>
 <div className="row wrap"><button className="button soft" onClick={async()=>{try{await navigator.clipboard.writeText(url);setMessage(t('Link copied','लिंक कॉपी हुआ'))}catch{setMessage(t('Select and copy the link above.','ऊपर का लिंक चुनकर कॉपी करें।'))}}}><Copy size={17}/>{t('Copy','कॉपी')}</button><a className="button soft" href={'https://wa.me/?text='+encodeURIComponent(url)} target="_blank" rel="noreferrer"><MessageCircle size={17}/>WhatsApp</a><a href={url} className="button soft" target="_blank" rel="noreferrer" aria-label={t('Open shop link','दुकान लिंक खोलें')}><ExternalLink size={17}/></a></div><span aria-live="polite">{message}</span>
 </section></div>
}
