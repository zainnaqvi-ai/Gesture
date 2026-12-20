import {mkdirSync} from 'node:fs'
mkdirSync('.validation',{recursive:true})
import {measure} from './interface-metrics.mjs'
import {chromium} from 'playwright-core'
import {compose} from '../netlify/functions/compose.mjs'
import {needsClarification} from '../src/lexicon.mjs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:1360,height:870}})
 const mark=await measure(p,browser,process.env.GESTURE_STAGE)
 const errors=[]
 const outage=process.argv.includes('--speech-outage')
 const cachedSpeech=process.argv.includes('--cached-speech')
 const leftWater=process.argv.includes('--left-water')
 let speechPosts=0
 let compositionPosts=0
 await p.route('**/api/compose',async r=>{
  compositionPosts++
  const {ids}=r.request().postDataJSON()
  const suggestion=leftWater?{en:'I need water.',ur:'مجھے پانی کی ضرورت ہے۔'}:
   {en:'Hello! I need help.',ur:'ہیلو! مجھے مدد کی ضرورت ہے۔'}
  const send=async()=>Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({candidates:[suggestion]})}}]})
  const json=await compose(ids,false,'plain','mock',send,true,needsClarification(ids))
  assert.equal(json.source,'mock')
  return r.fulfill({json})
 })
 await p.route('**/api/speech',r=>{
  if(r.request().method()==='GET')return r.fulfill({json:{enabled:outage||cachedSpeech}})
  speechPosts++
  assert.equal(r.request().postDataJSON().voice,'sarah')
  assert.equal(r.request().postDataJSON().approved,true)
  if(cachedSpeech)return r.fulfill({path:'public/runtime/voice/v3-ur-0.wav',contentType:'audio/mpeg'})
  return r.fulfill({status:503,body:''})
 })
 p.on('pageerror',e=>errors.push(e.message))
 const url=process.env.GESTURE_URL||(process.env.GESTURE_DEV||'http://127.0.0.1:5180/')
 await p.addInitScript(()=>{
  window.__gestureMetrics={frames:[],results:[]}
  window.cameraRequests=0
  window.syntheticStream=()=>{
   const c=document.createElement('canvas');c.width=640;c.height=480
   const ctx=c.getContext('2d')
   const timer=setInterval(()=>{ctx.fillStyle='#243043';ctx.fillRect(0,0,640,480);ctx.fillStyle='#7986aa';ctx.fillRect(performance.now()/12%600,90,25,30)},33)
   const stream=c.captureStream(30)
   window.testStream=stream
   return stream
  }
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   window.cameraRequests++
   return window.syntheticStream()
  }})
 })
 // Replay archived training landmarks through the actual ONNX model, replacing only the camera tracker.
 const fixture=async route=>route.fulfill({contentType:'application/javascript',body:`
 const loaded=fetch('/runtime/examples.bin').then(r=>r.arrayBuffer()).then(b=>new Float32Array(b))
 let frame=0
 onmessage=async({data:{id,image}})=>{
  image?.close()
  const examples=await loaded
  const offset=frame%54
  const index=${leftWater?'[4,3]':'[0,3,2,2,5]'}[Math.floor(frame/54)]
  const begin=(index*60+Math.floor(offset*60/33))*126
  const row=offset<33&&index!==undefined?examples.slice(begin,begin+126):new Float32Array(126)
  if(index===4&&row.subarray(63).some(Boolean)){
   row.copyWithin(0,63)
   row.fill(0,63)
   for(let i=0;i<63;i+=3)row[i]=1-row[i]
  }
  if(id>2)frame++
  postMessage({id,row,ms:1})
 }`})
 await p.route('**/tracker.js',fixture)
 await p.goto(url);p.setDefaultTimeout(17000)
 const btn=name=>p.getByRole('button',{name,exact:true})
 const click=name=>btn(name).click()
 await mark('home')
 await btn('Start Signing').focus()
 await p.keyboard.press('Enter')
 assert.equal(await p.evaluate(()=>window.cameraRequests),0)
 await click('Allow camera access')
 await btn('Finish signing').waitFor()
 assert.equal(await p.evaluate(()=>window.cameraRequests),1)
 assert.equal(await p.evaluate(()=>window.spec.width),40)
 assert.equal(await p.locator('.sculpture').count(),0)
 await p.locator('.strip button').nth(leftWater?1:4).waitFor({timeout:30000})
 await mark('signing')
 await p.screenshot({path:'.validation/signing.png'})
 await click('Finish signing')
 await btn('Compose message').waitFor()
 assert.equal(await p.evaluate(()=>window.testStream.active),false)
 const labels=await p.locator('.strip button').allTextContents()
 console.log('Landmark replay count',labels.length)
 assert.deepEqual(labels,leftWater?['Water','Need']:['Hello','Need','Help','Help','Thank you'])
 await click('Sign more')
 await click('Cancel')
 assert.equal(await p.evaluate(()=>window.cameraRequests),1)
 if(!leftWater){
  await click('Remove Thank you')
  await p.locator('.strip button').last().click()
 }
 await mark('compose')
 const start=Date.now()
 await click('Compose message')
 await btn('Yes, use this').waitFor()
 assert.equal(await p.locator('.tools').count(),0)
 await click('Yes, use this')
 await p.locator('.result h1').first().waitFor()
 await mark('message')
 console.log('Review through choice to output (ms)',Date.now()-start)
 assert.match(await p.locator('.result h1').first().innerText(),leftWater?/I need water/:/I need (help|assistance)/)
 assert.equal(compositionPosts,1)
 assert.equal(await btn('Play · English').count(),0)
 await click('Approve message')
 await p.mouse.move(0,0)
 await p.waitForTimeout(850);await p.screenshot({path:leftWater?'.validation/water.png':'.validation/message.png'})
 await mark('desktop')
 await p.setViewportSize({width:390,height:844})
 const lang=(name,value)=>p.locator('.result:visible').last().getByRole('combobox',{name,exact:true}).selectOption(value==='English'?'en':'ur')
 await lang('Message language','اردو')
 assert.match(await p.locator('.review>.result h1').innerText(),leftWater?/پانی/:/مدد/)
 await lang('Speech language','اردو')
 assert.equal(await btn('Copy').count(),0)
 await btn('Play · Urdu').waitFor()
 await mark('mobile')
 await click('Full screen')
 assert.equal(await p.locator('dialog h1').getAttribute('dir'),'rtl')
 await lang('Speech language','English')
 await p.getByRole('dialog').getByRole('button',{name:'Play · English'}).waitFor()
 await lang('Speech language','اردو')
 await p.evaluate(()=>document.fonts.ready)
 assert(await p.locator('dialog[open]').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 await p.screenshot({path:'.validation/full.png',animations:'disabled'})
 await p.keyboard.press('Escape')
 await click('Menu');await click('Settings')
 await mark('settings')
 await click('Menu');await click('Signing')
 assert.equal(speechPosts,0)
 await click('Play · Urdu');await btn('Stop').waitFor();await btn('Replay · Urdu').waitFor()
 if(outage){
  assert.equal(speechPosts,1)
  await p.getByText('Cloud voice unavailable. Using local Urdu.').first().waitFor()
  console.log('Simulated cloud outage used local Urdu only after Play')
 }
 await click('Replay · Urdu');await click('Stop')
 assert.equal(speechPosts,outage||cachedSpeech?1:0)
 if(cachedSpeech)assert.equal(await p.getByText(/Cloud voice unavailable/).count(),0)
 await click('Edit signs');await click('Remove Need');await click('Start over')
 assert.equal(errors.length,0,errors.join(','))
 console.log('Correction, clarification, inline audio language, full screen and Urdu speech passed')
 if(!process.argv.includes('--flow-only')){
  await p.unroute('**/tracker.js',fixture)
  await p.setViewportSize({width:1360,height:850});await p.reload()
  await click('Start Signing')
  await btn('Allow camera access').waitFor()
  await mark('start')
  const now=Date.now()
  await click('Allow camera access')
  await btn('Finish signing').waitFor({timeout:150000})
  console.log('Synthetic camera ready (ms)',Date.now()-now)
  await mark('active')
  await p.waitForTimeout(4400)
  await mark('finish')
  const frames=await p.evaluate(()=>window.__gestureMetrics.frames)
  if(frames.length)console.log('Synthetic camera windows',frames.slice(-3))
  await click('Finish signing');await p.getByText('No signs recognized').waitFor()
  await click('Try again');await click('Cancel')
  assert.equal(await p.evaluate(()=>window.cameraRequests),1)
  console.log('Blank camera rejected without composing')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
