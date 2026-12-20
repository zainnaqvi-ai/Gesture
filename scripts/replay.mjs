// Local playback only. Use an ignored path and keep the clip on a trusted machine.
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {basename,resolve} from 'node:path'
import {statSync} from 'node:fs'
import {candidates,version,mobileDefault,mobileCPU} from '../src/profile.mjs'
const [file,override]=process.argv.slice(2)
const name=basename(file||'')
const chosen=[mobileDefault,mobileCPU,...candidates].find(c=>override?override===c.id:name.startsWith('gesture-'+version+'-'+c.id))
if(!chosen||!file||!/[.](webm|mp4)$/i.test(file)||!statSync(file).isFile())throw Error('Use node scripts/replay.mjs <local-clip> [tracker-id] with the original file name or the configuration ID from diagnostics.')
const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false,watch:null},logLevel:'error'})
await server.listen()
const url=server.resolvedUrls.local[0]
let browser
try{
 browser=await chromium.launch({channel:'chrome'})
 const p=await browser.newPage({serviceWorkers:'block'})
 await p.route('**/*',r=>{
  const target=r.request().url()
  if(target===url+'__private_clip')return r.fulfill({path:resolve(file),contentType:name.toLowerCase().endsWith('.mp4')?'video/mp4':'video/webm'})
  if(!target.startsWith(url)||target.includes('/api/')||r.request().method()!=='GET')return r.abort()
  return r.continue()
 })
 await p.goto(url)
 console.log(await p.evaluate(async({chosen,direct})=>{
  const {Tracker,streamFrames,session,initModel}=await import('/src/engine.ts')
  const {measure}=await import('/src/calibration.mjs')
  const {portraitInput}=await import('/src/hand-slots.mjs')
  const tracker=new Tracker(chosen,direct)
  const v=document.createElement('video')
  v.playsInline=true;v.muted=true
  v.src=URL.createObjectURL(await(await fetch('/__private_clip')).blob())
  const results=measure()
  let calls=0,accepted=0,rejected=0,stop,timer,fail
  const rec=session((d,final)=>{if(final){if(d.label==='unknown')rejected++;else accepted++}},()=>fail(Error('Classifier failed')),()=>calls++)
  try{
   await Promise.all([tracker.start(),initModel()])
   const mode=tracker.mode
   if(!direct&&!tracker.worker)throw Error('Requested worker unavailable')
   const start=performance.now()
   await new Promise((resolve,reject)=>{
    fail=reject
    timer=setTimeout(()=>reject(Error('Playback timed out')),60000)
    v.onended=resolve;v.onerror=()=>reject(Error('Clip decode failed'))
    stop=streamFrames(v,tracker,(row,t,ms)=>{
     results.frame(row,ms,performance.now()-start)
     rec.push(chosen.hands?portraitInput(row,v.videoWidth,v.videoHeight):row,t)
    },()=>{},reject)
    v.play().catch(reject)
   })
   const duration=performance.now()-start
   await stop()
   await rec.finish()
   if(mode!==tracker.mode)throw Error('Backend changed during replay')
   return {mode,...results.result(chosen.id,duration),calls,accepted,rejected}
  }finally{clearTimeout(timer);stop?.();rec.cancel();tracker.close();v.pause();URL.revokeObjectURL(v.src)}
 },{chosen,direct:name.includes('-compat')}))
}finally{await browser?.close();await server.close()}
