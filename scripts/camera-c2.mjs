// Real production model and tracker, synthetic 640x480 camera, all API routes intercepted.
import {chromium} from 'playwright-core'
import {appendFileSync,mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const mode='c2'

mkdirSync('.validation/c2',{recursive:true})
const log='.validation/c2/'+mode+'.jsonl'
writeFileSync(log,'')
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 for(const visual of ['c',mode,mode,'c','c',mode]){
  const p=await b.newPage({viewport:{width:1360,height:850}})
  p.setDefaultTimeout(15000)
  await p.route('**/api/**',r=>r.fulfill({json:{enabled:false}}))
  await p.addInitScript(()=>{
   const data=window.t={}
   const now=()=>Math.round(performance.now())
   document.addEventListener('click',e=>{
    if(e.target.closest('.intro .primary'))data.start=now()
    if(e.target.closest('.consent .primary'))data.grant=now()
   },true)
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
    data.camera=now()
    const c=document.createElement('canvas');c.width=640;c.height=480
    const ctx=c.getContext('2d')
    setInterval(()=>{ctx.fillStyle='#243043';ctx.fillRect(0,0,640,480);ctx.fillStyle='#7986aa';ctx.fillRect(performance.now()/12%600,90,25,30)},33)
    return c.captureStream(30)
   }})
   window.Worker=class extends Worker{
    constructor(url,...args){
     super(url,...args)
     if(!String(url).includes('tracker.js'))return
     data.worker=now()
     this.addEventListener('message',e=>{
      if(e.data.id===1)data.init=now()
      if(e.data.id===2)data.warm=now()
      if(e.data.id>2) data.frames=(data.frames||0)+1
     })
    }
   }
   new MutationObserver(()=>{
    if(document.querySelector('.capture .controls .primary')){
     data.ready??=now()
     if(!document.querySelector('.journey')&&!document.querySelector('.signing[inert]'))data.controls??=now()
    }
   }).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['inert']})
  })
  await p.goto((process.env.GESTURE_PREVIEW||'http://127.0.0.1:4180/')+'?visual='+visual)
  await p.locator('.intro .primary').waitFor()
  await p.evaluate(()=>document.fonts.ready)
  await p.waitForTimeout(1450)
  const tier=await p.evaluate(()=>[document.documentElement.dataset.quality,!!document.querySelector('.portrait canvas')])
  await p.locator('.intro .primary').click()
  await p.locator('.consent .primary').waitFor()
  assert(!await p.evaluate(()=>window.t.camera))
  await p.locator('.consent .primary').click()
  await p.waitForFunction(()=>window.t.controls>0,null,{timeout:120000})
  const stats=await p.evaluate(async()=>{
   const v=document.querySelector('video'),d=window.t
   const start=performance.now(),first=d.frames||0
   let count=0
   function tick(){count++;v.requestVideoFrameCallback(tick)}
   v.requestVideoFrameCallback(tick)
   await new Promise(done=>setTimeout(done,2400))
   const time=(performance.now()-start)/1000
   const model=performance.getEntriesByType('resource').find(e=>e.name.endsWith('.onnx'))
   return {prompt:d.grant-d.start,camera:d.camera-d.grant,worker:d.worker-d.grant,init:d.init-d.worker,warm:d.warm-d.init,
    modelDownload:Math.round(model?.duration||0),ready:d.ready-d.grant,controls:d.controls-d.grant,
    fps:+(count/time).toFixed(1),tracking:+(((d.frames||0)-first)/time).toFixed(1),decorative:!!document.querySelector('.journey,.portrait')}
  })
  assert.equal(stats.decorative,false)
  const line=JSON.stringify({visual,tier,...stats})
  appendFileSync(log,line+'\n');console.log(line)
  await p.close()
 }
}finally{await b.close()}
