import {z} from 'zod'
export const slug = z.string().trim().min(3).max(30).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens.')
export const text = (max: number) => z.string().trim().min(1).max(max)
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email())
export const password = z.string().min(10).max(64).refine(value => new TextEncoder().encode(value).length <= 72, 'Use at most 72 bytes.')
export const phone = z.string().trim().max(24).regex(/^[+0-9 ()-]*$/)
export const shopInput = z.object({name: text(80), slug, phone: phone.optional()})
export const signup = shopInput.extend({fullName: text(80), email, password})
export const papers = ['A4', 'A3', 'Legal', 'Letter'] as const
export const colors = ['bw', 'color'] as const
export const sides = ['single', 'double'] as const
export const options = z.object({
  copies: z.number().int().min(1).max(99).default(1),
  color: z.enum(colors).default('bw'),
  sides: z.enum(sides).default('single'),
  paper: z.enum(papers).default('A4'),
  orientation: z.enum(['portrait', 'landscape']).default('portrait'),
  range: z.string().trim().max(300).default(''),
  perSheet: z.union([z.literal(1), z.literal(2), z.literal(4)]).default(1),
  note: z.string().trim().max(500).default(''),
})
export type PrintOptions = z.infer<typeof options>
export const types = ['pdf','jpg','png','webp','doc','docx','ppt','pptx','xls','xlsx'] as const
export const rules = z.object({
  retention: z.number().int().min(1).max(168).default(24),
  maxFileMb: z.number().int().min(1).max(100).default(25),
  allowed: z.array(z.enum(types)).max(types.length).default([...types]),
  phoneRequired: z.boolean().default(false),
  minimum: z.number().int().min(0).max(100000).default(0),
  sound: z.boolean().default(true),
  desktop: z.boolean().default(false),
  timings: z.object({from: z.iso.time().or(z.literal('')), to: z.iso.time().or(z.literal(''))}).default({from:'',to:''}),
})
export const profile = z.object({
  name: text(80), address: z.string().trim().max(300), phone, greeting: z.string().trim().max(280),
  upiId: z.string().trim().max(100).regex(/^(?:[a-z0-9._-]+@[a-z0-9.-]+)?$/i),
  settings: rules,
  prices: z.array(z.object({paper:z.enum(papers),color:z.enum(colors),sides:z.enum(sides),paise:z.number().int().min(0).max(100000)})).max(16),
  addons: z.array(z.object({name:text(60),paise:z.number().int().min(0).max(100000)})).max(12),
})
export const orderInput = z.object({
  slug, batch: z.uuid(), customerName: text(80), customerPhone: phone.optional(), consent: z.literal(true),
  files: z.array(z.object({id:z.uuid(), options})).min(1).max(30),
  addons: z.array(text(40)).max(12).default([]),
})
export const statuses = ['RECEIVED','PRINTING','READY','COLLECTED','CANCELLED'] as const
export const shopStatuses = ['PENDING','ACTIVE','INACTIVE','SUSPENDED'] as const
export const orderAction = z.discriminatedUnion('action', [
  z.object({action:z.literal('status'), status:z.enum(statuses), reason:z.string().trim().max(280).optional()}),
  z.object({action:z.literal('pay'), method:z.enum(['CASH','UPI'])}),
  z.object({action:z.literal('purge')}),
])
export const platformInput = z.object({
  autoApprove:z.boolean(), verifyEmail:z.boolean(), signupOpen:z.boolean(), maintenance:z.boolean(),
  retention:rules.shape.retention, maxFileMb:rules.shape.maxFileMb, allowed:rules.shape.allowed,
  reserved:z.array(slug).max(200), supportEmail:email.or(z.literal('')), supportPhone:phone, supportWhatsapp:phone,
})
