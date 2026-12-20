// Production preview. Hold only the decorative mesh while checking first paint.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
const url=(process.env.GESTURE_PREVIEW||'http://127.0.0.1:4180/')
const dir='.validation/v1'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}})
 const errors=[],files=[]
 page.setDefaultTimeout(12000)
 page.on('pageerror',e=>errors.push(e.name))
 page.on('request',r=>files.push(new URL(r.url()).pathname))
 await page.route('**/api/**',r=>r.fulfill({json:{enabled:false}}))
 await page.addInitScript(()=>{
  sessionStorage.setItem('gesture:visual','c')
  sessionStorage.setItem('gesture:quality-c2','high')
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:()=>{throw Error('Camera without consent')}})
 })
 const expected='data:image/webp;base64,'+readFileSync('src/hand-poster.webp').toString('base64')
 const hand=page.locator('.portrait .immediate')
 for(const first of [true,false]){
  let release
  const wait=new Promise(resolve=>{release=resolve})
  await page.route('**/c2/hand.bin',async r=>{await wait;await r.continue()},{times:1})
  if(first)await page.goto(url)
  else await page.reload()
  await hand.waitFor()
  assert.equal(await hand.getAttribute('src')===expected,true)
  await hand.evaluate(i=>i.decode())
  assert(await page.locator('.intro .primary').isEnabled())
  assert.equal(await page.locator('.portrait [data-lit]').count(),0)
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:dir+'/'+(first?'poster':'refresh')+'.png'})
  release()
  const live=page.locator('.portrait [data-lit] canvas')
  await live.waitFor()
  await page.mouse.move(1024,392)
  await page.waitForFunction(()=>!!document.querySelector('.portrait').style.getPropertyValue('--lookX'))
  await live.evaluate(async c=>{await Promise.all(c.getAnimations().map(a=>a.finished))})
  await page.screenshot({path:dir+'/'+(first?'desktop':'reloaded')+'.png'})
 }
 assert(!files.some(f=>f.endsWith('.webp')||f.endsWith('.png')))
 await page.route('**/c2/hand.bin',r=>r.abort())
 await page.reload()
 await hand.waitFor()
 assert.equal(await hand.getAttribute('src')===expected,true)
 await page.locator('.intro .primary').click()
 // Activate by keyboard while the transition is moving, before consent replaces Skip.
 await page.locator('.skipScene').press('Enter')
 await page.locator('.consent[open]').waitFor()
 await page.keyboard.press('Escape')
 await page.locator('.welcome').waitFor()
 await page.emulateMedia({reducedMotion:'reduce'})
 await page.reload()
 await page.locator('html[data-quality=reduced] .welcome').waitFor()
 assert.equal(await page.locator('.portrait canvas').count(),0)
 assert.equal(await hand.getAttribute('src')===expected,true)
 await page.goto(url+'?visual=c')
 const fallback=page.locator('.sculpture img')
 await fallback.waitFor()
 assert.equal(await fallback.getAttribute('src')===expected,true)
 assert.equal(await page.locator('html[data-spatial=on]').count(),0)
 assert.deepEqual(errors,[])
 console.log('Default, refresh, pointer, mesh failure, consent, reduced motion and static fallback passed')
}finally{await browser.close()}
