import {signs} from '../lexicon.mjs'
import spec from '../../models/forty-spec.json'
import modelUrl from '../../models/forty.onnx?url'
import {sequence} from './sequence.mjs'
import {normalizeHand} from '../handedness.mjs'
import guard from '../../models/hand-guard.json'
type Row=Float32Array
export type Decision={label:string;reason:string;score:number}
export type Perf={camera:number;tracking:number;latency:number;copy:number}
declare global{
 interface Window {
  GestureFeatures:{segment:(rows:Row[])=>{active?:Row[],error?:string};views:(a:Row[])=>Row;chooseResult:(a:Row[],s:Row,scope:typeof spec.scope)=>Decision;pack:(r:unknown)=>Row}
  ort:any;spec:unknown;Holistic:any
 }
}
function script(src:string){
 return new Promise<void>((ok,fail)=>{const s=document.createElement('script');s.src=src;s.onload=()=>ok();s.onerror=()=>fail(Error('Could not load '+src));document.head.append(s)})
}
let cached:Promise<any>|undefined
export function initModel(){
 return cached??=(async()=>{
  if(spec.width!==signs.length||spec.scope.length!==spec.width||
   !spec.scope.every((s,i)=>s.id===signs[i].id&&s.slot===i&&spec.thresholds[i]>=spec.threshold)){
   throw Error('Recognition catalog and model do not match')
  }
  const [weights]=await Promise.all([
   fetch(modelUrl).then(r=>{if(!r.ok)throw Error('Model unavailable');return r.arrayBuffer()}),
   window.GestureFeatures||script('/runtime/desktop-v101/features.js'),
   window.ort||script('/runtime/desktop-v101/ort.wasm.min.js')
  ])
  window.spec=spec
  window.ort.env.wasm.numThreads=1
  window.ort.env.wasm.wasmPaths=location.origin+'/runtime/desktop-v101/'
  return await window.ort.InferenceSession.create(new Uint8Array(weights),{executionProviders:['wasm']})
 })().catch(e=>{cached=undefined;throw e})
}
export async function classify(rows:Row[]):Promise<Decision>{
 const model=await initModel(),features=window.GestureFeatures
 const {active,error}=features.segment(rows)
 if(!active)return {label:'unknown',reason:error||'coverage',score:0}
 const oriented=normalizeHand(active)
 const vectors=features.views(oriented)
 const X=new window.ort.Tensor('float32',vectors,[3,952])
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
export function session(report:(decision:Decision,final:boolean,ms:number)=>void,fail:()=>void){
 let queue=Promise.resolve(),busy=false,stopped=false
 let group=-1,previous=''
 const splitter=sequence((rows:Row[],final:boolean,id:number,span:number)=>{
  if(!final&&busy)return
  busy=true
  queue=queue.then(async()=>{
   if(stopped||(!final&&splitter.revision!==id))return
   const t=performance.now(),result=await classify(rows)
   if(final&&group===span&&previous===result.label)return
   if(final&&result.label!=='unknown'){group=span;previous=result.label}
   if(!stopped&&(final||splitter.revision===id))report(result,final,performance.now()-t)
  }).catch(()=>{if(!stopped){stopped=true;fail()}}).finally(()=>{busy=false})
 })
 return {push:splitter.push,finish:()=>{splitter.finish();return queue},cancel:()=>{stopped=true}}
}
export class Tracker{
 worker?:Worker
 sequence=0
 pending=new Map<number,{resolve:(x:any)=>void;reject:(e:Error)=>void}>()
 stopped=false
 mp:any
 last?:Row
 mode='Worker · WebGL'
 async start(warming?:()=>void){
  try{
   if(!window.OffscreenCanvas||!window.Worker)throw Error('Worker unsupported')
   const w=this.worker=new Worker('/desktop/tracker.js')
   w.onmessage=({data})=>{
    const p=this.pending.get(data.id);if(!p)return
    this.pending.delete(data.id)
    if(data.error)p.reject(Error(data.error));else p.resolve(data)
   }
   w.onerror=e=>{this.rejectAll(Error(e.message||'Worker failed'))}
   await this.request()
   warming?.()
   // Warm up on a blank frame so initialization errors happen before recording.
   const blank=new OffscreenCanvas(640,480)
   blank.getContext('2d')!.fillRect(0,0,640,480)
   await this.request(blank.transferToImageBitmap(),0)
  }catch(e){
   this.worker?.terminate();this.worker=undefined
   if(this.stopped)throw e
   console.warn('Using main-thread compatibility mode',e)
   this.mode='Compatibility · WebGL'
   if(!window.Holistic)await script('/runtime/desktop-v101/holistic.js')
   if(this.stopped)throw Error('Stopped')
   const mp=this.mp=new window.Holistic({locateFile:(name:string)=>'/runtime/desktop-v101/'+name})
   mp.setOptions({selfieMode:false,modelComplexity:1,smoothLandmarks:true,minDetectionConfidence:.4,minTrackingConfidence:.4,enableSegmentation:false,refineFaceLandmarks:false})
   mp.onResults((r:unknown)=>{this.last=window.GestureFeatures.pack(r)})
   await mp.initialize()
  }
 }
 rejectAll(e:Error){this.pending.forEach(p=>p.reject(e));this.pending.clear()}
 request(image?:ImageBitmap,time?:number){
  return new Promise<{row:Row;ms:number}>((resolve,reject)=>{
   if(!this.worker||this.stopped){image?.close();reject(Error('Stopped'));return}
   const id=++this.sequence
   // Cold WASM fetch and the first GPU shader compilation can outlast a normal frame.
   const timer=setTimeout(()=>{this.pending.delete(id);reject(Error('Tracking timed out'))},id<=2?90000:8500)
   this.pending.set(id,{resolve:d=>{clearTimeout(timer);resolve(d)},reject:e=>{clearTimeout(timer);reject(e)}})
   this.worker.postMessage({id,image,time},image?[image]:[])
  })
 }
 async frame(video:HTMLVideoElement,time:number){
  const t=performance.now()
  if(this.worker){
   const w=video.videoWidth,h=video.videoHeight,scale=Math.min(1,640/Math.max(w,h))
   const bitmap=await createImageBitmap(video,scale<1?{resizeWidth:Math.round(w*scale),resizeHeight:Math.round(h*scale)}:{})
   const copy=performance.now()-t
   return {...await this.request(bitmap,time),copy}
  }
  await this.mp.send({image:video},time)
  return {row:this.last!,ms:performance.now()-t,copy:0}
 }
 close(){this.stopped=true;this.rejectAll(Error('Stopped'));this.worker?.terminate();this.mp?.close()}
}
export function streamFrames(video:HTMLVideoElement,tracker:Tracker,emit:(r:Row,ts:number)=>void,stats:(s:Perf)=>void,fail:(e:Error)=>void){
 let stopped=false,busy=false,token=0,n=0,ms=0,copy=0,first=performance.now(),frames=0,lastCount=0
 const supports=typeof video.requestVideoFrameCallback==='function'
 const next=()=>{token=supports?video.requestVideoFrameCallback(tick):requestAnimationFrame(t=>tick(t))}
 let prev=-1,lastDispatch=-Infinity
 function tick(now:number,meta?:VideoFrameCallbackMetadata){
  if(stopped)return
  next()
  const videoTime=meta?.mediaTime??video.currentTime
  if(videoTime===prev||video.readyState<2)return
  if(prev<0&&meta)lastCount=meta.presentedFrames-1
  prev=videoTime;frames=meta?.presentedFrames??frames+1
  if(now-first>=1000){
   const s=(now-first)/1000
   stats({camera:Math.round((frames-lastCount)/s),tracking:+(n/s).toFixed(1),latency:Math.round(ms/(n||1)),copy:+(copy/(n||1)).toFixed(1)})
   lastCount=frames;first=now;n=0;copy=0;ms=0
  }
  if(busy||now-lastDispatch<1000/32)return // Drop stale frames and cap high-refresh devices.
  lastDispatch=now
  busy=true
  tracker.frame(video,videoTime*1000).then(r=>{
   if(stopped)return
   n++;ms+=r.ms;copy+=r.copy;emit(r.row,now)
  }).catch(e=>{if(!stopped)fail(e)}).finally(()=>{busy=false})
 }
 next()
 return ()=>{stopped=true;if(supports)video.cancelVideoFrameCallback(token);else cancelAnimationFrame(token)}
}
