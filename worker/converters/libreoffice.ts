import {spawn} from 'node:child_process'
import {basename,join,resolve as absolute} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir,stat,writeFile} from 'node:fs/promises'
import {env} from '@/lib/env'
export async function convertOffice(path:string,dir:string){
 path=absolute(path)
 dir=absolute(dir)
 const windows=process.platform==='win32'
 const appData=join(dir,'AppData','Roaming')
 const localAppData=join(dir,'AppData','Local')
 if(windows)await Promise.all([mkdir(appData,{recursive:true}),mkdir(localAppData,{recursive:true})])
 const profile=join(dir,'profile')
 const user=join(profile,'user')
 await mkdir(user,{recursive:true})
 await writeFile(join(user,'registrymodifications.xcu'),`<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry"><item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop><prop oor:name="DisableMacrosExecution" oor:op="fuse"><value>true</value></prop></item><item oor:path="/org.openoffice.Office.Calc/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>2</value></prop></item></oor:items>`)
 await new Promise<void>((resolve,reject)=>{
  const unix=process.platform!=='win32'
  const child=spawn(env().SOFFICE_PATH,[`-env:UserInstallation=${pathToFileURL(profile).href}`,'--headless','--nofirststartwizard','--nologo','--nodefault','--norestore','--nolockcheck','--convert-to','pdf','--outdir',dir,path],{
   detached:unix,stdio:'ignore',windowsHide:true,env:{NODE_ENV:process.env.NODE_ENV,PATH:process.env.PATH,...(windows?{SystemRoot:process.env.SystemRoot,WINDIR:process.env.SystemRoot,SystemDrive:process.env.SystemDrive,ComSpec:process.env.ComSpec,APPDATA:appData,LOCALAPPDATA:localAppData}:{}),SAL_USE_VCLPLUGIN:'svp',USERPROFILE:dir,HOME:dir,TEMP:dir,TMP:dir,TMPDIR:dir,LANG:'C.UTF-8'},
  })
  const timeout=setTimeout(()=>{
   if(child.pid){try{if(unix)process.kill(-child.pid,'SIGKILL');else spawn('taskkill',['/pid',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'}).unref()}catch{}}
   reject(Object.assign(new Error('Conversion timed out.'),{name:'OfficeConversionTimeout'}))
  },180000)
  child.once('error',error=>{clearTimeout(timeout);reject(error)})
  child.once('close',code=>{clearTimeout(timeout);if(code===0)resolve();else reject(new Error('Office conversion failed.'))})
 })
 const converted=join(dir,basename(path).replace(/\.[^.]+$/,'.pdf'))
 const info=await stat(converted)
 if(!info.size||info.size>100*1024*1024)throw Error('Converted PDF is empty or too large.')
 return converted
}
