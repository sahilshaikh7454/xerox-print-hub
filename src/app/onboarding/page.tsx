import {redirect} from 'next/navigation'
import {principal} from '@/server/access'
import {LoginForm} from '@/components/login-form'
import {Header} from '@/components/header'
import {env} from '@/lib/env'
import {locale} from '@/i18n/config'
export default async function Onboarding(){
 const user=await principal()
 if(!user||user.role!=='SHOPKEEPER')redirect('/login')
 if(user.shop)redirect('/dashboard')
 return <><Header simple/><main className="shell page"><div className="narrow"><LoginForm onboard domain={new URL(env().APP_URL).host} hi={await locale()==='hi'}/></div></main></>
}
