'use client'
import {useEffect,useState,type FormEvent} from 'react'
import {signIn} from 'next-auth/react'
import {Eye,EyeOff,Check,Link2,Printer} from 'lucide-react'
import Link from 'next/link'
import {api} from '@/lib/api-client'
import {slug as slugSchema,signup} from '@/lib/schemas'

type Props={admin?:boolean;open?:boolean;google?:boolean;mail?:boolean;initial?:boolean;onboard?:boolean;domain:string;hi:boolean;oauthError?:boolean;support?:string}
export function LoginForm({admin=false,open=true,google=false,mail=false,initial=false,onboard=false,domain,hi,oauthError=false,support=''}:Props){
 const t=(en:string,hindi:string)=>hi?hindi:en
 const [creating,setCreating]=useState(initial&&!admin&&open || onboard),[show,setShow]=useState(false),[slug,setSlug]=useState(''),[pass,setPass]=useState(''),[check,setCheck]=useState(''),[error,setError]=useState(oauthError?'Google sign-in could not be completed. Check your account or contact support.':''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 useEffect(()=>{
  if(!creating||!slugSchema.safeParse(slug).success)return
  const controller=new AbortController()
  const timeout=setTimeout(async()=>{
   try{
    const response=await fetch('/api/slug/'+slug,{signal:controller.signal})
    if(response.ok) setCheck((await response.json()).available?'available':'unavailable')
   }catch{}
  },330)
  return()=>{clearTimeout(timeout);controller.abort()}
 },[slug,creating])
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  const values=Object.fromEntries(new FormData(event.currentTarget))
  setError('');setMessage('');setBusy(true)
  try{
   if(onboard){await api('/api/onboarding',values);window.location.replace('/dashboard');return}
   if(creating){
    const parsed=signup.safeParse(values)
    if(!parsed.success)throw new Error(parsed.error.issues[0].message)
    const result=await api<{verify:boolean}>('/api/signup',parsed.data)
    if(result.verify){setCreating(false);setPass('');setMessage(t('Check your email for the verification link.','सत्यापन लिंक के लिए ईमेल देखें।'));return}
   }
   const result=await signIn('credentials',{identity:creating?values.email:values.identity,password:values.password,role:admin?'admin':'shopkeeper',redirect:false,redirectTo:admin?'/admin':'/dashboard'})
   if(!result?.ok||result.error){
    if(result?.code==='423')throw new Error(t('Too many attempts. Try again in 15 minutes.','बहुत अधिक प्रयास। 15 मिनट बाद फिर कोशिश करें।'))
    if(result?.code==='403'){
     const detail=!admin?await api<{message:string|null}>('/api/login-access',{identity:creating?values.email:values.identity,password:values.password}).catch(()=>null):null
     if(detail?.message)throw new Error(detail.message)
     throw new Error(t('Your access is blocked. Check your email verification or contact support.','पहुँच बंद है। ईमेल सत्यापन देखें या सहायता से संपर्क करें।')+(support?' '+support:''))
    }
    throw new Error(t('Check your email or shop link and password.','अपना ईमेल या दुकान लिंक और पासवर्ड जाँचें।'))
   }
   window.location.replace(admin?'/admin':'/dashboard')
  }catch(error){setError(error instanceof Error?error.message:'Try again.')}finally{setBusy(false)}
 }
 const strength=Number(pass.length>=10)+Number(/[0-9]/.test(pass))+Number(/[A-Z]/.test(pass))+Number(/[^0-9a-z]/i.test(pass))
 return <section className="card auth-card stack">
  <div className="auth-heading stack"><span className="welcome-icon"><Printer size={25}/></span><h1>{onboard?t('Set up your shop','अपनी दुकान सेट करें'):admin?t('Admin sign in','व्यवस्थापक लॉगिन'):creating?t('Create your shop','अपनी दुकान बनाएँ'):t('Welcome back','फिर से स्वागत है')}</h1><p>{onboard?t('Choose the link your customers will open.','ग्राहकों के लिए लिंक चुनें।'):admin?t('Manage shops, approvals and platform settings.','दुकानें, मंज़ूरी और प्लेटफ़ॉर्म सेटिंग सँभालें।'):creating?t('Get a customer upload link and a QR code for your shop.','अपनी दुकान के लिए ग्राहक अपलोड लिंक और QR कोड पाएँ।'):t('Sign in to receive files and manage your print orders.','फ़ाइलें लेने और प्रिंट ऑर्डर सँभालने के लिए लॉगिन करें।')}</p></div>
  {!admin&&!onboard&&open&&<div className="tabs" aria-label={t('Account mode','खाता मोड')}><button className={'button '+(!creating?'selected':'')} type="button" onClick={()=>{setCreating(false);setError('')}}>{t('Sign in','लॉगिन')}</button><button className={'button '+(creating?'selected':'')} type="button" onClick={()=>{setCreating(true);setError('')}}>{t('Create account','खाता बनाएँ')}</button></div>}
  {google&&!admin&&!onboard&&<><button type="button" className="button soft" onClick={()=>void signIn('google',{redirectTo:'/dashboard'})}><b aria-hidden="true">G</b> {t('Continue with Google','Google से जारी रखें')}</button><div className="auth-divider">{t('or use your email','या ईमेल से लॉगिन करें')}</div></>}
  {error&&<div role="alert" className="notice error">{error}</div>}{message&&<div role="status" className="notice ok">{message}</div>}
  <form className="stack" onSubmit={submit}>
   {creating&&<>
    {!onboard&&<label className="field">{t('Full name','पूरा नाम')}<input name="fullName" autoComplete="name" required maxLength={80}/></label>}
    <label className="field">{t('Shop name','दुकान का नाम')}<input name="name" autoComplete="organization" required maxLength={80}/></label>
    <label className="field">{t('Shop link','दुकान का लिंक')}<input name="slug" value={slug} minLength={3} maxLength={30} pattern="[a-z0-9]+(-[a-z0-9]+)*" onChange={event=>{setSlug(event.target.value.toLowerCase());setCheck('')}} required/><span className="slug-preview"><Link2 size={14} className="inline"/> {domain}/{slug||'your-shop'}</span><small aria-live="polite">{check==='available'?<><Check className="inline" size={14}/> {t('Available','उपलब्ध')}</>:check==='unavailable'?t('Already taken or reserved','पहले से लिया गया या आरक्षित'):t('3–30 characters. Use lowercase letters, numbers and hyphens.','3–30 अक्षर। छोटे अंग्रेज़ी अक्षर, अंक और हाइफ़न इस्तेमाल करें।')}</small></label>
    <label className="field">{t('Phone (optional)','फ़ोन (वैकल्पिक)')}<input name="phone" type="tel" autoComplete="tel" maxLength={24}/></label>
   </>}
   {!onboard&&<>
    <label className="field">{creating||admin?t('Email address','ईमेल पता'):t('Email or shop link','ईमेल या दुकान लिंक')}<input name={creating?'email':'identity'} type={creating||admin?'email':'text'} autoComplete="username" required maxLength={254}/></label>
    <div className="field"><label htmlFor="password">{t('Password','पासवर्ड')}</label><div className="password-wrap"><input id="password" name="password" type={show?'text':'password'} autoComplete={creating?'new-password':'current-password'} value={pass} minLength={creating?10:1} maxLength={64} onChange={e=>setPass(e.target.value)} required/><button type="button" className="icon-button" aria-label={show?t('Hide password','पासवर्ड छिपाएँ'):t('Show password','पासवर्ड दिखाएँ')} onClick={()=>setShow(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div></div>
    {creating&&<label className="field"><small>{t('Password strength','पासवर्ड की मज़बूती')}</small><meter min={0} max={4} value={strength}/></label>}
   </>}
   <button className="button primary" disabled={busy||(creating&&check==='unavailable')}>{busy?t('Please wait…','कृपया प्रतीक्षा करें…'):onboard?t('Finish setup','सेटअप पूरा करें'):creating?t('Create shop','दुकान बनाएँ'):t('Sign in','लॉगिन')}</button>
  </form>
  {!creating&&!onboard&&mail&&<Link className="link" href="/forgot-password">{t('Forgot password?','पासवर्ड भूल गए?')}</Link>}
  {!creating&&!onboard&&!mail&&support&&<small>{t('For account help, contact','खाते की सहायता के लिए संपर्क करें')} {support}</small>}
 </section>
}
