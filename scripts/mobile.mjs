// Chrome mobile emulation, synthetic portrait stream. No camera or provider access.
// Replay tests the transport, overlay and classifier. Blank checks use real Holistic.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const url=process.env.GESTURE_PREVIEW||'http://127.0.0.1:4180/'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 for(const mode of (process.argv.length>2?process.argv.slice(2):['stall','bitmap','worker','compatibility','late-error','bitmap-timeout','lifecycle'])){
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
  const errors=[]
  p.setDefaultTimeout(20000)
  p.on('pageerror',e=>errors.push(e.name))
  await p.route('**/api/**',r=>r.fulfill({json:{enabled:false}}))
  const replay=['stall','bitmap','bitmap-timeout'].includes(mode)
  if(replay||mode==='late-error'||mode==='lifecycle')await p.route('**/tracker.js',r=>r.fulfill({contentType:'application/javascript',body:`
   const clip=fetch('/runtime/examples.bin').then(r=>r.arrayBuffer()).then(b=>new Float32Array(b))
   let i=0
   onmessage=async({data:{id,image}})=>{
    if(id>2&&(${mode==='late-error'}||${replay}&&(image.width!==480||image.height!==640))){
     image.close();postMessage({id,error:'Frame rejected'});return
    }
    image?.close()
    const start=Math.floor(i*60/33)*126
    const row=${replay}&&id>2&&i++<33?(await clip).slice(start,start+126):new Float32Array(126)
    postMessage({id,row,ms:1})
   }`}))
  await p.addInitScript(mode=>{
   if(mode==='compatibility')window.OffscreenCanvas=undefined
   if(mode==='stall')HTMLVideoElement.prototype.requestVideoFrameCallback=()=>1
   if(mode.startsWith('bitmap')){
    const bitmap=window.createImageBitmap
    window.createImageBitmap=(src,...args)=>src instanceof HTMLVideoElement?(mode==='bitmap'?Promise.reject(new DOMException('Unsupported','NotSupportedError')):new Promise(()=>{})):bitmap(src,...args)
   }
   window.requests=0
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
    window.requests++
    const c=window.surface=document.createElement('canvas');c.width=720;c.height=960
    const ctx=c.getContext('2d')
    window.stream=c.captureStream(30)
    const stream=window.stream
    const timer=setInterval(()=>{if(!stream.active){clearInterval(timer);return}ctx.fillStyle='#242626';ctx.fillRect(0,0,c.width,c.height)},mode==='lifecycle'?125:33)
    return window.stream
   }})
  },mode)
  await p.goto(url+'?diagnostics=1')
  await p.locator('.intro .primary').tap()
  await p.locator('.consent .primary').waitFor()
  assert.equal(await p.evaluate(()=>window.requests),0)
  await p.locator('.consent .primary').tap()
   await p.locator('[data-skip]').tap({timeout:95000})
  try{
   await p.waitForFunction(()=>document.querySelector('.capture .controls .primary,.idleCamera [role=alert]'),null,{timeout:replay?13000:95000})
   assert(await p.locator('.capture .controls .primary').count())
   assert.equal(await p.evaluate(()=>window.spec.width),40)
   await p.locator('.diagnostics').waitFor()
   if(replay){
    await p.waitForFunction(()=>document.querySelector('.feed canvas').getContext('2d').getImageData(0,0,640,850).data.some(Boolean))
    await p.locator('.strip button').first().waitFor()
    assert.equal(await p.locator('.strip button').first().innerText(),'Hello')
   }else assert.equal(await p.locator('.strip button').count(),0)
   if(mode==='worker'){
    await p.locator('.trackingTip button').tap()
    await p.waitForFunction(()=>document.querySelector('.diagnostics').innerText.includes('Hands · Worker')&&document.querySelector('.capture .controls .primary'),null,{timeout:90000})
    assert.equal(await p.locator('.strip button').count(),0)
   }
   if(mode==='lifecycle'){
    await p.evaluate(()=>{window.surface.width=960;window.surface.height=720})
    await p.waitForFunction(()=>document.querySelector('.diagnostics')?.innerText.includes('960×720 landscape')&&document.querySelector('.feed canvas').height===480)
    await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')))
    await p.waitForFunction(()=>!window.stream.active)
    await p.locator('.idleCamera .primary').tap()
    await p.locator('.consent .primary').tap()
   await p.locator('[data-skip]').tap({timeout:95000})
    await p.locator('.capture .controls .primary').waitFor()
    assert.equal(await p.evaluate(()=>window.stream.active),true)
   }
   await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
   await p.waitForFunction(()=>!window.stream.active)
   assert.equal(await p.evaluate(()=>window.requests),mode==='lifecycle'?2:1)
   assert.deepEqual(errors,[])
   console.log(mode,'passed',replay?'overlay + Hello':mode==='lifecycle'?'rotation, pagehide and restart':'real blank frame','and blur shutdown')
  }catch(e){
   console.log(mode,e.name,await p.evaluate(()=>({playing:!document.querySelector('video')?.paused,active:window.stream.active,ready:!!document.querySelector('.capture .controls .primary'),alert:!!document.querySelector('.idleCamera [role=alert]'),labels:document.querySelector('.strip')?.innerText?.slice(0,22)})),errors)
   process.exitCode=1
  }finally{await p.close()}
 }
}finally{await browser.close()}
