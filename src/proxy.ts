import {NextRequest,NextResponse} from 'next/server'
import {getToken} from 'next-auth/jwt'
import {env} from '@/lib/env'
export async function proxy(request:NextRequest){
 const conf=env()
 const path=request.nextUrl.pathname
 const role=path.startsWith('/admin')?'SUPER_ADMIN':path.startsWith('/dashboard')||path==='/onboarding'?'SHOPKEEPER':null
 if(role){
  const secureCookie=new URL(conf.APP_URL).protocol==='https:'
  const salt=(secureCookie?'__Secure-':'')+'authjs.session-token'
  const token=await getToken({req:request,secret:conf.AUTH_SECRET,salt,secureCookie})
  if(token?.role!==role)return NextResponse.redirect(new URL(role==='SUPER_ADMIN'?'/login?role=admin':'/login',conf.APP_URL))
 }
 const nonce=Buffer.from(crypto.randomUUID()).toString('base64')
 const dev=process.env.NODE_ENV==='development'
 const captcha=conf.TURNSTILE_SITE_KEY&&conf.TURNSTILE_SECRET?' https://challenges.cloudflare.com':''
 const csp=[`default-src 'self'`,`script-src 'self' 'nonce-${nonce}'${dev?" 'unsafe-eval'":''}${captcha}`,
  "style-src 'self' 'unsafe-inline'","img-src 'self' data: blob:","font-src 'self'","connect-src 'self'"+captcha,
  "frame-src 'self' blob:"+captcha,"frame-ancestors 'none'","object-src 'none'","base-uri 'self'","form-action 'self' https://accounts.google.com"].join('; ')
 const requestHeaders=new Headers(request.headers)
 requestHeaders.set('x-nonce',nonce)
 requestHeaders.set('Content-Security-Policy',csp)
 const response=NextResponse.next({request:{headers:requestHeaders}})
 response.headers.set('Content-Security-Policy',csp)
 if(role||path.includes('/track/'))response.headers.set('X-Robots-Tag','noindex, nofollow')
 return response
}
export const config={matcher:['/((?!api/|_next/|.*\\.[^/]+$).*)']}
