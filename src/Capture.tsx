import {useEffect,useRef,useState} from 'react'
import {Activity,Check,Hand,LoaderCircle,Square,Video,VideoOff} from 'lucide-react'
import {Tracker,streamFrames,initModel,session} from './engine'
import {skeleton} from './Visuals'
import {limit} from './grammar.mjs'
import {findSign} from './lexicon.mjs'
import {usePrefs} from './preferences'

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
  const metrics=import.meta.env.DEV&&(window as any).__gestureMetrics
  const notify=(s:string)=>{clearTimeout(timer);note(s);timer=window.setTimeout(()=>note(''),2300)}
  const recognizer=session((result,final,ms)=>{
   if(disposed||accepted.current>=limit)return
   if(final){
    if(metrics){metrics.results.push({ms,elapsed:performance.now()-start});if(metrics.results.length>100)metrics.results.shift()}
    if(result.label==='unknown'){notify('?');return}
    accepted.current++;seen=true;handlers.current.append(result.label);notify(result.label)
   }else if(result.label!=='unknown')notify('…')
  },()=>fail())
  function stop(){
   stream?.getTracks().forEach(s=>s.stop());v.srcObject=null
   release();tr?.close()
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
   model.catch(()=>{})
   tr=Tracker.take()
   const tracking=tr.start()
   tracking.catch(()=>{})
   stream=await source
   if(disposed){stream.getTracks().forEach(t=>t.stop());return}
   if(document.hidden||!document.hasFocus()){leave();return}
   waitForCamera(false)
   const camera=stream.getVideoTracks()[0]
   camera.onended=()=>fail()
   v.srcObject=stream
   await Promise.all([v.play(),model,tracking])
   if(disposed)return
   const resize=()=>{
    if(v.videoWidth&&v.videoHeight)overlay.height=Math.round(overlay.width*v.videoHeight/v.videoWidth)
   }
   resize();v.addEventListener('resize',resize,{signal:controller.signal})
   let first=true
   release=streamFrames(v,tr,(row,time)=>{
    if(first){
     if(row?.length!==126){fail();return}
     first=false
     if(metrics)metrics.startupMs=performance.now()-start
     status('ready')
    }
    const visible=row.some(Boolean)
    if(active.current!==visible){track(visible);active.current=visible}
    skeleton(overlay,row)
    if(accepted.current<limit)recognizer.push(row,time)
   },s=>{if(metrics){metrics.frames.push(s);if(metrics.frames.length>120)metrics.frames.shift()}},fail)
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
 working?t('Preparing hand tracking…','ہاتھوں کی شناخت کی تیاری…'):
 feedback==='?'?t('Couldn’t recognize that sign. Try again.','اشارہ پہچانا نہیں گیا۔ دوبارہ کوشش کریں۔'):
 sign?t(sign.name,sign.ur):tracking?t('Hands in view','ہاتھ نظر آ رہے ہیں'):t('Ready to sign','اشارہ کریں')
 return <div className="capture">
  <div className="camera">
   <div className="feed"><video ref={video} muted playsInline autoPlay/><canvas ref={canvas} width="640" height="480"/></div>
   <div className="feedback" role="status">{working?<LoaderCircle className="spin"/>:sign?<Check/>:tracking?<Activity/>:<Hand/>}{message}</div>
   {!waiting&&state!=='ending'&&<CameraSwitch on toggle={()=>cancel()}/>}
  </div>
  <div className="controls">
   <span>{ready&&<b dir="ltr">{count} / {limit} · </b>}{full?t('Recognition paused','شناخت رکی ہوئی ہے'):ready?t('Lower your hands between signs.','ہر اشارے کے بعد ہاتھ نیچے کریں۔'):working?t('Keep this tab open.','یہ ٹیب کھلا رکھیں۔'):''}</span>
   {ready?<button className="primary" onClick={()=>end.current()}><Square size={16} fill="currentColor"/>{t('Finish signing','مکمل کریں')}</button>:
   <button onClick={()=>cancel()}>{working?t('Cancel','منسوخ کریں'):t('Back','واپس')}</button>}
  </div>
 </div>
}
