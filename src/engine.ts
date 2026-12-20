import {standard,inputSize,mobileCPU} from './profile.mjs'
import {observeHands,sampleLight,resources} from './measure.mjs'
import {handSlots} from './hand-slots.mjs'
import {loadWeights} from './weights.mjs'
import {signs} from './lexicon.mjs'
import spec from '../models/forty-spec.json'
import modelUrl from '../models/forty.onnx?url'
import {sequence,stillPalm} from './sequence.mjs'
import {normalizeHand} from './handedness.mjs'
import guard from '../models/hand-guard.json'
type Row=Float32Array
export type Decision={label:string;reason:string;score:number}
export type Perf={camera:number;tracking:number;latency:number;copy:number}
declare global{
 interface Window {
  GestureFeatures:{segment:(rows:Row[])=>{active?:Row[],error?:string};views:(a:Row[])=>Row;chooseResult:(a:Row[],s:Row,scope:typeof spec.scope)=>Decision;pack:(r:unknown)=>Row}
  ort:any;spec:unknown;Holistic:any;Hands:any
 }
}
function script(src:string){
 return new Promise<void>((ok,fail)=>{const s=document.createElement('script');s.src=src;s.onload=()=>ok();s.onerror=()=>fail(Error('Could not load '+src));document.head.append(s)})
}
const runtime='/runtime/vision-v1/'
export const diagnostics=new URLSearchParams(location.search).get('debug')==='1'
export const modelStatus={state:'not started',cache:''}
let cached:Promise<any>|undefined
export function initModel(){
 return cached??=(async()=>{
  modelStatus.state='loading';modelStatus.cache=''
  if(spec.width!==signs.length||spec.scope.length!==spec.width||
   !spec.scope.every((s,i)=>s.id===signs[i].id&&s.slot===i&&spec.thresholds[i]>=spec.threshold)){
   throw Error('Recognition catalog and model do not match')
  }
  // Start the WASM download with the weights, not after session creation.
  const module=document.createElement('link')
  module.rel='modulepreload';module.href=runtime+'ort-wasm-simd-threaded.mjs'
  document.head.append(module)
  const [weights,binary]=await Promise.all([
   loadWeights(modelUrl,'34caf5c1df9d1ecd2c97721910dffa8da8135aed907363d1720b1dbd853aa29d',(bytes:number)=>{modelStatus.cache='classifier verified cache '+bytes+'B'}),
   fetch(runtime+'ort-wasm-simd-threaded.wasm').then(r=>{if(!r.ok)throw Error('Runtime unavailable');return r.arrayBuffer()}),
   window.GestureFeatures||script('/runtime/features.js'),
   window.ort||script(runtime+'ort.wasm.min.js')
  ])
  window.spec=spec
  window.ort.env.wasm.numThreads=1
  window.ort.env.wasm.wasmPaths=location.origin+runtime
  window.ort.env.wasm.wasmBinary=new Uint8Array(binary)
  modelStatus.state='creating WASM session'
  try{
   const model=await window.ort.InferenceSession.create(new Uint8Array(weights),{executionProviders:['wasm']})
   modelStatus.state='ready'
   return model
  }
  finally{delete window.ort.env.wasm.wasmBinary}
 })().catch(e=>{modelStatus.state='failed · '+(modelStatus.state==='loading'?'asset load or integrity':'WASM session');cached=undefined;throw e})
}
export async function classify(rows:Row[],onRun?:()=>void):Promise<Decision>{
 const model=await initModel(),features=window.GestureFeatures
 const {active,error}=features.segment(rows)
 if(!active)return {label:'unknown',reason:error||'coverage',score:0}
 const oriented=normalizeHand(active)
 const vectors=features.views(oriented)
 const X=new window.ort.Tensor('float32',vectors,[3,952])
 onRun?.()
 const s=await model.run({X})
 if(s.scores.data.length!==3*spec.width)throw Error('Incorrect classifier output size')
 const decision=features.chooseResult(oriented,s.scores.data,spec.scope)
 if(oriented!==active&&decision.label!=='unknown'&&!spec.scope.some(s=>s.id===decision.label&&s.hands===1)){
  return {label:'unknown',reason:'hands',score:decision.score}
 }
 // Suppress confusion with the unsupported sign "Left hand" in either orientation.
 if(decision.label===guard.label&&guard.weights.reduce((v,w,i)=>v+w*vectors[i],0)<=guard.cutoff){
  return {label:'unknown',reason:'ambiguous',score:decision.score}
 }
 return decision
}
// The latest partial may be dropped. Completed segments always resolve in order.
export function session(report:(decision:Decision,final:boolean,ms:number)=>void,fail:()=>void,onRun?:()=>void){
 let queue=Promise.resolve(),busy=false,stopped=false
 let group=-1,previous='',epoch=0
 const splitter=sequence((rows:Row[],final:boolean,id:number,span:number)=>{
  if((!final&&busy)||stillPalm(rows))return
  const generation=epoch
  busy=true
  queue=queue.then(async()=>{
   if(stopped||generation!==epoch||(!final&&splitter.revision!==id))return
   const t=performance.now(),result=await classify(rows,onRun)
   if(generation!==epoch)return
   if(final&&group===span&&previous===result.label)return
   if(final&&result.label!=='unknown'){group=span;previous=result.label}
   if(!stopped&&(final||splitter.revision===id))report(result,final,performance.now()-t)
  }).catch(()=>{if(!stopped){stopped=true;fail()}}).finally(()=>{busy=false})
 })
 return {push:splitter.push,reset:()=>{epoch++;splitter.reset()},get count(){return splitter.count},finish:()=>{splitter.finish();return queue},cancel:()=>{stopped=true}}
}
export class Tracker{
 readonly requested:string
 constructor(public config=standard,private direct=false){this.requested=config.id}
 get handsOnly(){return this.config.hands}
 private input=[0,0]
 private width=0
 private height=0
 stats=diagnostics?{probes:0,seen:0,skipped:0,sent:0,ms:0,clock:0,dimensions:'—',next:0,source:'—',input:'—',samples:0,changes:0,previewChanges:0,flat:0,lastBox:'',boxes:[] as string[],raw:0,files:'',fallback:''}:undefined
 private inspect=false
 worker?:Worker
 sequence=0
 pending=new Map<number,{resolve:(x:any)=>void;reject:(e:Error)=>void}>()
 stopped=false
 mp:any
 last?:Row
 mode='Worker · WebGL'
 get extraction(){return this.worker?(this.buffer?'canvas bitmap':'video bitmap'):'canvas'}
 scheduler='video'
 private buffer?:OffscreenCanvas
 private compatCanvas?:HTMLCanvasElement
 private starting?:Promise<void>
 private static spare?:Tracker
 private static expiry=0
 // Prepare one blank worker during the consent transition. No media is requested.
 static prepare(config=standard){
  if(Tracker.spare||!window.OffscreenCanvas||!window.Worker||document.hidden)return
  const t=Tracker.spare=new Tracker(config)
  Tracker.expiry=window.setTimeout(Tracker.discard,30000)
  t.start().catch(()=>{if(Tracker.spare===t)Tracker.discard()})
 }
 static take(config=standard){
  if(Tracker.spare?.requested!==config.id)Tracker.discard()
  clearTimeout(Tracker.expiry)
  const t=Tracker.spare??new Tracker(config)
  Tracker.spare=undefined
  return t
 }
 static discard(){
  clearTimeout(Tracker.expiry)
  const t=Tracker.spare
  Tracker.spare=undefined
  t?.close()
 }
 start(){return this.starting??=this.initialize()}
 private async initialize(){
  try{
   if(this.direct)return this.compatibility()
   if(!window.OffscreenCanvas||!window.Worker)throw Error('Worker unsupported')
   if(this.config.tasks)this.mode='Tasks · '+(this.config.cpu?'CPU':'GPU')
   else if(this.config.cpu)this.mode='Worker · CPU'
   const w=this.worker=new Worker(this.config.tasks?'/landmarker.js':this.handsOnly?'/tracker.js?hands':'/tracker.js')
   w.onmessage=({data})=>{
    const p=this.pending.get(data.id);if(!p)return
    this.pending.delete(data.id)
    if(data.delegate==='CPU'&&this.config.tasks){
     this.config=mobileCPU;this.mode='Tasks · CPU'
    }
    if(this.stats&&data.reason)this.stats.fallback=data.reason
    if(this.stats&&data.probeCount)this.stats.probes=data.probeCount
    if(data.error)p.reject(Error(data.error));else p.resolve(data)
   }
   w.onerror=e=>{this.rejectAll(Error(e.message||'Worker failed'))}
   await this.request()
   // Warm up on a blank frame so initialization errors happen before recording.
   const blank=new OffscreenCanvas(640,480)
   blank.getContext('2d')!.fillRect(0,0,640,480)
   await this.request(blank.transferToImageBitmap(),0)
  }catch{
   await this.recover('initialization')
  }
 }
 private async recover(stage:string){
  if(this.stopped)throw Error('Stopped')
  if(this.config.tasks&&!this.config.cpu){
   if(this.stats)this.stats.fallback='GPU '+stage+' failed · retrying CPU'
   this.worker?.terminate();this.worker=undefined
   this.sequence=0;this.config=mobileCPU
   await this.initialize()
   return
  }
  if(this.stats)this.stats.fallback='worker '+stage+' failed · compatibility'
  await this.compatibility()
 }
 private async compatibility(){
  this.mode='Recovering · WebGL'
  this.worker?.terminate();this.worker=undefined
  this.buffer=undefined
  if(this.stopped)throw Error('Stopped')
  const root=this.handsOnly?'/runtime/hands-v1/':runtime
  if(this.handsOnly&&!window.Hands)await script(root+'hands.js')
  if(!this.handsOnly&&!window.Holistic)await script(root+'holistic.js')
  if(this.stopped)throw Error('Stopped')
  const Vision=this.handsOnly?window.Hands:window.Holistic
  const mp=this.mp=new Vision({locateFile:(name:string)=>root+name})
  const {delegate,...legacy}=this.config.options
  mp.setOptions(this.handsOnly?{...legacy,useCpuInference:true}:legacy)
  mp.onResults((r:unknown)=>{
   if(this.inspect&&this.stats)this.stats.boxes=observeHands(r,this.handsOnly)
   this.last=window.GestureFeatures.pack(this.handsOnly?handSlots(r):r)
  })
  await mp.initialize()
  this.mode=this.handsOnly?'Compatibility · CPU':'Compatibility · WebGL'
 }
 rejectAll(e:Error){this.pending.forEach(p=>p.reject(e));this.pending.clear()}
 request(image?:ImageBitmap,time?:number,inspect=false,measure=false,live=false){
  return new Promise<{row:Row;ms:number;boxes?:string[];light?:string;files?:string}>((resolve,reject)=>{
   if(!this.worker||this.stopped){image?.close();reject(Error('Stopped'));return}
   const id=++this.sequence
   // Cold WASM fetch and the first GPU shader compilation can outlast a normal frame.
   const timer=setTimeout(()=>{this.pending.delete(id);reject(Error('Tracking timed out'))},this.config.tasks?(id<=2?20000:3500):id<=2?90000:8500)
   this.pending.set(id,{resolve:d=>{clearTimeout(timer);resolve(d)},reject:e=>{clearTimeout(timer);reject(e)}})
   try{this.worker.postMessage({id,image,time,inspect,measure,live,options:id===1?this.config.options:undefined},image?[image]:[])}
   catch{image?.close();this.pending.get(id)?.reject(Error('Frame transfer failed'));this.pending.delete(id)}
  })
 }
 private async bitmap(video:HTMLVideoElement|HTMLCanvasElement,w:number,h:number){
  // Some browsers can transfer a canvas bitmap but reject video or resize options.
  if(!this.buffer&&typeof createImageBitmap==='function'){
   try{
    const pending=createImageBitmap(video,('videoWidth' in video?video.videoWidth:video.width)===w?{}:{resizeWidth:w,resizeHeight:h})
    let timer=0
    const timeout=new Promise<never>((_,reject)=>{
     timer=window.setTimeout(()=>{
      pending.then(late=>late.close(),()=>{})
      reject(Error('Bitmap stalled'))
     },1500)
    })
    const image=await Promise.race([pending,timeout]).finally(()=>clearTimeout(timer))
    if(image.width===w&&image.height===h)return image
    image.close()
   }catch{ /* Use the same oriented video pixels via 2D canvas. */ }
  }
  if(this.stopped)throw Error('Stopped')
  const c=this.buffer??=new OffscreenCanvas(w,h)
  if(c.width!==w||c.height!==h){c.width=w;c.height=h}
  c.getContext('2d')!.drawImage(video,0,0,w,h)
  return c.transferToImageBitmap()
 }
 async frame(video:HTMLVideoElement|HTMLCanvasElement,time:number,fixture=false):Promise<{row:Row;ms:number;copy:number}>{
  const t=performance.now()
  const width='videoWidth' in video?video.videoWidth:video.width
  const height='videoHeight' in video?video.videoHeight:video.height
  if(this.width!==width||this.height!==height){
   this.width=width;this.height=height;this.input=inputSize(width,height,this.config.size)
  }
  const w=this.input[0],h=this.input[1]
  const stats=fixture?undefined:this.stats
  this.inspect=!!stats
  const measure=!!stats&&t>=stats.next
  if(stats){
   stats.sent++;stats.clock=Math.round(time);stats.dimensions=w+'×'+h
   if(measure){
    const light=sampleLight(video)
    if(stats.samples&&light!==stats.source)stats.previewChanges++
    stats.next=t+1000;stats.source=light
   }
  }
  const measured=(light?:string)=>{
   if(!stats||!light)return
   if(stats.samples&&stats.input!==light)stats.changes++
   const values=light.split('/')
   if(values.length===3&&values[0]===values[2])stats.flat++
   stats.input=light;stats.samples++
  }
  if(this.worker){
   try{
    const bitmap=await this.bitmap(video,w,h)
    const copy=performance.now()-t
    const result=await this.request(bitmap,time,!!stats,measure,!fixture)
    if(stats){
     stats.boxes=result.boxes??[]
     if(result.files)stats.files=result.files
     measured(result.light)
    }
    if(result.row?.length!==126)throw Error('Missing landmarks')
    return {row:result.row,ms:result.ms,copy}
   }catch(e){
    if(fixture)throw e // Never count a different backend as a passing probe.
    await this.recover('frame')
    if(this.worker)return this.frame(video,time,fixture)
   }
  }
  if(this.stopped)throw Error('Stopped')
  const c=this.compatCanvas??=document.createElement('canvas')
  if(c.width!==w||c.height!==h){c.width=w;c.height=h}
  c.getContext('2d')!.drawImage(video,0,0,w,h)
  if(measure&&stats){measured(sampleLight(c));stats.files=resources()}
  this.last=undefined
  const copy=performance.now()-t
  await this.mp.send({image:c},time)
  const row=this.last as Row|undefined
  if(row?.length!==126)throw Error('No tracking result')
  return {row,ms:performance.now()-t,copy}
 }
 close(){if(this.stopped)return;this.stopped=true;this.rejectAll(Error('Stopped'));this.worker?.terminate();this.mp?.close()}
}
export function streamFrames(video:HTMLVideoElement,tracker:Tracker,emit:(r:Row,ts:number,ms:number)=>void,stats:(s:Perf)=>void,fail:(e:Error)=>void){
 let pending=Promise.resolve()
 let stopped=false,busy=false,token=0,n=0,ms=0,copy=0,first=performance.now(),frames=0,lastCount=0
 let supports=typeof video.requestVideoFrameCallback==='function'&&typeof video.cancelVideoFrameCallback==='function'
 let lastFrame=performance.now(),dispatched=0
 if(!supports)tracker.scheduler='animation'
 // A playing stream can stall video callbacks. Switch once to the media clock.
 const watchdog=window.setInterval(()=>{
  const elapsed=performance.now()-lastFrame
  if(stopped||document.hidden)return
  if(busy&&performance.now()-dispatched>45000){fail(Error('Inference stalled'));return}
  if(supports&&elapsed>500){
   video.cancelVideoFrameCallback(token)
   supports=false;tracker.scheduler='animation'
   next()
  }else if(elapsed>8500&&!busy)fail(Error('Camera frames stalled'))
 },300)
 const next=()=>{
  if(supports){
   try{token=video.requestVideoFrameCallback((t,m)=>{if(supports)tick(t,m)});return}
   catch{supports=false;tracker.scheduler='animation'}
  }
  token=requestAnimationFrame(t=>tick(t))
 }
 let prev=-1,lastDispatch=-Infinity,clock=0,frameWidth=0,frameHeight=0
 function tick(now:number,meta?:VideoFrameCallbackMetadata){
  if(stopped)return
  next()
  const videoTime=meta?.mediaTime??video.currentTime
  if(!Number.isFinite(videoTime))return
  if(video.readyState<2||!video.videoWidth||!video.videoHeight)return
  if(frameWidth!==video.videoWidth||frameHeight!==video.videoHeight){
   frameWidth=video.videoWidth;frameHeight=video.videoHeight
   prev=-1
  }
  if(videoTime===prev)return
  if(videoTime<prev&&prev-videoTime<.5)return
  lastFrame=performance.now()
  if(prev<0&&meta)lastCount=meta.presentedFrames-1
  prev=videoTime;frames=meta?.presentedFrames??frames+1
  if(now-first>=1000){
   const s=(now-first)/1000
   stats({camera:Math.round((frames-lastCount)/s),tracking:+(n/s).toFixed(1),latency:Math.round(ms/(n||1)),copy:+(copy/(n||1)).toFixed(1)})
   lastCount=frames;first=now;n=0;copy=0;ms=0
  }
  const sample=tracker.stats
  if(sample)sample.seen++
  if(busy||now-lastDispatch<1000/32){if(sample)sample.skipped++;return} // Drop stale frames and cap high-refresh devices.
  lastDispatch=now
  busy=true;dispatched=performance.now()
  const w=video.videoWidth,h=video.videoHeight
  clock=Math.max(clock+1,videoTime*1000)
  pending=tracker.frame(video,clock).then(r=>{
   if(stopped||video.videoWidth!==w||video.videoHeight!==h)return
   if(sample){sample.ms=Math.round(r.ms);if(sample.boxes.length){sample.raw++;sample.lastBox=sample.boxes.join(', ')}}
   n++;ms+=r.ms;copy+=r.copy;emit(r.row,now,r.ms)
  }).catch(e=>{if(!stopped)fail(e)}).finally(()=>{busy=false})
 }
 next()
 return ()=>{stopped=true;clearInterval(watchdog);if(supports)video.cancelVideoFrameCallback(token);else cancelAnimationFrame(token);return pending}
}
