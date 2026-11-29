import {ownShopPage} from '@/server/page-access'
import {locale,copy} from '@/i18n/config'
import {env} from '@/lib/env'
import {PosterPanel} from '@/components/poster-panel'
export default async function Poster(){
 const [{shop},l]=await Promise.all([ownShopPage(),locale()])
 return <><div className="section-heading"><h1>{copy(l,'QR poster','QR पोस्टर')}</h1><p>{copy(l,'Print it for your counter or share the link with customers.','काउंटर के लिए प्रिंट करें या ग्राहकों को लिंक भेजें।')}</p></div><PosterPanel slug={shop.slug} url={new URL('/'+shop.slug,env().APP_URL).href} hi={l==='hi'}/></>
}
