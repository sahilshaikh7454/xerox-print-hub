import {createReadStream} from 'node:fs'
import type {Readable} from 'node:stream'
import {S3Client,GetObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3'
import {Upload} from '@aws-sdk/lib-storage'
import type {env} from '@/lib/env'
import type {StorageDriver} from './storage'
export function remoteStorage(config:ReturnType<typeof env>):StorageDriver{
 const s3=new S3Client({region:config.S3_REGION,endpoint:config.S3_ENDPOINT||undefined,forcePathStyle:Boolean(config.S3_ENDPOINT),
  credentials:config.S3_ACCESS_KEY&&config.S3_SECRET_KEY?{accessKeyId:config.S3_ACCESS_KEY,secretAccessKey:config.S3_SECRET_KEY}:undefined})
 const bucket=config.S3_BUCKET
 return {
  async put(key,path,contentType){await new Upload({client:s3,params:{Bucket:bucket,Key:key,Body:createReadStream(path),ContentType:contentType}}).done()},
  async read(key){const result=await s3.send(new GetObjectCommand({Bucket:bucket,Key:key}));if(!result.Body)throw Error('Missing object.');return result.Body as Readable},
  async remove(key){await s3.send(new DeleteObjectCommand({Bucket:bucket,Key:key}))},
 }
}
