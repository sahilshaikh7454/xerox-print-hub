'use client'
import {useState,type FormEvent} from 'react'
import Link from 'next/link'
import {api} from '@/lib/api-client'
export function Recovery({mode,token,hi}:{mode:'forgot'|'reset'|'verify';token:string;hi:boolean}){
 const t=(en:string,hindi:string)=>hi?hindi:en
 const [status,setStatus]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError('')
  const values=Object.fromEntries(new FormData(e.currentTarget))
  try{
   await api('/api/'+(mode==='forgot'?'forgot-password':mode==='reset'?'reset-password':'verify-email'),{...values,token})
   setStatus(mode==='forgot'?t('If the account exists, look for a reset email.','अगर खाता मौजूद है, तो ईमेल देखें।'):t('Done. You can sign in now.','पूरा हुआ। अब लॉगिन करें।'))
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <section className="card narrow stack"><h1>{mode==='forgot'?t('Find your account','अपना खाता ढूँढें'):mode==='reset'?t('Set a new password','नया पासवर्ड सेट करें'):t('Verify your email','ईमेल सत्यापित करें')}</h1>
 {status?<p role="status" className="notice ok">{status}</p>:<form className="stack" onSubmit={submit}>
 {mode==='forgot'&&<label className="field">{t('Email address','ईमेल पता')}<input name="email" type="email" autoComplete="email" required/></label>}
 {mode==='reset'&&<label className="field">{t('New password','नया पासवर्ड')}<input name="password" type="password" minLength={10} maxLength={64} autoComplete="new-password" required/></label>}
 <button className="button primary" disabled={busy||(mode!=='forgot'&&!token)}>{busy?t('Please wait…','कृपया प्रतीक्षा करें…'):mode==='forgot'?t('Send reset link','रीसेट लिंक भेजें'):mode==='reset'?t('Save password','पासवर्ड सहेजें'):t('Verify email','ईमेल सत्यापित करें')}</button>
 </form>}{error&&<p className="notice error" role="alert">{error}</p>}<Link className="link" href="/login">{t('Back to sign in','लॉगिन पर जाएँ')}</Link></section>
}
