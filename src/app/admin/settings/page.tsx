import {adminText} from '@/i18n/admin'
import {locale} from '@/i18n/config'
import {adminAccess} from '@/server/access'
import {platform} from '@/server/platform'
import {mailEnabled} from '@/server/account'
import {env} from '@/lib/env'
import {PlatformForm} from '@/components/admin-forms'
export default async function Settings(){
 const t=adminText(await locale())
 await adminAccess()
 const e=env()
 return <><h1>{t("Platform settings")}</h1><PlatformForm initial={await platform()} google={Boolean(e.GOOGLE_CLIENT_ID&&e.GOOGLE_CLIENT_SECRET)} mail={mailEnabled()}/></>
}
