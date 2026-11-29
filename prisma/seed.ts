import 'dotenv/config'
import bcrypt from 'bcryptjs'
import {db} from '../src/server/db'
import {env} from '../src/lib/env'
import {password} from '../src/lib/schemas'
import {defaultPrices} from '../src/lib/print'
import {randomBytes} from 'node:crypto'

async function seed(){
 const e=env(), email=e.ADMIN_EMAIL.toLowerCase()
 const existing=await db.user.findUnique({where:{email}})
 const reset=process.argv.includes('--reset')
 if ((!existing || reset) && !password.safeParse(e.ADMIN_PASSWORD).success) throw Error('ADMIN_PASSWORD must contain at least 10 characters and at most 72 bytes.')
 if (existing && existing.role!=='SUPER_ADMIN') throw Error('ADMIN_EMAIL is already used by a shopkeeper.')
 if (!existing) await db.user.create({data:{email,name:e.ADMIN_NAME,passwordHash:await bcrypt.hash(e.ADMIN_PASSWORD,12),role:'SUPER_ADMIN',emailVerifiedAt:new Date()}})
 else if(reset) await db.user.update({where:{email},data:{passwordHash:await bcrypt.hash(e.ADMIN_PASSWORD,12),sessionVersion:{increment:1},lockedUntil:null,failedLogins:0,disabled:false}})
 if(e.SEED_DEMO && new URL(e.APP_URL).protocol==='http:') {
  const demoHash=await bcrypt.hash(e.ADMIN_PASSWORD,12)
  await db.user.upsert({where:{email:'demo@example.test'},update:{},create:{email:'demo@example.test',name:'Demo Operator',passwordHash:demoHash,emailVerifiedAt:new Date(),shop:{create:{name:'Paper & Ink Demo',slug:'paper-ink-demo',status:'ACTIVE',prices:{create:defaultPrices},orders:{create:{code:'A-1001',day:'2000-01-01',dailySeq:1,trackingToken:randomBytes(32).toString('base64url'),customerName:'Demo Order',totalPages:2,colorPages:0,amount:400,purgeAfter:new Date()}}}}}})
 }
 console.log('Seed complete.')
}
seed().catch(error=>{console.error(error.message);process.exitCode=1}).finally(()=>db.$disconnect())
