import QRCode from 'qrcode'
import sharp from 'sharp'
import {buffer} from 'node:stream/consumers'
import {PDFDocument} from 'pdf-lib'
import {z} from 'zod'
import {env} from '@/lib/env'
import {shopAccess} from './access'
import {storage} from './storage'
import {privateHeaders,Problem} from './http'
import {slug} from '@/lib/schemas'
import type {Shop} from '@prisma/client'
const sizes={A4:[210,297],A5:[148,210],tent:[148,105]} as const
const themes={ink:{bg:'#fbf7ef',ink:'#191613',accent:'#ffd500'},cyan:{bg:'#e5faff',ink:'#063d52',accent:'#00aeef'},magenta:{bg:'#fff1f7',ink:'#5f153d',accent:'#ec008c'}}
const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]??c))
export const posterOptions=z.object({size:z.enum(['A4','A5','tent']).default('A4'),theme:z.enum(['ink','cyan','magenta']).default('ink'),format:z.enum(['png','pdf']).default('png')})
export async function poster(shop:Pick<Shop,'name'|'slug'|'logoKey'>,input:z.infer<typeof posterOptions>){
 const [w,h]=sizes[input.size], theme=themes[input.theme], width=1200,height=Math.round(width*h/w)
 const compact=input.size==='tent', url=new URL('/'+shop.slug,env().APP_URL).href
 const qr=await QRCode.toDataURL(url,{margin:4,errorCorrectionLevel:'M',width:600,color:{dark:'#14110f',light:'#ffffff'}})
 let logo=''
 if(shop.logoKey){
  try{logo='data:image/png;base64,'+(await buffer(await storage().read(shop.logoKey))).toString('base64')}catch{}
 }
 const x=compact?82:90,y=compact?91:150,t=compact?55:70,qrSize=compact?405:650,qx=compact?705:(width-qrSize)/2,qy=compact?132:Math.round(height*.31)
 const name=Array.from(shop.name)
 const displayName=name.length>40?name.slice(0,39).join('')+'…':shop.name
 const titleSize=Math.min(t,Math.floor((compact?575:1000)/Math.max(5,Array.from(displayName).length)*1.58))
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
 <rect width="100%" height="100%" fill="${theme.bg}"/><rect x="42" y="42" width="1116" height="${height-84}" rx="25" fill="none" stroke="${theme.ink}" stroke-width="2"/>
 <rect x="${x}" y="${y}" width="96" height="9" rx="4" fill="${theme.accent}"/>
 ${logo?`<image x="${compact?552:1000}" y="${y-20}" width="100" height="100" xlink:href="${logo}"/>`:''}
 <g font-family="Noto Sans Devanagari, Noto Sans, Arial, sans-serif" fill="${theme.ink}">
 <text x="${x}" y="${y+95}" font-size="${titleSize}" font-weight="700">${escape(displayName)}</text>
 <text x="${x}" y="${y+181}" font-size="${compact?50:72}" font-weight="800">Scan to print</text>
 <text x="${x}" y="${y+245}" font-size="${compact?40:52}" font-weight="650">प्रिंट के लिए स्कैन करें</text>
 <image x="${qx}" y="${qy}" width="${qrSize}" height="${qrSize}" xlink:href="${qr}"/>
 <text x="${compact?x:width/2}" y="${compact?485:height-235}" text-anchor="${compact?'start':'middle'}" font-size="${compact?25:38}">Scan · Upload · Collect</text>
 <text x="${compact?x:width/2}" y="${compact?532:height-174}" text-anchor="${compact?'start':'middle'}" font-size="${compact?24:38}">स्कैन करें · फ़ाइल भेजें · प्रिंट लें</text>
 <text x="${compact?x:width/2}" y="${height-105}" text-anchor="${compact?'start':'middle'}" font-size="${compact?Math.min(22,Math.floor(920/url.length)*1.7):Math.min(30,Math.floor(1550/url.length))}">${escape(url.slice(url.indexOf('://')+3))}</text></g></svg>`
 const png=await sharp(Buffer.from(svg)).png().toBuffer()
 if(input.format==='png')return png
 const pdf=await PDFDocument.create()
 const page=pdf.addPage([w*72/25.4,h*72/25.4])
 page.drawImage(await pdf.embedPng(png),{x:0,y:0,width:page.getWidth(),height:page.getHeight()})
 return Buffer.from(await pdf.save())
}
export async function posterApi(request:Request,raw:string){
 const {shop}=await shopAccess(false)
 if(slug.parse(raw)!==shop.slug)throw new Problem(404,'Poster not found.')
 const input=posterOptions.parse(Object.fromEntries(new URL(request.url).searchParams))
 const output=await poster(shop,input)
 return new Response(new Uint8Array(output),{headers:{...privateHeaders,'Content-Type':input.format==='png'?'image/png':'application/pdf','Content-Disposition':`${input.format==='pdf'?'attachment':'inline'}; filename="${shop.slug}-${input.size}.${input.format}"`}})
}
