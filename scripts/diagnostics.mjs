// Local, camera-free production check. No providers, frames or private data leave the page.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const url=process.env.GESTURE_PREVIEW||'http://127.0.0.1:4180/'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 for(const mode of (process.argv.length>2?process.argv.slice(2):['desktop','worker','cpu','asset','missing'])){
  const mobile=mode!=='desktop'
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.name))
  p.setDefaultTimeout(95000)
  await p.route('**/api/**',r=>r.fulfill({json:{enabled:false}}))
  if(mode==='asset')await p.route('**/*.onnx',r=>r.fulfill({status:404,body:''}))
  if(mode==='missing')await p.route('**/hand-check.jpg',r=>r.fulfill({status:404,body:''}))
  await p.addInitScript(mobile=>{
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
    const c=document.createElement('canvas')
    c.width=mobile?480:640;c.height=mobile?640:480
    const ctx=c.getContext('2d'),stream=window.mock=c.captureStream(24)
    const track=stream.getVideoTracks()[0]
    const settings=track.getSettings.bind(track)
    track.getSettings=()=>({...settings(),deviceId:'SECRET',groupId:'PRIVATE'})
    let i=0
    const timer=setInterval(()=>{
     if(!stream.active){clearInterval(timer);return}
     ctx.fillStyle='rgb('+(i++%200)+',120,120)';ctx.fillRect(0,0,c.width,c.height)
    },42)
    return stream
   }})
  },mobile)
  try{
   await p.goto(url+(mobile?'?diagnostics=1':'?debug=1'))
   await p.locator('.intro .primary').click()
   await p.locator('.consent .primary').click()
   if(mode!=='asset'){
    if(mobile)await p.locator('[data-skip]').click()
    await p.locator('.capture .controls .primary').waitFor()
    if(['cpu','worker'].includes(mode)){
     await p.locator('.trackingTip button').filter({hasText:'Try hand-only'}).click()
     await p.waitForFunction(()=>document.querySelector('.diagnostics')?.innerText.includes('Hands · Worker')&&document.querySelector('.capture .controls .primary'))
     if(mode==='cpu'){
      await p.getByText('Try CPU tracking').click()
      await p.waitForFunction(()=>document.querySelector('.diagnostics')?.innerText.includes('Hands · Compatibility · CPU')&&document.querySelector('.capture .controls .primary'))
     }
    }
    await p.waitForFunction(()=>/[1-9]\d* changes/.test(document.querySelector('.diagnostics')?.innerText.split('Previous tracker')[0]??''))
    await p.getByText('Stop camera and run self-test').click()
   }
   await p.locator('.idleCamera').waitFor()
   await p.getByText('Copy report').click()
   const report=await p.evaluate(()=>window.copied)
   assert.doesNotMatch(report,/SECRET|PRIVATE|https?:|hello|\.jpg/i)
   assert.equal(await p.evaluate(()=>window.mock.active),false)
   assert.equal(await p.locator('.strip button').count(),0)
   assert.deepEqual(errors,[])
   if(mode==='asset'){
    assert.match(report,/failed · asset load or integrity/)
    console.log('Asset failure visible')
   }else{
    console.log(mode,report.split('\n')[1],report.split('\n')[2])
    assert.match(report,mode==='missing'?/Tracker ERROR · image decode/:/Tracker PASS/)
    assert.match(report,/ONNX PASS/)
    assert.match(report,/Fixture ONNX calls 1/)
    assert.match(report,/Live ONNX calls 0/)
    assert.match(report,/usable 0/)
    assert.match(report,/ONNX ready · WASM threads 1/)
    assert.doesNotMatch(report,/detector unavailable/)
   }
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }catch(e){
   console.log(mode,errors,(await p.locator('.diagnostics').allTextContents())[0]?.slice(0,1200))
   throw e
  }finally{await p.close()}
 }
}finally{await browser.close()}
