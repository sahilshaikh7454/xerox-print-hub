import Busboy from 'busboy'
import {Readable,Transform} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import {createWriteStream} from 'node:fs'
import {rm} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {resolve} from 'node:path'
import {temporaryDir} from './storage'
import {Problem} from './http'

export async function receiveFile(request:Request,maxBytes:number){
 if(!request.body)throw new Problem(400,'Choose a file to upload.')
 const length=Number(request.headers.get('content-length')||0)
 if(length>maxBytes+65536)throw new Problem(413,'The file exceeds this shop’s upload limit.')
 const target=resolve(await temporaryDir(),randomUUID())
 let received: {filename:string;size:number}|undefined, exceeded=false
 let writing:Promise<unknown>|undefined
 try{
  const parser=Busboy({headers:Object.fromEntries(request.headers),defParamCharset:'utf8',limits:{fileSize:maxBytes+1,files:1,fields:0,parts:2}})
  parser.on('file',(field,source,info)=>{
   if(field!=='file'){source.resume();return}
   received={filename:info.filename||'document'||'document',size:0}
   source.on('limit',()=>{exceeded=true})
   source.on('data',(part:Buffer)=>{if(received)received.size+=part.length})
   writing=pipeline(source,createWriteStream(target,{flags:'wx',mode:0o600})).catch(error=>error)
  })
  parser.on('filesLimit',()=>{exceeded=true})
  parser.on('partsLimit',()=>{exceeded=true})
  let total=0
  const limit=new Transform({transform(chunk:Buffer,_encoding,callback){total+=chunk.length;callback(total>maxBytes+65536?new Problem(413,'The file exceeds this shop’s upload limit.'):null,chunk)}})
  await pipeline(Readable.fromWeb(request.body as Parameters<typeof Readable.fromWeb>[0]),limit,parser)
  const writeError=await writing
  if(writeError instanceof Error)throw writeError
  if(exceeded||received&&received.size>maxBytes)throw new Problem(413,'The file exceeds this shop’s upload limit.')
  if(!received||!received.size)throw new Problem(400,'Choose a non-empty file.')
  const filename=received.filename.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069/\\]/gu,'_').trim().slice(0,160)||'document'
  return {path:target,filename,size:received.size}
 }catch(error){
  await writing
  await rm(target,{force:true}).catch(()=>{})
  if(error instanceof Problem)throw error
  throw new Problem(400,'This upload could not be read. Please select the file again.')
 }
}
