import {createCanvas} from '@napi-rs/canvas'

export async function thumbnail(bytes:Uint8Array){
 const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs')
 const task=getDocument({data:Uint8Array.from(bytes),useSystemFonts:true,verbosity:0})
 try{
  const document=await task.promise,page=await document.getPage(1)
  const normal=page.getViewport({scale:1})
  const viewport=page.getViewport({scale:Math.min(160/normal.width,210/normal.height,1)})
  const canvas=createCanvas(Math.max(1,Math.ceil(viewport.width)),Math.max(1,Math.ceil(viewport.height)))
  const input={canvas,canvasContext:canvas.getContext('2d'),viewport} as unknown as Parameters<typeof page.render>[0]
  await page.render(input).promise
  return canvas.toBuffer('image/png')
 }finally{await task.destroy()}
}
