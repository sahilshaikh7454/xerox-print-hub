import {describe,it,expect} from 'vitest'
import {orderDay,previewable} from './print'
import {orderInput,orderAction,rules,signup} from './schemas'
describe('file inbox validation',()=>{
 it('accepts files without a customer name or phone',()=>{
  const result=orderInput.parse({slug:'test-shop',batch:'9d1c9061-03ac-4af7-bdf3-ed58a4cc02aa',consent:true,files:[{id:'8d1c9061-03ac-4af7-bdf3-ed58a4cc02aa'}]})
  expect(result.customerName).toBe('')
 })
 it('rejects removed payment and print-status actions',()=>{
  expect(orderAction.safeParse({action:'pay',method:'CASH'}).success).toBe(false)
  expect(orderAction.safeParse({action:'status',status:'PRINTING'}).success).toBe(false)
  expect(orderAction.safeParse({action:'purge'}).success).toBe(true)
 })
 it('requires at least one file and consent',()=>{
  expect(orderInput.safeParse({slug:'test-shop',batch:'9d1c9061-03ac-4af7-bdf3-ed58a4cc02aa',consent:false,files:[]}).success).toBe(false)
 })
 it('rolls the counter at midnight in India',()=>{
  expect(orderDay(new Date('2026-11-29T18:29:59Z'))).toBe('2026-11-29')
  expect(orderDay(new Date('2026-11-29T18:30:00Z'))).toBe('2026-11-30')
 })
 it('identifies previewable PDF and image mime types',()=>{
  expect(previewable('application/pdf')).toBe(true)
  expect(previewable('image/png')).toBe(true)
  expect(previewable('application/vnd.openxmlformats-officedocument.wordprocessingml.document')).toBe(false)
 })
 it('defaults autoDeleteMinutes to 0 and accepts minute presets',()=>{
  expect(rules.parse({}).autoDeleteMinutes).toBe(0)
  expect(rules.parse({autoDeleteMinutes:3}).autoDeleteMinutes).toBe(3)
  expect(rules.parse({autoDeleteMinutes:5}).autoDeleteMinutes).toBe(5)
 })
 it('rejects passwords too large for bcrypt',()=>expect(signup.safeParse({name:'Store',fullName:'Owner',slug:'demo-shop',email:'owner@example.com',password:'ह'.repeat(25)}).success).toBe(false))
})
