'use client'
import {useState,type FormEvent} from 'react'
import {useRouter} from 'next/navigation'
import {api} from '@/lib/api-client'
import {profile,types} from '@/lib/schemas'
import type {z} from 'zod'
export type SettingsValue=z.infer<typeof profile>
export function SettingsForm({initial,hi,logo}:{initial:SettingsValue;hi:boolean;logo:boolean}){
 const router=useRouter(),t=(en:string,hindi:string)=>hi?hindi:en
 const [value,setValue]=useState(initial),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('')
 const [logoPresent,setLogoPresent]=useState(logo)
 const field=(key:'name'|'address'|'phone'|'greeting',label:string)=> <label className="field" key={key}>{label}<input required={key==='name'} value={value[key]} onChange={e=>setValue({...value,[key]:e.target.value})}/></label>
 function setting<K extends keyof SettingsValue['settings']>(key:K,data:SettingsValue['settings'][K]){setValue(old=>({...old,settings:{...old.settings,[key]:data}}))}
 async function perform(action:()=>Promise<void>,success:string){
  setBusy(true);setMessage('');setError('')
  try{await action();setMessage(success);router.refresh()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();await perform(async()=>{const parsed=profile.safeParse(value);if(!parsed.success)throw new Error(parsed.error.issues[0].message);await api('/api/shop/profile',parsed.data)},t('Settings saved.','सेटिंग्स सहेजी गईं।'))
 }
 return <><form className="stack" onSubmit={save}>
  <section className="card stack"><h2>{t('Shop profile','दुकान प्रोफ़ाइल')}</h2><div className="two">{field('name',t('Shop name','दुकान का नाम'))}{field('phone',t('Shop phone','दुकान का फ़ोन'))}{field('address',t('Address','पता'))}{field('greeting',t('Greeting','स्वागत संदेश'))}</div>
  <div className="two">{(['from','to'] as const).map((key,index)=><label key={key} className="field">{index?t('Closing time (IST)','बंद होने का समय (IST)'):t('Opening time (IST)','खुलने का समय (IST)')}<input type="time" value={value.settings.timings[key]} onChange={e=>setting('timings',{...value.settings.timings,[key]:e.target.value})}/></label>)}</div></section>
  <section className="card stack"><h2>{t('Uploads and privacy','अपलोड और गोपनीयता')}</h2><div className="two"><label className="field">{t('Max file size (MB)','अधिकतम फ़ाइल आकार (MB)')}<input type="number" min={1} max={100} value={value.settings.maxFileMb||''} onChange={e=>setting('maxFileMb',e.target.valueAsNumber)} required/></label><label className="field">{t('Delete files after upload (hours)','अपलोड के कितने घंटे बाद फ़ाइलें मिटाएँ')}<input type="number" min={1} max={168} value={value.settings.retention||''} onChange={e=>setting('retention',e.target.valueAsNumber)} required/></label></div>
  <div className="row wrap">{types.map(type=><label className="check" key={type}><input type="checkbox" checked={value.settings.allowed.includes(type)} onChange={e=>setting('allowed',e.target.checked?[...value.settings.allowed,type]:value.settings.allowed.filter(a=>a!==type))}/>{type.toUpperCase()}</label>)}</div>
  </section>
  <button className="button primary" disabled={busy}>{t('Save settings','सेटिंग्स सहेजें')}</button>
 </form>
 <section className="card stack"><h2>{t('Logo','लोगो')}</h2><form className="row wrap inline-form" onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);void perform(async()=>{const response=await fetch('/api/shop/logo',{method:'POST',body:form});if(!response.ok)throw Error((await response.json()).error);setLogoPresent(true)},t('Logo saved.','लोगो सहेजा गया।'))}}><label className="field">{t('Choose a JPG, PNG or WebP','JPG, PNG या WebP चुनें')}<input type="file" name="file" accept="image/jpeg,image/png,image/webp" required/></label><button className="button soft" disabled={busy}>{t('Upload logo','लोगो अपलोड करें')}</button>{logoPresent&&<button type="button" className="button soft" disabled={busy} onClick={()=>void perform(async()=>{await api('/api/shop/logo-remove',{});setLogoPresent(false)},t('Logo removed.','लोगो हटा दिया गया।'))}>{t('Remove logo','लोगो हटाएँ')}</button>}</form></section>
 <section className="card stack"><h2>{t('Account','खाता')}</h2><form className="stack" onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const values=Object.fromEntries(new FormData(form));void perform(async()=>{await api('/api/password',values);form.reset();location.replace('/login')},t('Password changed.','पासवर्ड बदला गया।'))}}><div className="two"><label className="field">{t('Current password','मौजूदा पासवर्ड')}<input type="password" name="current" autoComplete="current-password" required/></label><label className="field">{t('New password','नया पासवर्ड')}<input type="password" name="password" autoComplete="new-password" minLength={10} maxLength={64} required/></label></div><button className="button soft" disabled={busy}>{t('Change password','पासवर्ड बदलें')}</button></form>
 <button className="button danger" disabled={busy} onClick={()=>{if(window.confirm(t('Send a deletion request to the administrator?','व्यवस्थापक को खाता मिटाने का अनुरोध भेजें?')))void perform(async()=>{await api('/api/shop/delete-request',{confirmation:'DELETE'})},t('Account deletion requested.','खाता मिटाने का अनुरोध भेजा गया।'))}}>{t('Request account deletion','खाता मिटाने का अनुरोध')}</button></section>
 {(error||message)&&<div className={'notice floating '+(error?'error':'ok')} role={error?'alert':'status'} onClick={()=>{setError('');setMessage('')}}>{error||message}</div>}</>
}
