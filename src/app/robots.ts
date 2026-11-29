import type {MetadataRoute} from 'next'
export const dynamic='force-dynamic'
export default function robots():MetadataRoute.Robots{
 const url=process.env.APP_URL||(process.env.DOMAIN?'https://'+process.env.DOMAIN:undefined)
 return {rules:{userAgent:'*',allow:'/',disallow:['/admin/','/dashboard/','/api/','/*/track/','/reset-password','/verify-email']},sitemap:url?new URL('/sitemap.xml',url).href:undefined}
}
