import {Header,Footer} from '@/components/header'
import {Recovery} from '@/components/recovery'
import {locale} from '@/i18n/config'
export async function RecoveryPage({mode,searchParams}:{mode:'forgot'|'reset'|'verify';searchParams:Promise<{token?:string}>}){
 const [{token},lang]=await Promise.all([searchParams,locale()])
 return <><Header simple/><main className="shell page"><Recovery mode={mode} token={typeof token==='string'?token:''} hi={lang==='hi'}/></main><Footer/></>
}
