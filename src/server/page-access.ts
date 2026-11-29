import {redirect} from 'next/navigation'
import {principal} from './access'
import {shopStatus} from './platform'
export async function ownShopPage(){
 const user=await principal()
 if(!user||user.role!=='SHOPKEEPER')redirect('/login')
 if(!user.shop)redirect('/onboarding')
 const status=shopStatus(user.shop)
 if(status!=='ACTIVE'&&status!=='PENDING')redirect('/dashboard')
 return {user,shop:user.shop}
}
