import {PDFDocument,PDFName,degrees} from 'pdf-lib'
import type {PDFPage} from 'pdf-lib'
import {readFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pageIndices} from '@/lib/print'
import type {PrintOptions} from '@/lib/schemas'

const sizes={A4:[595.28,841.89],A3:[841.89,1190.55],Legal:[612,1008],Letter:[612,792]} as const
const limit=500
function dimension(width:number,height:number){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||width>14400||height>14400)throw new Error('This PDF has an unsupported page size.')
}
const pdfOptions={updateMetadata:false,throwOnInvalidObject:true}
export async function readPdf(value:Uint8Array){
 const doc=await PDFDocument.load(value,pdfOptions)
 const count=doc.getPageCount()
 if(!count||count>limit)throw new Error('This document must have 1 to 500 pages.')
 return doc
}
async function drawPage(out:PDFDocument,target:PDFPage,source:PDFPage,x:number,y:number,width:number,height:number){
 const {width:w,height:h}=source.getSize()
 dimension(w,h)
 if(!source.node.has(PDFName.of('Contents')))return
 const embedded=await out.embedPage(source)
 const scale=Math.min(width/w,height/h)
 target.drawPage(embedded,{x:x+(width-w*scale)/2,y:y+(height-h*scale)/2,width:w*scale,height:h*scale})
}
export async function sanitizePdf(path:string){
 const bytes=await readFile(path)
 const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs')
 const task=getDocument({data:new Uint8Array(bytes),useSystemFonts:false,stopAtErrors:true,verbosity:0})
 const count=await task.promise.then(doc=>doc.numPages).finally(()=>task.destroy())
 const source=await readPdf(bytes),out=await PDFDocument.create()
 if(count!==source.getPageCount())throw Error('The PDF page count could not be verified.')
 for(const page of source.getPages()){
  const {width,height}=page.getSize()
  dimension(width,height)
  // Copy the visual page. Remove annotations and page actions before moving it to a fresh document.
  page.node.delete(PDFName.of('Annots'))
  page.node.delete(PDFName.of('AA'))
  page.node.delete(PDFName.of('Metadata'))
 }
 for(const page of await out.copyPages(source,source.getPageIndices()))out.addPage(page)
 return {bytes:await out.save(),pages:count}
}
export async function imagePdf(path:string){
 const input=await sharp(path,{limitInputPixels:45_000_000,failOn:'error'}).rotate().flatten({background:'#fff'}).resize({width:3300,height:3300,fit:'inside',withoutEnlargement:true}).jpeg({quality:90}).toBuffer()
 const out=await PDFDocument.create(), image=await out.embedJpg(input)
 const page=out.addPage(image.width>image.height?[841.89,595.28]:[595.28,841.89])
 const size=image.scaleToFit(page.getWidth()-36,page.getHeight()-36)
 page.drawImage(image,{x:(page.getWidth()-size.width)/2,y:(page.getHeight()-size.height)/2,...size})
 return {bytes:await out.save(),pages:1}
}
export interface PrintingDriver {
 render(files:{pdf:Uint8Array;options:PrintOptions}[]):Promise<Uint8Array>
}
export const browserPrinter:PrintingDriver={
 async render(files){
  const out=await PDFDocument.create()
  for(const file of files){
   const input=await readPdf(file.pdf)
   const selected=pageIndices(file.options.range,input.getPageCount())
   let [width,height]:number[]=Array.from(sizes[file.options.paper])
   if(file.options.orientation==='landscape')[width,height]=[height,width]
   const across=file.options.perSheet===1?1:2, down=file.options.perSheet===4?2:1
   const padding=12, cellW=(width-padding*(across+1))/across,cellH=(height-padding*(down+1))/down
   for(let i=0;i<selected.length;i+=file.options.perSheet){
    if(out.getPageCount()>=1000)throw new Error('Print the files individually for this large order.')
    const page=out.addPage([width,height])
    for(const [cell,index] of selected.slice(i,i+file.options.perSheet).entries()){
     const source=input.getPage(index), rotation=((source.getRotation().angle%360)+360)%360
     if(rotation){
      const {width:w,height:h}=source.getSize()
      const adjusted=rotation===180?[w,h]:[h,w]
      const embedded=source.node.has(PDFName.of('Contents'))?await out.embedPage(source):null
      if(!embedded)continue
      const scale=Math.min(cellW/adjusted[0],cellH/adjusted[1])
      const offsetX=padding+(cell%across)*(cellW+padding)+(cellW-adjusted[0]*scale)/2
      const offsetY=height-padding-cellH-Math.floor(cell/across)*(cellH+padding)+(cellH-adjusted[1]*scale)/2
      page.drawPage(embedded,{x:offsetX+(rotation===270?h*scale:rotation===180?w*scale:0),y:offsetY+(rotation===180?h*scale:rotation===90?w*scale:0),xScale:scale,yScale:scale,rotate:degrees(360-rotation)})
     }else await drawPage(out,page,source,padding+(cell%across)*(cellW+padding),height-padding-cellH-Math.floor(cell/across)*(cellH+padding),cellW,cellH)
    }
   }
  }
  return out.save()
 },
}
