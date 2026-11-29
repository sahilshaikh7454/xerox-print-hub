import {cookies} from 'next/headers'
import {createTranslator} from 'next-intl'
import {messages} from './messages'
export async function locale() {
  return (await cookies()).get('print_locale')?.value==='hi'?'hi':'en'
}
export const copy = (lang:string,en:string,hi:string) => lang==='hi'?hi:en
export async function common(){
 const lang=await locale()
 return createTranslator({locale:lang,messages:messages[lang],namespace:'common'})
}
