import {expect,test,type Page} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {PDFDocument} from 'pdf-lib'
import {db} from '../src/server/db'
import {env} from '../src/lib/env'
import {documents} from '../deploy/fixtures'
const password='Testing-print-shop-42!'
const base=process.env.E2E_BASE_URL||process.env.APP_URL||'http://localhost:3000',origin=new URL(base).origin
const created:string[]=[]
async function footerUsable(page:Page){
 await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight))
 const footer=page.getByRole('contentinfo')
 await expect(footer.getByRole('link',{name:'Print Hub home'})).toBeInViewport({ratio:1})
 for(const link of await footer.locator('.footer-links a').all()){
  await expect(link).toBeInViewport({ratio:1})
  expect(await link.evaluate(element=>{const box=element.getBoundingClientRect();return element.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))})).toBe(true)
 }
}
async function signin(page:Page,email:string,pass:string,admin=false){
 await page.goto(admin?'/login?role=admin':'/login')
 await page.getByLabel(admin?'Email address':'Email or shop link').fill(email)
 await page.getByLabel('Password',{exact:true}).fill(pass)
 await page.locator('form').getByRole('button',{name:'Sign in',exact:true}).click()
 await expect(page).toHaveURL(new RegExp((admin?'/admin':'/dashboard')+'$'),{timeout:60000})
}
test.afterAll(async()=>{
 await db.user.deleteMany({where:{email:{in:created},role:'SHOPKEEPER'}})
 await db.$disconnect()
})
test('public pages stay light, full width and usable on small screens',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,colorScheme:'dark'})
 await context.addCookies([{name:'print_theme',value:'dark',url:origin}])
 const page=await context.newPage(),errors:string[]=[]
 page.on('pageerror',e=>errors.push(e.message))
 for(const [path,heading] of [['/','Your print shop, made simple.'],['/login','Welcome back'],['/privacy','Privacy'],['/terms','Terms of use']]){
  expect((await page.goto(path))?.status()).toBe(200)
  await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible()
  expect(await page.locator('body').evaluate(body=>body.scrollWidth)).toBeLessThanOrEqual(390)
  await footerUsable(page)
  await expect(page).not.toHaveTitle(/Xerox/)
  await page.setViewportSize({width:320,height:800})
  await footerUsable(page)
  expect(await page.locator('body').evaluate(body=>body.scrollWidth)).toBeLessThanOrEqual(320)
  await page.setViewportSize({width:390,height:844})
 }
 await expect(page.locator('html')).toHaveAttribute('data-theme','light')
 await page.getByRole('button',{name:'Switch to Hindi'}).click()
 await expect(page.getByRole('heading',{name:'उपयोग की शर्तें'})).toBeVisible()
 expect(errors).toEqual([])
 await context.close()
})
test('simple uploads, live inbox, private original files, removed workflows and retention',async({browser})=>{
 const conf=env(),fixture=await documents(),slug='e2e-'+randomUUID().slice(0,8),email=slug+'@example.test'
 const admin=await browser.newContext(),owner=await browser.newContext({viewport:{width:1440,height:1000}}),customer=await browser.newContext({viewport:{width:390,height:844}}),tenant=await browser.newContext()
 const lead=await admin.newPage(),desk=await owner.newPage(),mobile=await customer.newPage(),other=await tenant.newPage()
 created.push(email,slug+'-b@example.test')
 try{
  await signin(lead,conf.ADMIN_EMAIL,conf.ADMIN_PASSWORD,true)
  await desk.goto('/login?mode=signup')
  const form=desk.locator('form')
  await form.getByLabel('Full name').fill('Test Operator')
  await form.getByLabel('Shop name').fill('Simple Print Shop')
  await form.getByLabel('Shop link').fill(slug)
  await expect(form.getByText('Available',{exact:true})).toBeVisible()
  await form.getByLabel('Email address').fill(email)
  await form.getByLabel('Password',{exact:true}).fill(password)
  await form.getByRole('button',{name:'Create shop',exact:true}).click()
  await expect(desk).toHaveURL(/\/dashboard$/,{timeout:60000})
  const shop=await db.shop.findUniqueOrThrow({where:{slug}})
  if(shop.status==='PENDING'){
   expect((await admin.request.post('/api/admin/shops/'+shop.id,{headers:{origin},data:{action:'status',status:'ACTIVE'}})).ok()).toBe(true)
   await signin(desk,email,password)
  }
  await desk.goto('/dashboard')
  await expect(desk.locator('.hub-bar')).toHaveCount(0)
  await expect(desk.getByRole('button',{name:'Uploads open'})).toBeVisible()
  await expect(desk.getByText('Live updates',{exact:true})).toBeVisible()
  const authCookie=(await owner.cookies()).find(cookie=>cookie.name.endsWith('authjs.session-token'))
  expect(authCookie?.expires??0).toBeGreaterThan(Date.now()/1000+60*60*24*30)
  for(const width of [320,390]){
   await desk.setViewportSize({width,height:844})
   expect(await desk.locator('body').evaluate(element=>element.scrollWidth)).toBeLessThanOrEqual(width)
   const nav=desk.getByRole('navigation',{name:'Shop',exact:true})
   expect(await nav.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true)
   await desk.getByLabel('More options').click()
   await expect(nav.getByRole('link',{name:'Help',exact:true})).toBeVisible()
   await expect(nav.getByRole('button',{name:'Sign out'})).toBeVisible()
   await desk.getByLabel('More options').click()
  }
  await desk.setViewportSize({width:1440,height:1000})
  await mobile.goto('/'+slug)
  await expect(mobile.getByRole('button',{name:'Send to shop'})).toBeInViewport({ratio:1})
  await expect(mobile.getByLabel('Name (optional)')).not.toHaveAttribute('required')
  await expect(mobile.getByLabel('Phone (optional)')).not.toHaveAttribute('required')
  expect(await mobile.locator('body').innerText()).not.toMatch(/Estimated total|Print settings|Print options|Paid|Unpaid/)
  const uploadReplies:Record<string,unknown>[]=[]
  mobile.on('response',async response=>{if(response.url().includes('/api/upload?')&&response.request().method()==='POST')uploadReplies.push(await response.json())})
  await mobile.getByLabel('Upload documents').setInputFiles([
   {name:'one.pdf',mimeType:'application/pdf',buffer:fixture.pdf},
   {name:'photo.png',mimeType:'image/png',buffer:await readFile('public/printhub-logo.png')},
   {name:'letter.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:fixture.docx},
  ])
  await expect(mobile.getByRole('button',{name:'Send to shop'})).toBeEnabled({timeout:20000})
  expect(uploadReplies).toHaveLength(3)
  expect(uploadReplies.every(row=>row.status==='READY')).toBe(true)
  for(const width of [320,360,390,768,1440,1920]){
   await mobile.setViewportSize({width,height:800})
   await expect(mobile.getByRole('button',{name:'Send to shop'})).toBeInViewport({ratio:1})
   expect(await mobile.locator('body').evaluate(body=>body.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await mobile.setViewportSize({width:390,height:844})
  await footerUsable(mobile)
  await mobile.screenshot({path:test.info().outputPath('customer-footer-mobile.png'),fullPage:true})
  await expect(mobile.getByRole('button',{name:'Send to shop'})).toBeInViewport({ratio:1})
  const sent=mobile.waitForResponse(response=>response.url().endsWith('/api/orders')&&response.request().method()==='POST')
  await mobile.getByRole('button',{name:'Send to shop'}).click()
  const response=await sent,receipt=await response.json()
  expect(response.status()).toBe(201)
  expect(receipt).not.toHaveProperty('amount')
  await expect(mobile.getByRole('heading',{name:'Files sent!'})).toBeVisible()
  await footerUsable(mobile)
  await expect(desk.getByText('one.pdf',{exact:true})).toBeVisible({timeout:4000})
  const group=desk.locator('.inbox-group').filter({hasText:receipt.code})
  await expect(group.getByRole('heading',{name:'Walk-in customer'})).toBeVisible()
  await expect(group.getByRole('button',{name:'Print',exact:true})).toHaveCount(2)
  await expect(group.getByRole('button',{name:'Delete',exact:true})).toHaveCount(3)
  await expect(group.getByRole('button',{name:'Download',exact:true})).toHaveCount(3)
  await expect(group.getByRole('button',{name:'Preview'})).toHaveCount(0)
  await expect(group.getByRole('button',{name:'Clear files'})).toHaveCount(0)
  await expect(desk.getByRole('region',{name:'Inbox summary'})).toHaveCount(0)
  await expect(desk.locator('.inbox-heading .file-count')).toHaveText('1')
  await expect(mobile.locator('.customer-shop')).toHaveCount(0)
  for(const width of [320,390,768,1440,1920]){
   await desk.setViewportSize({width,height:1000})
   expect(await desk.locator('body').evaluate(element=>element.scrollWidth)).toBeLessThanOrEqual(width)
   if(width>760){const bounds=await desk.getByRole('navigation',{name:'Shop',exact:true}).boundingBox();expect(bounds!.height).toBeGreaterThan(800);expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(1000)}
   await desk.screenshot({path:test.info().outputPath('inbox-'+width+'.png'),fullPage:true})
  }
  const order=await db.order.findUniqueOrThrow({where:{trackingToken:receipt.trackingToken},include:{files:true}})
  expect(await db.job.count({where:{uploadId:{in:order.files.map(file=>file.id)}}})).toBe(0)
  expect(order.files.every(file=>file.convertedKey===null)).toBe(true)
  const pdf=order.files.find(file=>file.mime==='application/pdf')!,office=order.files.find(file=>file.mime.includes('wordprocessingml'))!
  const link=(await (await owner.request.get('/api/file-link/'+pdf.id)).json()).url
  const raw=await owner.request.get(link)
  expect(raw.headers()['content-type']).toBe('application/pdf')
  expect((await raw.body()).equals(fixture.pdf)).toBe(true)
  const invalid=new URL(link,origin);invalid.searchParams.set('expires','1')
  expect((await owner.request.get(invalid.href)).status()).toBe(403)
  expect((await owner.request.get('/api/file-link/'+office.id)).status()).toBe(415)
  const download=(await (await owner.request.get('/api/file-link/'+office.id+'?mode=download')).json()).url
  expect((await (await owner.request.get(download)).body()).equals(fixture.docx)).toBe(true)
  // Print opens the accessible modal directly; stub only the OS print dialog.
  await desk.evaluate(()=>{window.print=()=>{document.documentElement.dataset.printCalled='true'}})
  const pageCount=owner.pages().length,imageRow=group.locator('.inbox-file').filter({hasText:'photo.png'})
  await imageRow.getByRole('button',{name:'Print',exact:true}).click()
  const preview=desk.getByRole('dialog',{name:'File preview: photo.png'})
  await expect(preview).toBeVisible()
  await expect(preview.getByRole('button',{name:'Print now'})).toBeEnabled()
  await expect(desk.locator('html')).toHaveAttribute('data-print-called','true',{timeout:15000})
  for(const width of [320,390,1920]){
   await desk.setViewportSize({width,height:900})
   await expect(preview.getByRole('button',{name:'Close preview'})).toBeInViewport({ratio:1})
   expect(await desk.locator('body').evaluate(element=>element.scrollWidth)).toBeLessThanOrEqual(width)
   await desk.screenshot({path:test.info().outputPath('modal-'+width+'.png')})
  }
  await desk.emulateMedia({media:'print'})
  await expect(preview.getByRole('button',{name:'Print now'})).toBeHidden()
  await expect(preview.getByRole('img',{name:'photo.png'})).toBeVisible()
  expect((await PDFDocument.load(await desk.pdf({format:'A4'}))).getPageCount()).toBe(1)
  await desk.emulateMedia({media:'screen'})
  await desk.keyboard.press('Escape')
  await expect(preview).not.toBeVisible()
  await expect(imageRow.getByRole('button',{name:'Print',exact:true})).toBeFocused()
  expect(owner.pages()).toHaveLength(pageCount)
  await expect(desk).toHaveURL(/\/dashboard$/)
  await group.locator('.inbox-file').filter({hasText:'one.pdf'}).getByRole('button',{name:'Print',exact:true}).click()
  const pdfPreview=desk.getByRole('dialog',{name:'File preview: one.pdf'})
  await expect(pdfPreview.locator('iframe')).toHaveAttribute('src',/^blob:/)
  expect(owner.pages()).toHaveLength(pageCount)
  await pdfPreview.getByRole('button',{name:'Close preview'}).click()
  const detail=await (await owner.request.get('/api/orders/'+order.id)).json()
  for(const field of ['status','amount','paidAt','totalPages','paymentMethod'])expect(detail).not.toHaveProperty(field)
  for(const data of [{action:'pay',method:'CASH'},{action:'status',status:'PRINTING'}])expect((await owner.request.patch('/api/orders/'+order.id,{headers:{origin},data})).status()).toBe(400)
  expect((await tenant.request.post('/api/signup',{headers:{origin},data:{fullName:'Second Owner',name:'Second Shop',slug:slug+'-b',email:slug+'-b@example.test',password}})).status()).toBe(201)
  const second=await db.shop.findUniqueOrThrow({where:{slug:slug+'-b'}})
  if(second.status==='PENDING')await admin.request.post('/api/admin/shops/'+second.id,{headers:{origin},data:{action:'status',status:'ACTIVE'}})
  await signin(other,slug+'-b@example.test',password)
  for(const path of ['/api/orders/'+order.id,'/api/file-link/'+pdf.id,link])expect([403,404]).toContain((await tenant.request.get(path)).status())
  expect((await tenant.request.get('/dashboard/file/'+pdf.id)).status()).toBe(404)
  expect((await admin.request.get('/api/file-link/'+pdf.id)).status()).toBe(403)
  await desk.goto('/dashboard/settings')
  expect(await desk.locator('main').innerText()).not.toMatch(/Price list|Minimum charge|UPI|Require customer phone|Order add-ons/)
  await lead.goto('/admin/orders')
  await expect(lead.locator('.hub-bar')).toHaveCount(0)
  expect(await lead.locator('main').innerText()).not.toMatch(/Unpaid|Payment|Printed sides/)
  for(const width of [320,390]){
   await lead.setViewportSize({width,height:844})
   expect(await lead.locator('body').evaluate(element=>element.scrollWidth)).toBeLessThanOrEqual(width)
   const adminNav=lead.getByRole('navigation',{name:'Administration',exact:true})
   expect(await adminNav.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true)
   await lead.getByLabel('More options').click()
   await expect(adminNav.getByRole('link',{name:'Settings',exact:true})).toBeVisible()
   await expect(adminNav.getByRole('button',{name:'Sign out'})).toBeVisible()
   await lead.getByLabel('More options').click()
  }
  await lead.setViewportSize({width:1280,height:900})
  await mobile.getByRole('button',{name:'Send more files'}).click()
  await mobile.getByLabel('Name (optional)').fill('Named customer')
  await mobile.getByLabel('Phone (optional)').fill('9876543210')
  await mobile.getByLabel('Upload documents').setInputFiles({name:'second.pdf',mimeType:'application/pdf',buffer:fixture.pdf})
  await expect(mobile.getByRole('button',{name:'Send to shop'})).toBeEnabled()
  await mobile.getByRole('button',{name:'Send to shop'}).click()
  await expect(mobile.getByRole('heading',{name:'Files sent!'})).toBeVisible()
  await desk.goto('/dashboard')
  const named=desk.locator('.inbox-group').filter({hasText:'Named customer'})
  await expect(named.getByText('second.pdf',{exact:true})).toBeVisible()
  await desk.getByLabel('Auto-delete timer').selectOption('3')
  await expect(desk.getByText('Auto-delete set to 3 minutes.')).toBeVisible()
  await desk.reload()
  await expect(desk.getByLabel('Auto-delete timer')).toHaveValue('3')
  await expect(named.getByText(/Auto-deletes in/)).toBeVisible()
  await desk.getByLabel('Search customer files').fill('Named customer')
  await expect(desk.locator('.inbox-group')).toHaveCount(1)
  await desk.getByLabel('Clear search').click()
  await expect(desk.locator('.inbox-group')).toHaveCount(2)
  desk.once('dialog',dialog=>void dialog.accept())
  await named.locator('.inbox-file').filter({hasText:'second.pdf'}).getByRole('button',{name:'Delete',exact:true}).click()
  await expect(named).toHaveCount(0)
  // Existing retention and immediate deactivation remain enforced.
  await admin.request.post('/api/admin/shops/'+shop.id,{headers:{origin},data:{action:'status',status:'INACTIVE'}})
  expect((await owner.request.get('/api/shop/queue')).status()).toBe(401)
  await mobile.reload()
  await expect(mobile.getByText('This shop is temporarily unavailable')).toBeVisible()
  await db.order.update({where:{id:order.id},data:{purgeAfter:new Date(0)}})
  expect((await admin.request.post('/api/cron/cleanup',{headers:{'x-cron-secret':conf.CRON_SECRET}})).ok()).toBe(true)
  const cleared=await db.order.findUniqueOrThrow({where:{id:order.id},include:{files:true}})
  expect(cleared.filesPurgedAt).not.toBeNull()
  expect(cleared.files.every(file=>file.storageKey===null)).toBe(true)
 }finally{
  await Promise.all([admin.close(),owner.close(),customer.close(),tenant.close()])
 }
})
