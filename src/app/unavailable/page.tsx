import {Header} from '@/components/header'
import {locale,copy} from '@/i18n/config'
export default async function Unavailable(){
 const l=await locale()
 return <><Header simple/><main className="shell page"><div className="card narrow stack"><h1>{copy(l,'Temporarily unavailable','अस्थायी रूप से अनुपलब्ध')}</h1><p>{copy(l,'Please try again later.','कृपया बाद में फिर कोशिश करें।')}</p></div></main></>
}
