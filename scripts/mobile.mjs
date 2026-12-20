// Chrome mobile emulation, synthetic portrait stream. No camera or provider access.
// Replay tests the transport, overlay and classifier. Blank checks use real Holistic.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const url=process.env.GESTURE_PREVIEW||'http://127.0.0.1:4180/'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 for(const mode of (process.argv.length>2?process.argv.slice(2):['stall','bitmap','worker','compatibility','late-error'])){
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
  const errors=[]
  p.setDefaultTimeout(20000)
  p.on('pageerror',e=>errors.push(e.name))
  await p.route('**/api/**',r=>r.fulfill({json:{enabled:false}}))
  const replay=['stall','bitmap'].includes(mode)
  if(replay||mode==='late-error')await p.route('**/tracker.js',r=>r.fulfill({contentType:'application/javascript',body:`
   const clip=fetch('/runtime/examples.bin').then(r=>r.arrayBuffer()).then(b=>new Float32Array(b))
   let i=0
   onmessage=async({data:{id,image}})=>{
    if(id>2&&(${mode==='late-error'}||image.width!==480||image.height!==640)){
     image.close();postMessage({id,error:'Frame rejected'});return
    }
    image?.close()
    const start=Math.floor(i*60/33)*126
    const row=id>2&&i++<33?(await clip).slice(start,start+126):new Float32Array(126)
    postMessage({id,row,ms:1})
   }`}))
  await p.addInitScript(mode=>{
   if(mode==='compatibility')window.OffscreenCanvas=undefined
   if(mode==='stall')HTMLVideoElement.prototype.requestVideoFrameCallback=()=>1
   if(mode==='bitmap'){
    const bitmap=window.createImageBitmap
    window.createImageBitmap=(src,...args)=>src instanceof HTMLVideoElement?Promise.reject(new DOMException('Unsupported','NotSupportedError')):bitmap(src,...args)
   }
   window.requests=0
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
    window.requests++
    const c=document.createElement('canvas');c.width=720;c.height=960
    const ctx=c.getContext('2d')
    window.stream=c.captureStream(30)
    setInterval(()=>{ctx.fillStyle='#242626';ctx.fillRect(0,0,720,960)},33)
    return window.stream
   }})
  },mode)
  await p.goto(url)
  await p.locator('.intro .primary').tap()
  await p.locator('.consent .primary').waitFor()
  assert.equal(await p.evaluate(()=>window.requests),0)
  await p.locator('.consent .primary').tap()
  try{
   await p.waitForFunction(()=>document.querySelector('.capture .controls .primary,.idleCamera [role=alert]'),null,{timeout:replay?13000:95000})
   assert(await p.locator('.capture .controls .primary').count())
   assert.equal(await p.evaluate(()=>window.spec.width),40)
   if(replay){
    await p.waitForFunction(()=>document.querySelector('.feed canvas').getContext('2d').getImageData(0,0,640,850).data.some(Boolean))
    await p.locator('.strip button').first().waitFor()
    assert.equal(await p.locator('.strip button').first().innerText(),'Hello')
   }else assert.equal(await p.locator('.strip button').count(),0)
   await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
   await p.waitForFunction(()=>!window.stream.active)
   assert.equal(await p.evaluate(()=>window.requests),1)
   assert.deepEqual(errors,[])
   console.log(mode,'passed',replay?'overlay + Hello':'real blank frame','and blur shutdown')
  }catch(e){
   console.log(mode,e.name,await p.evaluate(()=>({playing:!document.querySelector('video')?.paused,active:window.stream.active,ready:!!document.querySelector('.capture .controls .primary'),alert:!!document.querySelector('.idleCamera [role=alert]'),labels:document.querySelector('.strip')?.innerText?.slice(0,22)})),errors)
   process.exitCode=1
  }finally{await p.close()}
 }
}finally{await browser.close()}
