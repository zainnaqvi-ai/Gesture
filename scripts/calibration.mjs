// Opt-in, real tracker comparison on a synthetic positive-only stream.
// Local software rendering can legitimately miss every phone acceptance gate.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {selectProfile,candidates} from '../src/profile.mjs'
const url=process.env.GESTURE_PREVIEW||'http://127.0.0.1:4180/'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:392,height:760},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 await p.route('**/api/**',r=>r.fulfill({json:{enabled:false}}))
 await p.goto(url)
 const key=selectProfile(true,392,760,true).key
 await p.evaluate(async()=>{
  const image=new Image();image.src='/hand-check.jpg';await image.decode()
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async({video})=>{
   window.requested=video
   const c=document.createElement('canvas');c.width=720;c.height=960
   const context=c.getContext('2d'),stream=window.camera=c.captureStream(30)
   const timer=setInterval(()=>{if(!stream.active)clearInterval(timer);else context.drawImage(image,0,60,216,288,0,0,720,960)},33)
   return stream
  }})
 })
 p.setDefaultTimeout(100000)
 await p.locator('.intro .primary').tap()
 await p.locator('.consent .primary').tap()
 await p.locator('.calibration').waitFor()
 assert.equal(await p.evaluate(()=>window.requested.aspectRatio.ideal),.75)
 await p.getByText('Start calibration',{exact:true}).tap()
 await p.getByText('Retry calibration',{exact:true}).waitFor({timeout:400000})
 console.log(await p.locator('.calibration').innerText())
 assert.equal(await p.locator('.strip button').count(),0)
 const text=await p.locator('.calibration').innerText()
 for(const item of candidates)assert(text.includes(item.id))
 assert.equal(await p.evaluate(k=>!!localStorage.getItem(k),key),text.includes('Selected '))
 await p.locator('[data-skip]').tap()
 await p.locator('.capture .controls .primary').waitFor()
 const saved=await p.evaluate(k=>localStorage.getItem(k),key)
 assert(saved===null||candidates.some(c=>c.id===saved))
 await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
 await p.waitForFunction(()=>!window.camera.active)
 await p.locator('header .mobile').tap()
 await p.getByText('Settings',{exact:true}).first().tap()
 await p.getByText('Calibrate camera').tap()
 await p.locator('.consent .primary').waitFor()
 assert.equal(await p.evaluate(()=>window.camera.active),false)
 await p.locator('.consent .primary').tap()
 await p.getByText('Start calibration',{exact:true}).waitFor()
 console.log('Consent, isolation, cache and menu retry passed')
}finally{await browser.close()}
