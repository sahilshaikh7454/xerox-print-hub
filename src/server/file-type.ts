import {open} from 'node:fs/promises'
import {fileTypeFromFile} from 'file-type'
import {open as zipOpen} from 'yauzl'
import type {Entry} from 'yauzl'
import {Problem} from './http'
import {types} from '@/lib/schemas'
export type FileKind=(typeof types)[number]
export const mimeByType:Record<FileKind,string>={
 pdf:'application/pdf',jpg:'image/jpeg',png:'image/png',webp:'image/webp',doc:'application/msword',
 docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',ppt:'application/vnd.ms-powerpoint',
 pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',xls:'application/vnd.ms-excel',
 xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}
const modern={docx:'word/document.xml',pptx:'ppt/presentation.xml',xlsx:'xl/workbook.xml'} as const
async function officeZip(path:string){
 return new Promise<keyof typeof modern|undefined>((resolve,reject)=>zipOpen(path,{lazyEntries:true,validateEntrySizes:true,strictFileNames:true},(error,zip)=>{
  if(error||!zip){reject(error);return}
  let count=0,total=0,bad=false
  const needed=new Set<string>()
  zip.on('error',reject)
  zip.on('entry',(entry:Entry)=>{
   count++;total+=entry.uncompressedSize
   if(count>3500||total>100*1024*1024||entry.uncompressedSize>32*1024*1024||entry.generalPurposeBitFlag&1||
    /(?:vbaproject|activex|embeddings|externallinks|\.exe$|\.bin$)/i.test(entry.fileName))bad=true
   if(bad){zip.close();resolve(undefined);return}
   if(entry.fileName==='[Content_Types].xml'||Object.values(modern).some(name=>name===entry.fileName))needed.add(entry.fileName)
   zip.readEntry()
  })
  zip.on('end',()=>{
   const kinds=(Object.keys(modern) as (keyof typeof modern)[]).filter(key=>needed.has(modern[key]))
   resolve(needed.has('[Content_Types].xml')&&kinds.length===1?kinds[0]:undefined)
  })
  zip.readEntry()
 }))
}
async function legacyOffice(path:string) {
 const file=await open(path,'r'),buffer=Buffer.alloc(65536),directory=new Set<string>()
 try{
  for(let offset=512;;offset+=buffer.length){
   const {bytesRead}=await file.read(buffer,0,buffer.length,offset)
   for(let position=0;position+128<=bytesRead;position+=128){
    const bytes=buffer.readUInt16LE(position+64),type=buffer[position+66]
    if((type===1||type===2)&&bytes>=4&&bytes<=64&&bytes%2===0&&buffer.readUInt16LE(position+bytes-2)===0)directory.add(buffer.toString('utf16le',position,position+bytes-2))
   }
   if(bytesRead<buffer.length)break
  }
 }finally{await file.close()}
 if([...directory].some(s=>/^(VBA|_VBA_PROJECT|EncryptedPackage|Package|Ole10Native)$/i.test(s)))return
 if(directory.has('WordDocument')) return 'doc'
 if(directory.has('PowerPoint Document')) return 'ppt'
 if(directory.has('Workbook')||directory.has('Book')) return 'xls'
}
export async function identify(path:string):Promise<FileKind>{
 const fh=await open(path,'r')
 const header=Buffer.alloc(16)
 try{await fh.read(header,0,16,0)}finally{await fh.close()}
 if(header.subarray(0,5).toString()==='%PDF-')return 'pdf'
 if(header.subarray(0,4).equals(Buffer.from('504b0304','hex'))){
  const kind=await officeZip(path).catch(()=>undefined)
  if(kind)return kind
 }else if(header.subarray(0,8).equals(Buffer.from('d0cf11e0a1b11ae1','hex'))){
  const kind=await legacyOffice(path)
  if(kind)return kind
 }else{
  const kind=(await fileTypeFromFile(path).catch(()=>undefined))?.ext
  if(kind==='jpg'||kind==='png'||kind==='webp')return kind
 }
 throw new Problem(415,'This file format is unsupported or contains blocked content. Export it as PDF or an image.')
}
