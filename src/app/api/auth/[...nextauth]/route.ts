import type {NextRequest} from 'next/server'
import {handlers} from '@/auth'
import {limited,clientIp,errorResponse} from '@/server/http'
async function get(request:NextRequest){try{await limited('auth-get',clientIp(request),180,60);return handlers.GET(request)}catch(error){return errorResponse(error)}}
async function post(request:NextRequest){try{await limited('auth-post',clientIp(request),100,60);return handlers.POST(request)}catch(error){return errorResponse(error)}}
export {get as GET,post as POST}
