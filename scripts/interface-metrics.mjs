// Used only in Playwright. No personal data, real devices or provider calls.
import {readdirSync,statSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
export async function measure(p,browser,stage){
 if(!stage)return async()=>{}
 const dir=join('.validation',stage)
 mkdirSync(dir,{recursive:true})
 const files=readdirSync('dist',{recursive:true}).map(f=>join('dist',f)).filter(f=>statSync(f).isFile())
 const size=(rx,gzip=false)=>files.filter(f=>rx.test(f)).reduce((s,f)=>s+(gzip?gzipSync(readFileSync(f)).length:statSync(f).size),0)
 const metrics={chrome:browser.version(),os:process.platform,dist:size(/./),js:size(/index-.*\.js$/),css:size(/index-.*\.css$/),gzip:size(/index-.*\.(js|css)$/,true),fonts:size(/\.woff2?$/),model:size(/\.onnx$/)}
 const model=await browser.newPage()
 await model.route('**/api/**',r=>r.fulfill({json:{enabled:false}}))
 await model.goto((process.env.GESTURE_DEV||'http://127.0.0.1:5180/')+(process.env.GESTURE_MODE?'?visual='+process.env.GESTURE_MODE:''))
 metrics.devModel=await model.evaluate(async()=>{
  const {initModel}=await import('/src/engine.ts')
  const start=performance.now()
  await initModel()
  return Math.round(performance.now()-start)
 })
 await model.close()
 await p.addInitScript(()=>{
  window.observed={tasks:[],animations:{}}
  document.addEventListener('click',e=>{
   if(!e.target.closest('.consent .primary'))return
   const start=performance.now()
   const observer=new MutationObserver(()=>{
    if(!document.querySelector('.capture .controls .primary'))return
    window.observed.trackerMs=Math.round(performance.now()-start)
    observer.disconnect()
   })
   observer.observe(document,{subtree:true,childList:true})
  },true)
  new PerformanceObserver(list=>{for(const e of list.getEntries())window.observed.tasks.push([e.startTime,e.duration])}).observe({type:'longtask'})
  document.addEventListener('animationstart',e=>{
   const a=e.target.getAnimations().find(a=>a.animationName===e.animationName)
   if(a)window.observed.animations[e.animationName]=a.effect.getComputedTiming().endTime
  })
 })
 return async name=>{
  if(name==='home'){
   await p.evaluate(()=>document.fonts.ready)
   await p.waitForTimeout(1400)
   Object.assign(metrics,await p.evaluate(()=>{
    const resources=[performance.getEntriesByType('navigation')[0],...performance.getEntriesByType('resource').filter(r=>!r.name.includes('/api/'))]
    return {initial:resources.reduce((n,r)=>n+r.decodedBodySize,0),loadedFonts:resources.filter(r=>r.name.includes('.woff')).reduce((n,r)=>n+r.decodedBodySize,0)}
   }))
  }
  if(name==='message'){
   metrics.timings=await p.evaluate(()=>window.observed.animations)
   metrics.messageMs=Date.now()-metrics.composeStart
   delete metrics.composeStart
   return
  }
  if(name==='compose'){metrics.composeStart=Date.now();return}
  if(name==='start'){metrics.cameraStart=Date.now();return}
  if(name==='active'){
   metrics.cameraMs=Date.now()-metrics.cameraStart
   metrics.trackerMs=await p.evaluate(()=>window.observed.trackerMs)
   delete metrics.cameraStart
   await p.evaluate(()=>{
    const v=document.querySelector('video')
    const s=window.sample={start:performance.now(),frames:0,gaps:[]}
    let prev=s.start
    const tick=()=>{const now=performance.now();s.gaps.push(now-prev);prev=now;if(!s.done)requestAnimationFrame(tick)}
    const frame=()=>{s.frames++;if(!s.done)v.requestVideoFrameCallback(frame)}
    tick();frame()
   })
   return
  }
  if(name==='finish'){
   Object.assign(metrics,await p.evaluate(()=>{
    const s=window.sample;s.done=true
    const duration=performance.now()-s.start
    const tasks=window.observed.tasks.filter(([t])=>t>=s.start)
    return {previewFPS:+(1000*s.frames/duration).toFixed(1),longTasks:tasks.length,longMs:tasks.reduce((n,t)=>n+t[1],0),p95Raf:+s.gaps.sort((a,b)=>a-b)[Math.floor(s.gaps.length*.95)].toFixed(1)}
   }))
   console.log(JSON.stringify(metrics))
   writeFileSync(join(dir,'metrics.json'),JSON.stringify(metrics,null,2))
   return
  }
  await p.screenshot({path:join(dir,name+'.png'),animations:'disabled'})
 }
}
