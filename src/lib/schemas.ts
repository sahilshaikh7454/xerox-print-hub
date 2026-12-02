import {z} from 'zod'
export const slug = z.string().trim().min(3).max(30).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens.')
export const text = (max: number) => z.string().trim().min(1).max(max)
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email())
export const password = z.string().min(10).max(64).refine(value => new TextEncoder().encode(value).length <= 72, 'Use at most 72 bytes.')
export const phone = z.string().trim().max(24).regex(/^[+0-9 ()-]*$/)
export const shopInput = z.object({name: text(80), slug, phone: phone.optional()})
export const signup = shopInput.extend({fullName: text(80), email, password})
export const types = ['pdf','jpg','png','webp','doc','docx','ppt','pptx','xls','xlsx'] as const
export const rules = z.object({
  retention: z.number().int().min(1).max(168).default(24),
  autoDeleteMinutes: z.number().int().min(0).max(10080).default(0),
  maxFileMb: z.number().int().min(1).max(100).default(25),
  allowed: z.array(z.enum(types)).max(types.length).default([...types]),
  timings: z.object({from: z.iso.time().or(z.literal('')), to: z.iso.time().or(z.literal(''))}).default({from:'',to:''}),
})
export const profile = z.object({
 name:text(80),address:z.string().trim().max(300),phone,greeting:z.string().trim().max(280),settings:rules,
})
export const orderInput = z.object({
 slug,batch:z.uuid(),customerName:z.string().trim().max(80).default(''),customerPhone:phone.optional(),consent:z.literal(true),
 files:z.array(z.object({id:z.uuid()})).min(1).max(30),
})
export const shopStatuses = ['PENDING','ACTIVE','INACTIVE','SUSPENDED'] as const
export const orderAction = z.object({action:z.literal('purge')})
export const platformInput = z.object({
  autoApprove:z.boolean(), verifyEmail:z.boolean(), signupOpen:z.boolean(), maintenance:z.boolean(),
  retention:rules.shape.retention, maxFileMb:rules.shape.maxFileMb, allowed:rules.shape.allowed,
  reserved:z.array(slug).max(200), supportEmail:email.or(z.literal('')), supportPhone:phone, supportWhatsapp:phone,
})
