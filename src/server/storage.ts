import {createReadStream,createWriteStream} from 'node:fs'
import {access, mkdir, rename, rm, statfs, readdir, stat} from 'node:fs/promises'
import {resolve,dirname} from 'node:path'
import {pipeline} from 'node:stream/promises'
import type {Readable} from 'node:stream'
import {S3Client,GetObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3'
import {Upload} from '@aws-sdk/lib-storage'
import {env} from '@/lib/env'

export interface StorageDriver {
 put(key:string, path:string, contentType:string):Promise<void>
 read(key:string):Promise<Readable>
 remove(key:string):Promise<void>
}
function localPath(key:string) {
 if(!/^(?:orders|logos)\/[0-9a-f-]{36}(?:-[0-9a-f-]{36})?(?:\.pdf|\.png)?$/.test(key)) throw Error('Invalid storage key.')
 return resolve(env().UPLOAD_DIR,key)
}
const local:StorageDriver={
 async put(key,path){const target=localPath(key);await mkdir(dirname(target),{recursive:true});await rename(path,target)},
 async read(key){const path=localPath(key);await access(path);return createReadStream(path)},
 async remove(key){await rm(localPath(key),{force:true})},
}
let remote: StorageDriver | undefined
export function storage() {
 const config=env()
 if(config.STORAGE_DRIVER==='local') return local
 if(remote) return remote
 const s3=new S3Client({region:config.S3_REGION,endpoint:config.S3_ENDPOINT||undefined,forcePathStyle:Boolean(config.S3_ENDPOINT),
  credentials:config.S3_ACCESS_KEY&&config.S3_SECRET_KEY?{accessKeyId:config.S3_ACCESS_KEY,secretAccessKey:config.S3_SECRET_KEY}:undefined})
 const bucket=config.S3_BUCKET
 remote={
  async put(key,path,contentType){await new Upload({client:s3,params:{Bucket:bucket,Key:key,Body:createReadStream(path),ContentType:contentType}}).done()},
  async read(key){const result=await s3.send(new GetObjectCommand({Bucket:bucket,Key:key}));if(!result.Body) throw Error('Missing object.');return result.Body as Readable},
  async remove(key){await s3.send(new DeleteObjectCommand({Bucket:bucket,Key:key}))},
 }
 return remote
}
export const thumbKey=(pdfKey:string)=>pdfKey.replace(/\.pdf$/,'.png')
export async function removeDocument(storageKey:string|null,convertedKey:string|null){
 if(storageKey)await storage().remove(storageKey)
 if(convertedKey){
  await storage().remove(convertedKey)
  await storage().remove(thumbKey(convertedKey))
 }
}
export async function temporaryDir() {
 const path=resolve(env().UPLOAD_DIR,'.tmp')
 await mkdir(path,{recursive:true,mode:0o700})
 return path
}
export async function disk() {
 const fs=await statfs(await temporaryDir())
 return {free:fs.bavail*fs.bsize,total:fs.blocks*fs.bsize,used:1-fs.bavail/fs.blocks}
}
export async function materialize(key:string,path:string) {
 await pipeline(await storage().read(key),createWriteStream(path,{flags:'wx',mode:0o600}))
}
export async function staleLocalObjects(before:Date) {
 const root=resolve(env().UPLOAD_DIR)
 const result:string[]=[]
 for (const folder of ['orders','logos','.tmp']) {
  const names=await readdir(resolve(root,folder)).catch(()=>[] as string[])
  for (const name of names) {
   const key=folder+'/'+name, path=resolve(root,key)
   const info=await stat(path).catch(()=>null)
   if(!info || info.mtime>=before) continue
   if(folder==='.tmp') {await rm(path,{recursive:true,force:true});continue}
   if(env().STORAGE_DRIVER==='local') result.push(key)
  }
 }
 return result
}
