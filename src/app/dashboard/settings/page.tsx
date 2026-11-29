import {ownShopPage} from '@/server/page-access'
import {db} from '@/server/db'
import {locale,copy} from '@/i18n/config'
import {rules,profile} from '@/lib/schemas'
import {SettingsForm} from '@/components/settings-form'
export default async function Settings(){
 const [{shop},l]=await Promise.all([ownShopPage(),locale()])
 const [prices,addons]=await Promise.all([db.priceRule.findMany({where:{shopId:shop.id}}),db.shopAddon.findMany({where:{shopId:shop.id},orderBy:{name:'asc'}})])
 const value=profile.parse({name:shop.name,address:shop.address??'',phone:shop.phone??'',greeting:shop.greeting??'',upiId:shop.upiId??'',settings:rules.parse(shop.settings),prices,addons})
 return <><h1>{copy(l,'Shop settings','दुकान सेटिंग्स')}</h1><SettingsForm initial={value} hi={l==='hi'} logo={Boolean(shop.logoKey)}/></>
}
