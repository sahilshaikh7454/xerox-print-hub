'use client'
import {useAdminText} from '@/i18n/admin-context'
import {useState,type FormEvent} from 'react'
import {useRouter} from 'next/navigation'
import Link from 'next/link'
import {api} from '@/lib/api-client'
import {platformInput,types} from '@/lib/schemas'
import type {z} from 'zod'
function useAction(){
 const router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('')
 async function run(path:string,body:unknown,success:string,after?:()=>void){
  setBusy(true);setError('');setMessage('')
  try{await api('/api/admin/'+path,body);setMessage(success);after?.();router.refresh()}
  catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return {run,busy,feedback:error?<p className="notice error" role="alert">{error}</p>:message?<p className="notice ok" role="status">{message}</p>:null}
}
export function PlatformForm({initial,google,mail}:{initial:z.infer<typeof platformInput>;google:boolean;mail:boolean}){
 const t=useAdminText()
 const {run,busy,feedback}=useAction()
 const [value,setValue]=useState(initial),[reserved,setReserved]=useState(initial.reserved.join(', '))
 const flags=[['autoApprove',t("Automatically approve new shops")],['verifyEmail',t("Require email verification")],['signupOpen',t("Allow shop signup")],['maintenance',t("Pause customer uploads for maintenance")]] as const
 return <div className="stack">
  {(!google||!mail)&&<p className="notice">{!google&&t("Google sign-in is unavailable. ")}{!mail&&t("SMTP is unavailable. Generate manual reset links from a shop’s page.")}</p>}
  <form className="card stack" onSubmit={e=>{e.preventDefault();void run('settings',{...value,reserved:reserved.split(/[\s,]+/).filter(Boolean)},t("Platform settings saved."))}}>
   <h2>{t("Account and availability")}</h2>{flags.map(([key,name])=><label className="check" key={key}><input type="checkbox" checked={value[key]} onChange={e=>setValue({...value,[key]:e.target.checked})}/>{name}</label>)}
   <div className="two"><label className="field">{t("Default retention (hours)")}<input type="number" min={1} max={168} value={value.retention||''} onChange={e=>setValue({...value,retention:e.target.valueAsNumber})} required/></label><label className="field">{t("Maximum file size (MB)")}<input type="number" min={1} max={100} value={value.maxFileMb||''} onChange={e=>setValue({...value,maxFileMb:e.target.valueAsNumber})} required/></label></div>
   <fieldset className="row wrap"><legend>{t("Allowed file types")}</legend>{types.map(type=><label key={type} className="check"><input type="checkbox" checked={value.allowed.includes(type)} onChange={e=>setValue({...value,allowed:e.target.checked?[...value.allowed,type]:value.allowed.filter(item=>item!==type)})}/>{type.toUpperCase()}</label>)}</fieldset>
   <label className="field">{t("Additional reserved shop links")}<input value={reserved} onChange={e=>setReserved(e.target.value)} placeholder="help-centre, support"/></label>
   <h2>{t("Support contacts")}</h2><div className="two">{([['supportEmail',t("Support email"),'email'],['supportPhone',t("Support phone"),'tel'],['supportWhatsapp',t("Support WhatsApp"),'tel']] as const).map(([key,label,type])=><label key={key} className="field">{label}<input type={type} value={value[key]} onChange={e=>setValue({...value,[key]:e.target.value})}/></label>)}</div>
   <button className="button primary" disabled={busy}>{t("Save platform settings")}</button>{feedback}
  </form>
 </div>
}
export function AnnouncementForm({shops,items}:{shops:{id:string;name:string;slug:string}[];items:{id:string;message:string;shopIds:string[]}[]}){
 const t=useAdminText()
 const {run,busy,feedback}=useAction()
 const [all,setAll]=useState(true)
 function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const form=e.currentTarget,values=new FormData(form),shopIds=all?[]:values.getAll('shopIds');if(!all&&!shopIds.length){form.querySelector('select')?.focus();return}void run('announcements',{message:values.get('message'),shopIds},t("Announcement published."),()=>form.reset())}
 return <><form className="card stack" onSubmit={submit}><h2>{t("New announcement")}</h2><label className="field">{t("Banner message")}<textarea name="message" required maxLength={500}/></label><label className="check"><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/>{t("All shops")}</label>{!all&&<label className="field">{t("Select recipient shops")}<select name="shopIds" multiple required size={Math.min(8,Math.max(2,shops.length))}>{shops.map(shop=><option key={shop.id} value={shop.id}>{shop.name} · /{shop.slug}</option>)}</select></label>}<button className="button primary" disabled={busy}>{t("Publish announcement")}</button>{feedback}</form>
 <div className="card stack"><h2>{t("Recent announcements")}</h2>{items.map(item=><article className="notice stack" key={item.id}><strong>{item.message}</strong><p>{item.shopIds.length?item.shopIds.length+' selected shops':t("All shops")}</p><button className="button soft small" disabled={busy} onClick={()=>{if(confirm(t("Remove this announcement?")))void run('announcements/'+item.id,{},t("Announcement removed."))}}>{t("Remove announcement")}</button></article>)}{!items.length&&<p>{t("No announcements yet.")}</p>}</div></>
}
export function AdminAccounts({accounts,self}:{accounts:{id:string;name:string;email:string;disabled:boolean}[];self:string}){
 const t=useAdminText()
 const {run,busy,feedback}=useAction()
 function submit(e:FormEvent<HTMLFormElement>,route:string,success:string,after?:()=>void){
  e.preventDefault();const form=e.currentTarget
  void run(route,Object.fromEntries(new FormData(form)),success,()=>{form.reset();after?.()})
 }
 return <><form className="card stack" onSubmit={e=>submit(e,'admins',t("Administrator created."))}><h2>{t("Create administrator")}</h2><div className="two"><label className="field">{t("Full name")}<input name="name" required maxLength={80}/></label><label className="field">{t("Email address")}<input name="email" type="email" required/></label></div><label className="field">{t("Initial password")}<input name="password" type="password" required minLength={10} maxLength={64} autoComplete="new-password"/></label><button className="button primary" disabled={busy}>{t("Create administrator")}</button></form>
 <div className="card stack"><h2>{t("Administrator access")}</h2>{accounts.map(account=><div key={account.id} className="row spread wrap"><div><strong>{account.name}</strong><p>{account.email}</p></div>{account.id===self?<span className="pill active">{t("Your account")}</span>:<button className="button soft small" disabled={busy} onClick={()=>void run('admins/'+account.id,{disabled:!account.disabled},account.disabled?t("Account enabled."):t("Account disabled."))}>{account.disabled?t("Enable"):t("Disable")}</button>}</div>)}</div>
 <form className="card stack" onSubmit={e=>submit(e,'password',t("Password changed."),()=>location.reload())}><h2>{t("Change your password")}</h2><div className="two"><label className="field">{t("Current password")}<input name="current" type="password" autoComplete="current-password" required/></label><label className="field">{t("New password")}<input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={64} required/></label></div><button className="button soft" disabled={busy}>{t("Change password")}</button>{feedback}</form></>
}
export function BackupControls({canDownload}:{canDownload:boolean}){
 const t=useAdminText()
 const {run,busy,feedback}=useAction()
 return <><div className="row wrap"><button className="button primary" disabled={busy} onClick={()=>void run('backup',{},t("Backup queued. Refresh in a minute to check its status."))}>{t("Run backup now")}</button>{canDownload&&<Link className="button soft" href="/api/admin/backup" prefetch={false}>{t("Download latest backup")}</Link>}</div>{feedback}</>
}
