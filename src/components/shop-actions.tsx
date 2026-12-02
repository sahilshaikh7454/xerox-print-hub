'use client'
import {useAdminText} from '@/i18n/admin-context'
import {useState,type FormEvent} from 'react'
import {useRouter} from 'next/navigation'
import {api} from '@/lib/api-client'
export function ShopActions({id,slug,date,deleted,status,mail}:{id:string;slug:string;date:string;deleted:boolean;status:string;mail:boolean}){
 const t=useAdminText()
 const router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[manual,setManual]=useState('')
 async function act(value:unknown){
  setBusy(true);setError('');setMessage('');setManual('')
  try{const result=await api<{url?:string;sent?:boolean}>('/api/admin/shops/'+id,value);setManual(result.url||'');setMessage(result.sent?t("Reset email sent."):t("Shop updated."));router.refresh()}
  catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 function submit(e:FormEvent<HTMLFormElement>,action:string){
  e.preventDefault()
  void act({action,...Object.fromEntries(new FormData(e.currentTarget))})
 }
 return <article className="card stack"><h2>{t("Shop controls")}</h2>
  {!deleted&&<>
   <div className="row wrap">{status==='PENDING'?<><button className="button primary" disabled={busy} onClick={()=>void act({action:'status',status:'ACTIVE'})}>{t("Approve shop")}</button><button className="button soft" disabled={busy} onClick={()=>void act({action:'status',status:'INACTIVE',reason:'Application rejected.'})}>{t("Reject application")}</button></>:<><button className="button primary" disabled={busy||status==='ACTIVE'} onClick={()=>void act({action:'status',status:'ACTIVE'})}>{t("Activate")}</button><button className="button soft" disabled={busy||status==='INACTIVE'} onClick={()=>void act({action:'status',status:'INACTIVE',reason:'Deactivated by the administrator.'})}>{t("Deactivate")}</button></>}
   <button className="button soft" disabled={busy} onClick={()=>void act({action:'logout'})}>{t("Force logout")}</button></div>
   <form className="row wrap inline-form" onSubmit={e=>submit(e,'status')}><input type="hidden" name="status" value="SUSPENDED"/><label className="field">{t("Suspension reason")}<input name="reason" required maxLength={300}/></label><button className="button danger" disabled={busy}>{t("Suspend shop")}</button></form>
   <form className="row wrap inline-form" onSubmit={e=>submit(e,'expiry')}><label className="field">{t("Valid through (IST)")}<input type="date" name="date" defaultValue={date}/></label><button className="button soft" disabled={busy}>{t("Save expiry")}</button><button className="button soft" type="button" disabled={busy} onClick={()=>void act({action:'expiry',date:''})}>{t("Clear expiry")}</button></form>
   <form className="row wrap inline-form" onSubmit={e=>submit(e,'slug')}><label className="field">{t("Customer link")}<input name="slug" defaultValue={slug} minLength={3} maxLength={30} pattern="[a-z0-9]+(-[a-z0-9]+)*" required/></label><button className="button soft" disabled={busy}>{t("Save link")}</button></form>
   <div className="row wrap"><button className="button soft" disabled={busy} onClick={()=>void act({action:'reset',send:false})}>{t("Generate reset link")}</button>{mail&&<button className="button soft" disabled={busy} onClick={()=>void act({action:'reset',send:true})}>{t("Email reset link")}</button>}</div>
  </>}
  {manual&&<label className="field">{t("One-time reset link, valid for 30 minutes")}<input readOnly value={manual} onFocus={event=>event.currentTarget.select()}/></label>}
  <form className="stack" onSubmit={e=>submit(e,'note')}><label className="field">{t("Internal note")}<textarea name="text" required maxLength={1000}/></label><button className="button soft" disabled={busy}>{t("Add note")}</button></form>
  <div className="row wrap">{deleted?<button className="button soft" disabled={busy} onClick={()=>void act({action:'restore'})}>{t("Restore shop")}</button>:<button className="button danger" disabled={busy} onClick={()=>{if(window.confirm(t("Soft delete this shop and revoke access?")))void act({action:'delete'})}}>{t("Soft delete")}</button>}</div>
  {error&&<p className="notice error" role="alert">{error}</p>}{message&&<p className="notice ok" role="status">{message}</p>}
 </article>
}
