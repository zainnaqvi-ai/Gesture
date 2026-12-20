import {useEffect,useRef,useState} from 'react'
import {Activity,Check,Hand,LoaderCircle,Square,Video,VideoOff} from 'lucide-react'
import {Tracker,streamFrames,initModel,session} from './engine'
import {portraitInput} from '../hand-slots.mjs'
import {skeleton} from './overlay'
import {limit} from '../grammar.mjs'
import {findSign} from '../lexicon.mjs'
import {usePrefs} from '../preferences'

const diagnostics=new URLSearchParams(location.search).get('debug')==='1'
type Input=Promise<MediaStream>
type Props={source:Input;append:(id:string)=>void;done:()=>void;cancel:(problem?:'denied'|'error'|'focus')=>void;count:number}
export function CameraSwitch({on,toggle}:{on:boolean;toggle:()=>void}){
 const {t}=usePrefs()
 return <button className="cameraSwitch" role="switch" aria-label={t('Camera','کیمرہ')} aria-checked={on}
  title={on?t('Turn off camera','کیمرہ بند کریں'):t('Turn on camera','کیمرہ چلائیں')} onClick={toggle}>
  {on?<Video/>:<VideoOff/>}<span aria-hidden="true"/>
 </button>
}
export default function Capture({source,append,done,cancel,count}:Props){
 const full=count>=limit
 const {t}=usePrefs()
 const video=useRef<HTMLVideoElement>(null),canvas=useRef<HTMLCanvasElement>(null)
 const [state,status]=useState<'loading'|'ready'|'ending'>('loading')
 const [summary,update]=useState('')
 const [hint,guide]=useState<'frame'|'stall'|'none'>('none')
 const [handsOnly,setHandsOnly]=useState(false)
 const switchTracker=useRef(()=>{})
 const [waiting,waitForCamera]=useState(true)
 const [tracking,track]=useState(false),[feedback,note]=useState('')
 const end=useRef(()=>{}),active=useRef(false)
 const handlers=useRef({append,done,cancel});handlers.current={append,done,cancel}
 const accepted=useRef(count)
 accepted.current=count
 useEffect(()=>{
  let disposed=false,ending=false,release=()=>{},stream:MediaStream|undefined,tr:Tracker|undefined
  const v=video.current!,overlay=canvas.current!,controller=new AbortController()
  let timer=0,seen=false,start=performance.now()
  let healthy=false
  let last=0,first=0,successes=0,left=0,right=0,missing=0,started=0,frames=0
  let inputFps=0,processedFps=0,decision='—',state='camera permission',generation=0
  const metrics=import.meta.env.DEV&&(window as any).__gestureMetrics
  const notify=(s:string)=>{clearTimeout(timer);note(s);timer=window.setTimeout(()=>note(''),2300)}
  const recognizer=session((result,final,ms)=>{
   if(disposed||accepted.current>=limit)return
   decision=result.label+' / '+result.reason+(final?'':' (partial)')
   if(final){
    if(metrics){metrics.results.push({ms,elapsed:performance.now()-start});if(metrics.results.length>100)metrics.results.shift()}
    if(result.label==='unknown'){if(active.current)notify('?');return}
    accepted.current++;seen=true;handlers.current.append(result.label);notify(result.label)
   }else if(result.label!=='unknown')notify('…')
  },()=>fail())
  const health=window.setInterval(()=>{
   if(disposed||ending)return
   const now=performance.now()
   const age=last?now-last:0
   const stalled=last?age>2200:started>0&&now-started>12000
   if(started&&now-started>100000&&!last){fail();return}
   if(stalled){
    healthy=false;successes=first=0
    status('loading')
    guide('stall')
    if(active.current){active.current=false;track(false);skeleton(overlay,new Float32Array(126))}
   }else guide(missing&&now-missing>2500?'frame':'none')
   if(!diagnostics)return
   const w=v.videoWidth,h=v.videoHeight
   update([
    (w?w+'×'+h+' '+(h>w?'portrait':'landscape'):'camera pending')+' · '+(stalled?'stalled':state),
    (tr?.handsOnly?'Hands':'Holistic')+' · '+(tr?.mode||'starting')+' · '+(tr?.scheduler||'—')+' / '+(tr?.extraction||'—'),
    'FPS input '+inputFps+' · processed '+processedFps+' · last '+(last?Math.round(age)+' ms':'—'),
    'Frames '+frames+' · L '+left+' · R '+right+' · sequence '+recognizer.count,
    'ONNX '+decision
   ].join('\n'))
  },500)
  function stop(){
   stream?.getTracks().forEach(s=>s.stop());v.srcObject=null
   generation++;release();tr?.close()
   clearInterval(health)
   controller.abort()
  }
  function cleanup(){
   if(disposed)return
   disposed=true;stop();recognizer.cancel();clearTimeout(timer)
  }
  function fail(e?:any){
   if(disposed)return
   cleanup()
   handlers.current.cancel(e?.name==='NotAllowedError'?'denied':'error')
  }
  async function finish(){
   if(disposed||ending)return
   ending=true;status('ending');stop()
   await recognizer.finish()
   if(!disposed){if(!seen)note('?');handlers.current.done()}
  }
  end.current=()=>void finish()
  async function run(){
   const model=initModel()
   model.catch(fail)
   tr=Tracker.take()
   const tracking=tr.start()
   tracking.catch(fail)
   stream=await source
   if(disposed){stream.getTracks().forEach(t=>t.stop());return}
   if(document.hidden||!document.hasFocus()){leave();return}
   waitForCamera(false)
   state='initializing';started=performance.now()
   const camera=stream.getVideoTracks()[0]
   camera.onended=()=>fail()
   v.srcObject=stream
   await Promise.all([v.play(),model,tracking])
   if(disposed)return
   let width=0,height=0
   const resize=()=>{
    if(!v.videoWidth||!v.videoHeight||(v.videoWidth===width&&v.videoHeight===height))return
    width=v.videoWidth;height=v.videoHeight
    overlay.height=Math.round(overlay.width*height/width)
    recognizer.reset()
    healthy=false;successes=first=last=missing=0;started=performance.now()
    active.current=false;track(false);status('loading')
   }
   resize();v.addEventListener('resize',resize,{signal:controller.signal})
   listen(tr)
  }
  function listen(current:Tracker){
   const id=++generation
   state='inference'
   release=streamFrames(v,current,(row,time)=>{
    if(disposed||ending||id!==generation)return
    if(row?.length!==126||!row.every(Number.isFinite)){fail();return}
    const now=performance.now()
    if(last&&now-last>2200){recognizer.reset();healthy=false;status('loading');first=successes=0}
    first||=now;last=now;frames++;successes++
    if(!healthy&&successes>=3&&now-first>=120){
     if(metrics&&!metrics.startupMs)metrics.startupMs=now-start
     healthy=true;status('ready')
    }
    const l=row.subarray(0,63).some(Boolean),r=row.subarray(63).some(Boolean)
    if(l)left++
    if(r)right++
    const visible=l||r
    if(visible){if(missing)guide('none');missing=0}else missing||=now
    if(active.current!==visible){track(visible);active.current=visible;if(!visible)note(old=>old==='?'?'':old)}
    skeleton(overlay,row)
    if(accepted.current<limit)recognizer.push(current.handsOnly?portraitInput(row,v.videoWidth,v.videoHeight):row,time)
    state=visible?(recognizer.count>=12?'recognizing':'hands detected'):'no hands'
   },s=>{
    inputFps=s.camera;processedFps=s.tracking
    if(metrics){metrics.frames.push(s);if(metrics.frames.length>120)metrics.frames.shift()}
   },fail)
  }
  switchTracker.current=()=>{
   if(disposed||ending||tr?.handsOnly)return
   generation++;release();tr?.close();recognizer.reset()
   clearTimeout(timer);note('');track(false);active.current=false
   skeleton(overlay,new Float32Array(126))
   healthy=false;successes=first=last=missing=frames=left=right=inputFps=processedFps=0
   state='initializing';decision='—';started=performance.now()
   guide('none');status('loading');setHandsOnly(true)
   const next=tr=new Tracker(true)
   next.start().then(()=>{if(!disposed&&!ending)listen(next)}).catch(e=>{if(!ending)fail(e)})
  }
  function leave(){
   if(disposed||ending)return
   cleanup();handlers.current.cancel('focus')
  }
  {
   const options={signal:controller.signal}
   document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()},options)
   window.addEventListener('pagehide',leave,options)
   window.addEventListener('blur',leave,options)
  }
  run().catch(fail)
  return cleanup
 },[source])

 const sign=findSign(feedback)
 const ready=state==='ready',working=state==='loading'||state==='ending'
 const message=state==='ending'?t('Finishing…','مکمل ہو رہا ہے…'):
 full?t('Paused at 20 signs. Remove a sign or finish.','۲۰ اشاروں پر توقف۔ ایک اشارہ ہٹائیں یا مکمل کریں۔'):
 waiting?t('Waiting for camera permission…','کیمرے کی اجازت کا انتظار ہے…'):
 hint==='stall'?t('Tracking delayed. Keep this tab open.','شناخت میں تاخیر ہے۔ ٹیب کھلا رکھیں۔'):
 working?t('Preparing hand tracking…','ہاتھوں کی شناخت کی تیاری…'):
 tracking&&feedback==='?'?t('Couldn’t recognize that sign. Try again.','اشارہ پہچانا نہیں گیا۔ دوبارہ کوشش کریں۔'):
 sign?t(sign.name,sign.ur):tracking?t('Hands in view','ہاتھ نظر آ رہے ہیں'):t('No hands detected','ہاتھ نظر نہیں آ رہے')
 return <div className="capture">
  <div className="camera">
   <div className="feed"><video ref={video} muted playsInline autoPlay/><canvas ref={canvas} width="640" height="480"/></div>
   <div className="feedback" role="status">{working?<LoaderCircle className="spin"/>:sign?<Check/>:tracking?<Activity/>:<Hand/>}{message}</div>
   {!waiting&&state!=='ending'&&<CameraSwitch on toggle={()=>cancel()}/>}
  </div>
  {ready&&hint==='frame'&&!tracking&&<div className="trackingTip">
   <span>{handsOnly?t('Keep your entire hand in view.','پورا ہاتھ کیمرے کے سامنے رکھیں۔'):t('Step back so your hands and shoulders are visible.','تھوڑا پیچھے ہٹیں تاکہ ہاتھ اور کندھے نظر آئیں۔')}</span>
   {diagnostics&&!handsOnly&&<button onClick={()=>switchTracker.current()}>{t('Try hand-only tracking','صرف ہاتھوں کی شناخت آزمائیں')}</button>}
  </div>}
  {diagnostics&&<pre className="diagnostics" lang="en" dir="ltr">{summary}</pre>}
  <div className="controls">
   <span>{ready&&<b dir="ltr">{count} / {limit} · </b>}{full?t('Recognition paused','شناخت رکی ہوئی ہے'):ready?t('Lower your hands between signs.','ہر اشارے کے بعد ہاتھ نیچے کریں۔'):working?t('Keep this tab open.','یہ ٹیب کھلا رکھیں۔'):''}</span>
   {ready?<button className="primary" onClick={()=>end.current()}><Square size={16} fill="currentColor"/>{t('Finish signing','مکمل کریں')}</button>:
   <button onClick={()=>cancel()}>{working?t('Cancel','منسوخ کریں'):t('Back','واپس')}</button>}
  </div>
 </div>
}
