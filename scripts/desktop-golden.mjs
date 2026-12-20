// Run with a Vite development server. No physical camera or network inference.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
const url=process.env.GESTURE_DEV||'http://127.0.0.1:5180/'
try{
 const p=await browser.newPage({reducedMotion:'reduce',viewport:{width:1360,height:840}})
 await p.route('**/api/**',r=>r.fulfill({json:{enabled:false}}))
 // Reproduce the reported wide, touch-only desktop before loading Studio.
 await p.addInitScript(()=>{
  const media=window.matchMedia.bind(window)
  window.matchMedia=q=>{
   const result=media(q)
   if(q.includes('pointer:')||q.includes('hover:'))
    Object.defineProperty(result,'matches',{value:q.includes('coarse')||q.includes('hover: none')})
   return result
  }
 })
 const workers=[]
 await p.route('**/desktop/tracker.js',r=>{
  workers.push(r.request().url())
  return r.fulfill({contentType:'application/javascript',body:`
   onmessage=({data:{id,image}})=>{
    image?.close()
    const row=new Float32Array(126)
    // Both hands in turn, then an empty scene.
    if(id>2&&id<=62){
     const offset=id<=32?0:63
     for(let i=0;i<21;i++){
      row[offset+i*3]=(offset ? .6 : .2)+i*.01
      row[offset+i*3+1]=.35+i*.01
     }
    }
    postMessage({id,row,ms:1})
   }`})
 })
 await p.addInitScript(()=>{
  const orig=CanvasRenderingContext2D.prototype.setLineDash
  window.guide=false
  CanvasRenderingContext2D.prototype.setLineDash=function(parts){
   if(parts.length&&this.canvas.closest?.('.camera'))window.guide=true
   return orig.call(this,parts)
  }
  navigator.mediaDevices.getUserMedia=async c=>{
   window.constraints=c
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480
   setInterval(()=>canvas.getContext('2d').fillRect(0,0,640,480),40)
   return canvas.captureStream(25)
  }
 })
 for(const query of ['','?desktop=original','?debug=1']){
  await p.goto(url+query)
  assert(await p.evaluate(async()=> (await import('/src/camera.ts')).restored))
  await p.getByRole('button',{name:'Start Signing'}).click()
  await p.getByRole('button',{name:'Allow camera access'}).click()
  await p.getByRole('button',{name:'Finish signing'}).waitFor({timeout:15000})
  assert.equal(await p.locator('.mobileFeed').count(),0)
  assert.match(await p.locator('.controls').innerText(),/Lower your hands between signs/)
  assert(await p.locator('.camera').evaluate(el=>{
   const v=el.querySelector('video')
   return getComputedStyle(v).objectFit==='contain' && el.clientWidth>el.clientHeight*v.videoWidth/v.videoHeight
  }))
  assert.deepEqual(await p.evaluate(()=>window.constraints),{video:{width:{ideal:640},height:{ideal:480},aspectRatio:{ideal:4/3},facingMode:{ideal:'user'},frameRate:{ideal:30}},audio:false})
  for(const side of [0,1,2]){
   await p.waitForFunction(side=>{
    const c=document.querySelector('.feed canvas')
    if(!c)return false
    const pixels=c.getContext('2d').getImageData(0,0,640,480).data
    if(side===2)return !pixels.some(Boolean)&&document.querySelector('.feedback').innerText.includes('Ready to sign')
    for(let i=0;i<pixels.length;i+=4){
     if(pixels[i]===(side?103:163)&&pixels[i+1]===(side?242:197)&&pixels[i+2]===(side?213:255)&&pixels[i+3]===255)
      return (i/4%640<320?0:1)===side
    }
    return false
   },side,{timeout:8000})
   assert.equal(await p.locator('.calibration,.diagnosticActions').count(),0)
   assert.equal(await p.locator('.diagnostics').count(),0)
   assert(!await p.evaluate(()=>window.guide||[...document.querySelectorAll('.camera,.camera *')].some(e=>
    [null,'::before','::after'].some(p=>getComputedStyle(e,p).borderStyle.includes('dashed')))))
  }
  assert.equal(await p.getByText(/calibrat|please sign again|try again/i).count(),0)
 }
 assert(workers.length>=2)
 // A touch-capable laptop can report either a coarse or fine primary pointer.
 // Test cold entry on a narrow window and a resize while the route is active.
 for(const [width,height,coarse,mouse,desktop,hover=mouse&&!coarse] of [
  [1536,864,true,false,true],[1366,768,true,false,true],[1366,768,true,true,true],[1366,768,true,false,true,true],[1366,768,false,true,true],
  [412,915,true,false,false],[915,412,true,true,false],[820,1180,true,false,false]
 ]){
  const tab=await browser.newPage({screen:{width,height},viewport:{width:390,height:740},hasTouch:true,reducedMotion:'reduce'})
  await tab.route('**/api/**',r=>r.fulfill({json:{enabled:false}}))
  await tab.addInitScript(({coarse,mouse,hover})=>{
   const media=window.matchMedia.bind(window)
   const values={'(pointer: coarse)':coarse,'(pointer: fine)':!coarse,'(any-pointer: coarse)':true,
    '(any-pointer: fine)':mouse,'(any-hover: hover)':hover}
   window.matchMedia=query=>{
    const result=media(query)
    if(query in values)Object.defineProperty(result,'matches',{value:values[query]})
    return result
   }
  },{coarse,mouse,hover})
  await tab.goto(url)
  const route=()=>tab.evaluate(async()=> (await import('/src/camera.ts')).restored)
  assert.equal(await route(),desktop)
  // Compare both entries with the same screen before Playwright resizes it.
  await tab.goto(url+'?desktop=original')
  assert.equal(await route(),desktop)
  await tab.setViewportSize({width:1100,height:650})
  assert.equal(await route(),desktop)
  await tab.close()
 }
 await p.goto(url+'?desktop=v107')
 assert.equal(await p.evaluate(async()=> (await import('/src/camera.ts')).restored),true)
 console.log('Desktop constraints, blue and green overlays, hand loss, no guide/calibration, debug gating and fixed Version B desktop routing passed')
}finally{await browser.close()}
