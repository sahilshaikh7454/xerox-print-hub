import { z } from 'zod'
const blank = z.string().optional().default('')
const secret = z.string().min(32)
const bool = z.enum(['true','false']).default('false').transform(v=>v==='true')
const schema = z.object({
  DOMAIN: z.string().min(1), APP_URL: z.url(), DATABASE_URL: z.string().regex(/^postgres(?:ql)?:\/\//),
  AUTH_SECRET:secret, SIGNING_SECRET:secret, CRON_SECRET:secret, POSTGRES_PASSWORD:blank,
  ADMIN_EMAIL:z.email(), ADMIN_PASSWORD:blank, ADMIN_NAME:z.string().min(1).default('Print Hub Admin'),
  GOOGLE_CLIENT_ID:blank, GOOGLE_CLIENT_SECRET:blank, SMTP_HOST:blank, SMTP_USER:blank, SMTP_PASS:blank,
  SMTP_PORT:z.coerce.number().int().min(1).max(65535).default(587), SMTP_FROM:blank,
  STORAGE_DRIVER:z.enum(['local','s3']).default('local'), UPLOAD_DIR:z.string().default('./.scratch/uploads'),
  S3_ENDPOINT:blank, S3_BUCKET:blank, S3_ACCESS_KEY:blank, S3_SECRET_KEY:blank, S3_REGION:z.string().default('ap-south-1'),
  S3_BACKUP_BUCKET:blank, TURNSTILE_SITE_KEY:blank, TURNSTILE_SECRET:blank,
  MAX_FILE_MB:z.coerce.number().int().min(1).max(100).default(25), MAX_FILES_PER_ORDER:z.coerce.number().int().min(1).max(30).default(10),
  AUTO_APPROVE:bool, SEED_DEMO:bool, BACKUP_KEEP_DAILY:z.coerce.number().int().min(1).default(14),
  BACKUP_KEEP_WEEKLY:z.coerce.number().int().min(1).default(8), TZ:z.string().default('Asia/Kolkata'),
  LOG_LEVEL:z.enum(['fatal','error','warn','info','debug','trace','silent']).default('info'),
  APP_VERSION:z.string().default('1.0.0'), SOFFICE_PATH:z.string().default('soffice'),
  BACKUP_DIR:z.string().default('/data/backups'), TRUST_PROXY:bool, CLAMSCAN_PATH:blank,
}).superRefine((value, ctx)=>{
  if (value.STORAGE_DRIVER==='s3' && !value.S3_BUCKET) ctx.addIssue({code:'custom',path:['S3_BUCKET'],message:'Required for S3 storage.'})
  if (value.S3_ENDPOINT && !z.url().safeParse(value.S3_ENDPOINT).success) ctx.addIssue({code:'custom',path:['S3_ENDPOINT'],message:'Enter an absolute endpoint URL.'})
  try {
    const url=new URL(value.APP_URL)
    if (!['http:','https:'].includes(url.protocol) || url.pathname!=='/' || url.username || url.password || url.search || url.hash) throw Error()
  } catch {
    ctx.addIssue({code:'custom',path:['APP_URL'],message:'Enter an HTTP or HTTPS origin without a path.'})
  }
})
let cached: z.infer<typeof schema> | undefined
export function env() {
  if (cached) return cached
  const result = schema.safeParse({...process.env,APP_URL:process.env.APP_URL|| (process.env.DOMAIN?'https://'+process.env.DOMAIN:undefined), SMTP_PORT:process.env.SMTP_PORT||undefined})
  if (!result.success) throw new Error('Configuration error\n'+result.error.issues.map(i=>i.path.join('.')+' - '+i.message).join('\n'))
  cached=result.data
  return cached
}
