import {describe,it,expect} from 'vitest'
import {defaultPrices,orderDay,pageIndices,quote} from './print'
import {options,signup} from './schemas'
describe('print options and pricing',()=>{
 it('de-duplicates ranges in the selected order',()=>expect(pageIndices('3,1-3, 5',5)).toEqual([2,0,1,4]))
 it('rejects invalid and out-of-range pages',()=>{
  for(const range of ['0','1-8','4-2','2.5','3,','-3'])expect(()=>pageIndices(range,5)).toThrow()
 })
 it('charges printed sides after layout, times copies',()=>{
  const result=quote(5,options.parse({copies:2,color:'color',sides:'double',perSheet:2,range:'1-5'}),defaultPrices)
  expect(result).toEqual({pages:6,amount:6000,colorPages:6})
 })
 it('rolls the counter at midnight in India',()=>{
  expect(orderDay(new Date('2026-11-29T18:29:59Z'))).toBe('2026-11-29')
  expect(orderDay(new Date('2026-11-29T18:30:00Z'))).toBe('2026-11-30')
 })
 it('rejects passwords too large for bcrypt',()=>expect(signup.safeParse({name:'Store',fullName:'Owner',slug:'demo-shop',email:'owner@example.com',password:'ह'.repeat(25)}).success).toBe(false))
})
