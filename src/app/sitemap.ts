import type {MetadataRoute} from 'next'
import {env} from '@/lib/env'
export const dynamic='force-dynamic'
export default function sitemap():MetadataRoute.Sitemap{
 return ['/','/privacy','/terms'].map(path=>({url:new URL(path,env().APP_URL).href}))
}
