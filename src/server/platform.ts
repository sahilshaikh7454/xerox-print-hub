import {db} from './db'
import {env} from '@/lib/env'
import {platformInput, rules} from '@/lib/schemas'
import type {Shop} from '@prisma/client'

const reserved = new Set(['admin','api','login','signup','dashboard','track','privacy','terms','_next','static','forgot-password','reset-password','verify-email','unavailable','onboarding','robots','sitemap','manifest','favicon','www','assets','health'])
export async function platform() {
  const value=await db.platformSetting.findUnique({where:{key:'platform'}})
  const conf=env()
  return platformInput.parse({autoApprove:conf.AUTO_APPROVE,verifyEmail:false,signupOpen:true,maintenance:false,retention:24,maxFileMb:conf.MAX_FILE_MB,allowed:rules.parse({}).allowed,reserved:[],supportEmail:conf.ADMIN_EMAIL,supportPhone:'',supportWhatsapp:'',...((value?.value ?? {}) as object)})
}
export async function slugAvailable(slug: string) {
  return !reserved.has(slug) && !(await platform()).reserved.includes(slug) && !(await db.shop.findUnique({where:{slug},select:{id:true}}))
}
export function shopStatus(shop: Pick<Shop,'status'|'deletedAt'|'validUntil'>) {
  return shop.deletedAt || (shop.validUntil && shop.validUntil <= new Date()) ? 'INACTIVE' : shop.status
}
export function takingOrders(shop: Pick<Shop,'status'|'deletedAt'|'validUntil'|'isOpen'|'settings'>) {
  if (shopStatus(shop)!=='ACTIVE' || !shop.isOpen) return false
  const {from,to}=rules.parse(shop.settings).timings
  if (!from || !to || from===to) return true
  const now = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date())
  return from<to ? now>=from && now<to : now>=from || now<to
}
