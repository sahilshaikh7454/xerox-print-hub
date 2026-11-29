import {PrismaClient} from '@prisma/client'
import pino from 'pino'
const state=globalThis as typeof globalThis & {prismaPrint?:PrismaClient}
export const db=state.prismaPrint ?? new PrismaClient()
state.prismaPrint=db
export const log=pino({level:process.env.LOG_LEVEL??'info',redact:['password','email','token','headers','filename']})
