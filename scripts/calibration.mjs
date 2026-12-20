import {chromium} from 'playwright-core'
import {preview} from 'vite'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {config,mobileDefault} from '../src/profile.mjs'
// Private reference gate. Never distribute the recording or derived frames.
const clip=process.argv[2],matrix=process.argv.includes('--matrix')
if(!clip||createHash('sha256').update(readFileSync(clip)).digest('hex')!=='dd22f2dd2ad299ec4a685fa3ab1f685bd61b60132980e903324894bdbdc2435e')throw Error('Supply the original private S25 screen recording')
const server=await preview({preview:{host:'127.0.0.1',port:4397,strictPort:true},logLevel:'error'})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({serviceWorkers:'block'})
 await p.route('**/*',r=>{
  const path=new URL(r.request().url()).pathname
  if(!r.request().url().startsWith(url)||path.startsWith('/api/'))return r.abort()
  if(path==='/')return r.fulfill({contentType:'text/html',body:'<video muted playsinline></video>'})
  if(path==='/private')return r.fulfill({path:resolve(clip),contentType:'video/mp4'})
  if(matrix&&path.endsWith('hand_landmark_lite.tflite'))return r.fulfill({path:'node_modules/@mediapipe/hands/hand_landmark_lite.tflite'})
  return r.continue()
 })
 p.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,160))})
 p.on('response',r=>{if(!r.ok())console.log(r.status(),new URL(r.url()).pathname)})
 await p.goto(url)
 await p.evaluate(async()=>{
  const v=document.querySelector('video')
  v.src=URL.createObjectURL(await(await fetch('/private')).blob())
  await new Promise(r=>v.onloadedmetadata=r)
  // Manual labels in seconds. The browser toolbar collapses after scrolling.
  const yes=[13,15,17,19,20,21,23,25,27,29,31,33,35,37,67,69,77,81,83,85,93,95,99,103,105,109,111,123,125,127,129,131,133]
  const no=[5,9,11,49,55,63,73,79,89,101,121,135]
  window.frameset=[]
  for(const t of [...yes,...no].sort((a,b)=>a-b)){
   await new Promise(r=>{v.onseeked=r;v.currentTime=t})
   const c=new OffscreenCanvas(342,256)
   c.getContext('2d').drawImage(v,25,t>=121?198:259,342,256,0,0,342,256)
   window.frameset.push({c,t,positive:yes.includes(t)})
  }
  URL.revokeObjectURL(v.src)
 })
 const list=matrix?['holistic',...['GPU','CPU'].flatMap(d=>[2,1].flatMap(h=>[.5,.3].map(c=>'tasks-'+d+'-'+h+'-'+c))),... [0,1].flatMap(k=>[.3,.5].map(c=>'hands-'+k+'-'+c))]:['tasks-GPU-2-0.3']
 for(const key of list){
  const [kind,a,b,d]=key.split('-')
  const options=config(kind,640,Number(d||b||.4)).options
  if(kind==='tasks'){options.delegate=a;options.maxNumHands=Number(b)}
  if(kind==='hands')options.modelComplexity=Number(a)
  const result=await p.evaluate(async({kind,options,variants,live})=>{
   const w=new Worker(kind==='tasks'?'/landmarker.js':kind==='hands'?'/tracker.js?hands':'/tracker.js')
   let id=0
   const send=(image,real=false)=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('timeout')),id<2?90000:10000)
    w.onmessage=({data})=>{clearTimeout(timer);data.error?reject(Error(data.error)):resolve(data)}
    w.onerror=e=>{clearTimeout(timer);reject(Error(e.message))}
    w.postMessage({id:++id,time:id*67,image,options,inspect:true,live:live&&real},image?[image]:[])
   })
   const results={}
   try{
    await send()
    for(const variant of variants){
     const crop=variant==='square',size=variant==='native'?342:variant==='640'?640:480
     const h=crop?size:Math.round(size*256/342)
     const cv=new OffscreenCanvas(size,h),ctx=cv.getContext('2d')
     for(let i=0;i<3;i++){ctx.fillRect(0,0,size,h);await send(cv.transferToImageBitmap())}
     let raw=0,hits=0,falseHits=0,n=0
     const timings=[],miss=[]
     const start=performance.now()
     for(const {c,t,positive} of window.frameset){
      ctx.setTransform(variant==='mirror'?1:-1,0,0,1,variant==='mirror'?0:size,0)
      if(variant==='light')ctx.filter='brightness(1.15) contrast(1.15)'
      ctx.drawImage(c,crop?43:0,0,crop?256:342,256,0,0,size,h)
      const {row,boxes,ms,delegate}=await send(cv.transferToImageBitmap(),true)
      if(live&&delegate!=='GPU')throw Error('Expected reference GPU delegate')
      timings.push(ms)
      const valid=row?.length===126&&row.every(Number.isFinite)&&row.some(Boolean)
      if(positive){n++;raw+=+!!boxes?.length;hits+=+valid;if(!valid)miss.push(t)}
      else falseHits+=+valid
     }
     const fps=1000*timings.length/(performance.now()-start)
     timings.sort((a,b)=>a-b)
     results[variant]={raw,hits,n,falseHits,neg:timings.length-n,fps:+fps.toFixed(2),ms:+timings[timings.length>>1].toFixed(2),miss}
    }
    return results
   }catch(e){return {error:e.message.slice(0,150)}}
   finally{w.terminate()}
  },{kind,options:matrix?options:mobileDefault.options,variants:matrix?['480','640','native','square','light','mirror']:['native'],live:!matrix})
  console.log(JSON.stringify({key,result}))
  const r=result.native
  if(!r||(!matrix&&(r.hits/r.n<.95||r.fps<15)))process.exitCode=1
 }
}finally{await browser.close();await server.close()}
