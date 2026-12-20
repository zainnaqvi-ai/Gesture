import {usePrefs} from './preferences'
import {version} from './profile.mjs'
import {useState} from 'react'
import {classify,modelStatus,type Tracker} from './engine'
import {resources} from './measure.mjs'

const simd=typeof WebAssembly==='object'&&WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]))
export function describe(v:HTMLVideoElement,tr:Tracker|undefined){
 const s=tr?.stats
 const settings=(v.srcObject as MediaStream|null)?.getVideoTracks()[0]?.getSettings?.()??{}
 const {width,height,frameRate,facingMode}=settings
 const facing=['user','environment','left','right'].includes(facingMode??'')?facingMode:'?'
 const w=v.videoWidth,h=v.videoHeight
 return [
  'Gesture '+version+' · LIVE',
  (w?w+'×'+h+' '+(h>w?'portrait':'landscape'):'camera pending')+' · readyState '+v.readyState+' · '+(v.paused?'paused':'playing'),
  'Track '+(width||'?')+'×'+(height||'?')+' '+(frameRate?.toFixed(1)??'?')+'fps '+facing,
  'Display '+v.clientWidth+'×'+v.clientHeight+' DPR '+devicePixelRatio+' '+(screen.orientation?.type??'?')+' · angle '+(screen.orientation?.angle??'?'),
  'ONNX '+modelStatus.state+' · WASM threads '+(window.ort?.env.wasm.numThreads??'?'),
  'SIMD '+simd+' · isolated '+!!globalThis.crossOriginIsolated+' · SAB '+(typeof SharedArrayBuffer==='function'),
  (tr?.handsOnly?'Hands':'Holistic')+' · '+(tr?.mode||'starting')+' · '+(tr?.scheduler||'—')+' / '+(tr?.extraction||'—'),
  tr?.config&&'Configuration '+tr.config.id,
  tr?.config.tasks&&'CPU comparisons '+(s?.probes??0),
  s?.fallback&&'Recovery · '+s.fallback,
  s&&'Seen '+s.seen+' · skipped '+s.skipped+' · sent '+s.sent+' at '+s.dimensions,
  s&&'Detector '+s.ms+'ms · timestamp '+s.clock+'ms',
  s&&'Light min/mean/max · preview '+s.source+' · detector '+s.input+' · '+s.samples+' samples, '+s.changes+' changes, '+s.flat+' flat · preview changes '+s.previewChanges,
  s&&'Raw hand frames '+s.raw+' · now '+s.boxes.length+' · last raw '+(s.lastBox||'—'),
  'Raw side, handedness score if available, hand extent % · palm confidence unavailable',
  modelStatus.cache,resources(),s?.files
 ].filter(Boolean).join('\n')
}

// Never copy raw errors, media labels, device IDs, URLs, predictions or coordinates.
export function failure(error:unknown){
 const reason=error instanceof Error?error.message:''
 if(modelStatus.state.startsWith('failed'))return modelStatus.state
 if(error instanceof DOMException&&error.name==='NotAllowedError')return 'camera permission denied'
 if(['Camera frames stalled','Inference stalled','Tracking timed out','No tracking result','Camera ended','Invalid landmarks','Initialization timeout','Classifier failed'].includes(reason))return reason
 return 'camera or tracker initialization / processing failed'
}
export function Report({text}:{text:string}){
 const {t}=usePrefs()
 const [state,set]=useState('Copy report')
 async function copy(){
  try{await navigator.clipboard.writeText(text);set('Copied');window.setTimeout(()=>set('Copy report'),2000)}
  catch{set('Select and copy below')}
 }
 return <div dir="ltr" lang="en">
  <button onClick={copy} disabled={!text}>{t(state,state==='Copied'?'کاپی ہو گیا':state==='Copy report'?'رپورٹ کاپی کریں':'نیچے سے کاپی کریں')}</button>
  {state==='Select and copy below'&&<textarea aria-label="Diagnostic text" readOnly value={text} onFocus={e=>e.target.select()}/>}
  <pre className="diagnostics">{text}</pre>
 </div>
}
async function bounded<T>(task:Promise<T>,ms:number){
 let timer=0
 const deadline=new Promise<never>((_,reject)=>{timer=window.setTimeout(()=>reject(Error('Timeout')),ms)})
 try{return await Promise.race([task,deadline])}finally{clearTimeout(timer)}
}

export async function check(tr:Tracker,idle:Promise<void>|void,signal:AbortSignal){
 const mode=tr.mode
 const report=['LOCAL SELF-TEST · camera off · '+(tr.handsOnly?'Hands':'Holistic')+' · '+tr.mode]
 let phase='frame drain',runs=0,hits=0
 async function hand(){
  await idle
  if(signal.aborted)return
  if(tr.stopped||mode!==tr.mode)throw Error()
  phase='image decode'
  const photo=new Image()
  photo.src='/hand-check.jpg'
  await photo.decode()
  const c=document.createElement('canvas')
  c.width=480;c.height=640
  const ctx=c.getContext('2d')!
  phase='active tracker'
  // Flush previous tracking state before testing the expected right wrist.
  const start=(tr.stats?.clock??0)+100
  for(let i=0;i<9;i++){
   if(signal.aborted||tr.stopped)return
   if(i<3)ctx.fillRect(0,0,480,640)
   else ctx.drawImage(photo,0,60,216,288,0,0,480,640)
   const {row}=await tr.frame(c,start+100*i,true)
   if(i>=3&&row.every(Number.isFinite)&&Math.hypot(row[63]-.43,row[64]-.76)<.15)hits++
  }
 }
 try{
  await bounded(hand(),25000)
  report.push('Tracker '+(hits?'PASS':'FAIL')+' · expected wrist '+hits+'/6')
 }catch{report.push('Tracker ERROR · '+phase)}
 finally{tr.close()}
 if(signal.aborted)return ''
 phase='landmark fixture'
 async function classifier(){
  const response=await fetch('/runtime/examples.bin',{signal})
  if(!response.ok)throw Error()
  const data=new Float32Array(await response.arrayBuffer(),0,60*126)
  if(signal.aborted)throw Error()
  phase='ONNX inference'
  return classify(Array.from({length:60},(_,j)=>data.subarray(j*126,(j+1)*126)),()=>runs++)
 }
 try{
  const result=await bounded(classifier(),15000)
  report.push('ONNX '+(runs===1&&result.label==='hello'?'PASS':'FAIL')+' · '+result.reason)
 }catch{report.push('ONNX ERROR · '+phase)}
 report.push('Fixture ONNX calls '+runs)
 return report.join('\n')
}
