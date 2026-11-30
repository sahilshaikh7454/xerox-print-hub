import {expect,test,type Page} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {db} from '../src/server/db'
import {env} from '../src/lib/env'
import {storage} from '../src/server/storage'
import {documents as makeDocuments} from '../deploy/fixtures'
import {PDFDocument} from 'pdf-lib'
const pass='Testing-print-shop-42!'
const base=process.env.E2E_BASE_URL||process.env.APP_URL||'http://localhost:3000'
const origin=new URL(base).origin
const originHeader={origin}
const created:string[]=[]
test.afterAll(async()=>{
 const rows=await db.upload.findMany({where:{shop:{owner:{email:{in:created}}}},select:{storageKey:true,convertedKey:true}})
 for(const row of rows)for(const key of [row.storageKey,row.convertedKey])if(key)await storage().remove(key).catch(()=>{})
 await db.user.deleteMany({where:{email:{in:created},role:'SHOPKEEPER'}})
 await db.$disconnect()
})
async function signin(page:Page,email:string,password:string,admin=false){
 await page.goto(admin?'/login?role=admin':'/login')
 if(new URL(page.url()).pathname===(admin?'/admin':'/dashboard'))return
 const form=page.locator('form')
 await form.getByLabel(admin?'Email address':'Email or shop link').fill(email)
 await form.getByLabel('Password',{exact:true}).fill(password)
 await form.getByRole('button',{name:'Sign in',exact:true}).click()
 await expect(page).toHaveURL(new RegExp((admin?'/admin':'/dashboard')+'$'),{timeout:120000})
}
test('public pages stay light on mobile and respect locale',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,colorScheme:'dark'})
 await context.addCookies([{name:'print_theme',value:'dark',url:origin}])
 const page=await context.newPage(),failures:string[]=[]
 page.on('pageerror',error=>failures.push(error.message))
 page.on('console',message=>{if(message.type()==='error')failures.push(message.text())})
 for(const [path,heading] of [['/','Your print shop, made simple.'],['/login','Welcome back'],['/privacy','Privacy'],['/terms','Terms of use']]){
  expect((await page.goto(path))?.status(),path).toBe(200)
  await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible()
  expect(await page.locator('body').evaluate(body=>body.scrollWidth)).toBeLessThanOrEqual(390)
 }
 await expect(page.locator('html')).toHaveAttribute('data-theme','light')
 await page.getByRole('button',{name:'Switch to Hindi'}).click()
 await expect(page.getByRole('heading',{name:'उपयोग की शर्तें'})).toBeVisible()
 expect(failures).toEqual([])
 const health=await context.request.get('/api/health')
 expect((await health.json()).ok).toBe(true)
 await context.close()
})
test('shop signup, order tracking, conversions, access controls and retention',async({browser})=>{
 const fixture=await makeDocuments()
 const id=randomUUID().slice(0,8),slug='e2e-print-'+id,email=slug+'@example.test',other=slug+'-b',otherEmail=other+'@example.test'
 const admin=await browser.newContext(),owner=await browser.newContext(),customer=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),tenant=await browser.newContext()
 const lead=await admin.newPage(),desk=await owner.newPage(),mobile=await customer.newPage(),shopB=await tenant.newPage()
 created.push(email,otherEmail)
 const conf=env()
 await signin(lead,conf.ADMIN_EMAIL,conf.ADMIN_PASSWORD,true)
 const deep=await admin.request.get('/api/health/deep')
 expect((await deep.json()).ok).toBe(true)
 await desk.goto('/login?mode=signup')
 const form=desk.locator('form')
 await form.getByLabel('Full name').fill('Test Operator')
 await form.getByLabel('Shop name').fill('Test Print Shop')
 await form.getByLabel('Shop link').fill(slug)
 await expect(form.getByText('Available',{exact:true})).toBeVisible({timeout:10000})
 await form.getByLabel('Email address').fill(email)
 await form.getByLabel('Password',{exact:true}).fill(pass)
 await form.getByRole('button',{name:'Create shop',exact:true}).click()
 await expect(desk).toHaveURL(/\/dashboard$/, {timeout:120000})
 const info=await db.shop.findUniqueOrThrow({where:{slug}})
 await desk.goto('/dashboard/poster')
 const poster=await owner.request.get('/api/poster/'+slug+'?format=pdf')
 expect(poster.ok()).toBeTruthy()
 expect((await PDFDocument.load(await poster.body())).getPageCount()).toBe(1)
 if(info.status==='PENDING'){
  await mobile.goto('/'+slug)
  await expect(mobile.getByText('This shop is not live yet')).toBeVisible()
  await lead.goto('/admin/shops/'+info.id)
  await lead.getByRole('button',{name:'Approve shop'}).click()
  await expect(lead.getByRole('status').filter({hasText:'Shop updated.'})).toBeVisible()
  await signin(desk,email,pass)
 }
 await desk.goto('/dashboard')
 await expect(desk.getByText('Live queue',{exact:true})).toBeVisible({timeout:120000})
 await mobile.goto('/'+slug)
 const defaults=mobile.getByRole('region',{name:'Default print settings'})
 await defaults.getByLabel('Copies',{exact:true}).fill('2')
 const files=[
  {name:'one.pdf',mimeType:'application/pdf',buffer:fixture.pdf},
  {name:'photo.png',mimeType:'image/png',buffer:fixture.png},
  ...(process.env.E2E_SKIP_OFFICE==='1'?[]:[{name:'letter.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:fixture.docx}]),
 ]
 await mobile.getByLabel('Upload documents').setInputFiles(files)
 await expect(mobile.getByRole('button',{name:'Print options for one.pdf'})).toBeVisible({timeout:60000})
 await expect(mobile.getByRole('button',{name:'Print options for photo.png'})).toBeVisible({timeout:60000})
 if(files.length===3)await expect(mobile.getByRole('button',{name:'Print options for letter.docx'})).toBeVisible({timeout:90000})
 await expect(mobile.locator('.file-settings-summary').first()).toContainText('2 copies')
 await defaults.getByLabel('Copies',{exact:true}).fill('1')
 for(const summary of await mobile.locator('.file-settings-summary').all())await expect(summary).toContainText('1 copy')
 await mobile.getByRole('button',{name:'Print options for one.pdf'}).click()
 const printOptions=mobile.getByRole('dialog')
 await printOptions.getByLabel('Copies',{exact:true}).fill('2')
 await printOptions.getByText('More options',{exact:true}).click()
 await printOptions.getByLabel('Page range',{exact:true}).fill('1')
 await mobile.getByRole('button',{name:'Done',exact:true}).click()
 await mobile.getByRole('button',{name:'Print options for photo.png'}).click()
 await printOptions.getByLabel('Colour',{exact:true}).selectOption('color')
 await mobile.getByRole('button',{name:'Done',exact:true}).click()
 await mobile.getByLabel('Your name').fill('Test Customer')
 await mobile.getByRole('checkbox').check()
 const submitted=mobile.waitForResponse(response=>new URL(response.url()).pathname==='/api/orders'&&response.request().method()==='POST')
 await mobile.getByRole('button',{name:'Send to shop'}).click()
 const response=await submitted
 expect(response.status(),await response.text()).toBe(201)
 const placed=await response.json()
 expect(placed.amount).toBe(files.length===3?1600:1400)
 await expect(desk.getByRole('button',{name:new RegExp(placed.code)})).toBeVisible({timeout:3000})
 await expect(mobile.getByRole('heading',{name:placed.code})).toBeVisible()
 const order=await db.order.findUniqueOrThrow({where:{trackingToken:placed.trackingToken},include:{files:true}})
 await desk.getByRole('button',{name:new RegExp(placed.code)}).click()
 await expect(desk.getByRole('dialog')).toBeVisible()
 await expect(desk.getByRole('dialog').getByText('one.pdf')).toBeVisible()
 await desk.getByRole('button',{name:'Preview',exact:true}).first().click()
 await expect(desk.getByTitle('Private file preview')).toBeVisible()
 const file=(await (await owner.request.get('/api/file-link/'+order.files[0].id)).json()).url as string
 expect((await owner.request.get(file)).ok()).toBeTruthy()
 const expired=new URL(file,origin);expired.searchParams.set('expires','1')
 expect((await owner.request.get(expired.href)).status()).toBe(403)
 expect((await admin.request.get('/api/file-link/'+order.files[0].id)).status()).toBe(403)
 await desk.getByRole('link',{name:'Print all files'}).click()
 await expect(desk.getByRole('heading',{name:'Print '+placed.code})).toBeVisible()
 const print=await owner.request.get('/api/print/'+order.id)
 expect(print.ok(),await print.text().catch(()=> '')).toBeTruthy()
 expect((await PDFDocument.load(await print.body())).getPageCount()).toBe(files.length)
 // The real PDF is verified above. Headless browsers cannot open the native
 // PDF print viewer, so simulate that surface while testing the order actions.
 await desk.addInitScript(()=>{window.print=()=>{}})
 await desk.route('**/api/print/'+order.id,async route=>{
  if(route.request().resourceType()==='document')await route.fulfill({contentType:'text/html',body:'<!doctype html><title>Print viewer test</title>'})
  else await route.continue()
 })
 await desk.getByRole('button',{name:'Print now'}).click()
 await expect(desk.getByRole('button',{name:'Mark ready'})).toBeVisible()
 await desk.getByRole('button',{name:'Mark ready'}).click()
 await expect(mobile.locator('[aria-current=step]')).toHaveText('Ready',{timeout:6500})
 await desk.getByRole('link',{name:'Back to order'}).click()
 await desk.getByRole('button',{name:'Paid · cash'}).click()
 await expect(desk.getByText('Paid · Cash')).toBeVisible()
 await desk.getByRole('button',{name:'Mark collected'}).click()
 await expect(mobile.locator('[aria-current=step]')).toHaveText('Collected',{timeout:6500})
 const signup=await tenant.request.post('/api/signup',{headers:originHeader,data:{fullName:'Second Operator',name:'Second Shop',slug:other,email:otherEmail,password:pass}})
 expect(signup.status()).toBe(201)
 const shop=await db.shop.findUniqueOrThrow({where:{slug:other}})
 if(shop.status==='PENDING')expect((await admin.request.post('/api/admin/shops/'+shop.id,{headers:originHeader,data:{action:'status',status:'ACTIVE'}})).ok()).toBeTruthy()
 await signin(shopB,otherEmail,pass)
 for(const endpoint of ['/api/orders/'+order.id,'/api/print/'+order.id,'/api/file-link/'+order.files[0].id,file]){
  expect([403,404],endpoint).toContain((await tenant.request.get(endpoint)).status())
 }
 await lead.goto('/admin/shops/'+info.id)
 await lead.getByRole('button',{name:'Deactivate',exact:true}).click()
 await expect(lead.getByRole('status').filter({hasText:'Shop updated.'})).toBeVisible()
 await mobile.goto('/'+slug)
 await expect(mobile.getByText('This shop is temporarily unavailable')).toBeVisible()
 await expect.poll(async()=>(await owner.request.get('/api/shop/queue')).status(),{timeout:4500}).toBe(401)
 await lead.getByRole('button',{name:'Activate',exact:true}).click()
 await expect(lead.getByRole('status').filter({hasText:'Shop updated.'})).toBeVisible()
 await db.order.update({where:{id:order.id},data:{purgeAfter:new Date(0)}})
 expect((await admin.request.post('/api/cron/cleanup',{headers:{'x-cron-secret':conf.CRON_SECRET}})).ok()).toBeTruthy()
 const purged=await db.order.findUniqueOrThrow({where:{id:order.id},include:{files:true}})
 expect(purged.filesPurgedAt).toBeTruthy()
 expect(purged.files.every(item=>!item.storageKey&&!item.convertedKey)).toBeTruthy()
 await Promise.all([admin.close(),owner.close(),customer.close(),tenant.close()])
})
