import {cache} from 'react'
import {auth} from '@/auth'
import {db} from './db'
import {Problem} from './http'
import {shopStatus} from './platform'
export const principal=cache(async()=>{
 const session=await auth()
 if(!session?.user?.id)return null
 const user=await db.user.findUnique({where:{id:session.user.id},include:{shop:true}})
 return user&&!user.disabled&&user.sessionVersion===session.user.version?user:null
})
export async function shopAccess(active=true){
 const user=await principal()
 if(!user)throw new Problem(401,'Sign in to continue.')
 if(user.role!=='SHOPKEEPER'||!user.shop)throw new Problem(403,'This action requires your shop account.')
 const status=shopStatus(user.shop)
 if(status!=='ACTIVE'&&(active||status!=='PENDING'))throw new Problem(403,'Your shop is unavailable.')
 return {user,shop:user.shop}
}
export async function adminAccess(){
 const admin=await principal()
 if(!admin)throw new Problem(401,'Sign in to continue.')
 if(admin.role!=='SUPER_ADMIN')throw new Problem(403,'Administrator access is required.')
 return admin
}
