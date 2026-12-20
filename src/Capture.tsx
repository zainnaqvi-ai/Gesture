import {LocalClip} from './LocalClip'
import {trackingState,loading} from './tracking.mjs'
import {calibrate,line,type Result} from './calibrate'
import {winner,cached,remember} from './calibration.mjs'
import {config,candidates,geometry,device,reconcile} from './profile.mjs'
import {useEffect,useRef,useState} from 'react'
import {Activity,Check,Hand,LoaderCircle,Square,Video,VideoOff} from 'lucide-react'
import {Tracker,streamFrames,initModel,session,diagnostics,modelStatus} from './engine'
import {portraitInput} from './hand-slots.mjs'
import {skeleton} from './Visuals'
import {limit} from './grammar.mjs'
import {findSign} from './lexicon.mjs'
import {usePrefs} from './preferences'

import {describe,failure,check,Report} from './Diagnostics'
type Input=Promise<MediaStream>
type Props={recalibrate:boolean;save:(text:string)=>void;source:Input;append:(id:string)=>void;done:()=>void;cancel:(problem?:'denied'|'error'|'focus'|'model')=>void;count:number}
function drawBoxes(c:HTMLCanvasElement,row:Float32Array){
 const ctx=c.getContext('2d')!
 for(const offset of [0,63]){
  const points=row.subarray(offset,offset+63)
  if(!points.some(Boolean))continue
  const x=points.filter((_,i)=>i%3===0),y=points.filter((_,i)=>i%3===1)
  const a=Math.min(...x),b=Math.min(...y)
  ctx.strokeRect(a*c.width,b*c.height,(Math.max(...x)-a)*c.width,(Math.max(...y)-b)*c.height)
 }
}
export function CameraSwitch({on,toggle}:{on:boolean;toggle:()=>void}){
 const {t}=usePrefs()
 return <button className="cameraSwitch" role="switch" aria-label={t('Camera','کیمرہ')} aria-checked={on}
  title={on?t('Turn off camera','کیمرہ بند کریں'):t('Turn on camera','کیمرہ چلائیں')} onClick={toggle}>
  {on?<Video/>:<VideoOff/>}<span aria-hidden="true"/>
 </button>
}
export default function Capture({recalibrate,save,source,append,done,cancel,count}:Props){
 const [startProfile]=useState(device)
 const full=count>=limit
 const {t}=usePrefs()
 const video=useRef<HTMLVideoElement>(null),canvas=useRef<HTMLCanvasElement>(null)
 const [view,status]=useState(loading),state=view.phase,tracking=view.present
 const [round,showRound]=useState<{index:number;seconds:number;rows:Result[];best?:string;saved?:boolean}|null>(null)
 const calibrateAction=useRef((start:boolean)=>{})
 const live=useRef<{stream:MediaStream;tracker:Tracker}|null>(null)
 const [summary,update]=useState('')
 const [hint,guide]=useState<'frame'|'stall'|'none'>('none')
 const [handsOnly,setHandsOnly]=useState(false)
 const switchTracker=useRef((direct=false)=>{}),probe=useRef(()=>{})
 const [testing,test]=useState(false),[direct,cpu]=useState(false),[canTest,enable]=useState(false)
 const [waiting,waitForCamera]=useState(true)
 const [feedback,note]=useState('')
 const end=useRef(()=>{}),target=useRef<HTMLDivElement>(null)
 const handlers=useRef({append,done,cancel});handlers.current={append,done,cancel}
 const accepted=useRef(count)
 accepted.current=count
 useEffect(()=>{
  const gate=trackingState(status)
  let profile=startProfile,running:AbortController|undefined,testingNow=false
  let disposed=false,ending=false,release:()=>Promise<void>|void=()=>{},stream:MediaStream|undefined,tr:Tracker|undefined
  const v=video.current!,overlay=canvas.current!,controller=new AbortController()
  let cameraSettings='',timer=0,seen=false,start=performance.now()
  let checking=false,detectorReady=false,calls=0,usable=0,prior=''
  let last=0,left=0,right=0,missing=0,started=0,frames=0
  let inputFps=0,processedFps=0,decision='—',generation=0
  const metrics=import.meta.env.DEV&&(window as any).__gestureMetrics
  const notify=(s:string)=>{clearTimeout(timer);note(s);timer=window.setTimeout(()=>note(''),2300)}
  const recognizer=session((result,final,ms)=>{
   if(disposed||accepted.current>=limit)return
   decision=result.reason+(final?'':' (partial)')
   if(final){
    if(metrics){metrics.results.push({ms,elapsed:performance.now()-start});if(metrics.results.length>100)metrics.results.shift()}
    if(result.label==='unknown'){notify('?');return}
    accepted.current++;seen=true;handlers.current.append(result.label);notify(result.label)
   }else if(result.label!=='unknown')notify('…')
  },()=>fail(Error('Classifier failed')),()=>calls++)
  function snapshot(){
   const age=last?Math.round(performance.now()-last)+'ms':'—'
   return [
    'Tracker '+gate.current.phase+' · hands '+gate.current.hands+' '+gate.current.reason,
    'FPS input '+inputFps+' · processed '+processedFps+' · age '+age,
    'Frames '+frames+' · usable '+usable+' · L '+left+' · R '+right+' · sequence '+recognizer.count,
    'Live ONNX calls '+calls+' · '+decision,
    cameraSettings&&'Camera w / h / fps / facing '+cameraSettings,describe(v,tr),prior
   ].filter(Boolean).join('\n')
  }
  const health=window.setInterval(()=>{
   if(disposed||ending||checking)return
   const now=performance.now()
   const age=last?now-last:0
   const stalled=last?age>2200:started>0&&now-started>12000
   if(started&&now-started>100000&&!last){fail(Error('Initialization timeout'));return}
   if(stalled){
    gate.reset()
    guide('stall')
    skeleton(overlay,new Float32Array(126))
   }else guide(missing&&now-missing>2500?'frame':'none')
   if(diagnostics)update((stalled?'Stalled\n':'')+snapshot())
  },500)
  function stop(){
   stream?.getTracks().forEach(s=>s.stop());v.srcObject=null
   generation++;release();tr?.close()
   clearInterval(health)
   running?.abort();controller.abort()
  }
  function cleanup(){
   if(disposed)return
   disposed=true;stop();recognizer.cancel();clearTimeout(timer)
  }
  function fail(e?:any){
   if(disposed)return
   gate.reset('failed',failure(e))
   if(diagnostics)save('Stopped · '+failure(e)+'\n'+snapshot())
   cleanup()
   handlers.current.cancel(e?.name==='NotAllowedError'?'denied':modelStatus.state.startsWith('failed')||e?.message==='Classifier failed'?'model':'error')
  }
  async function finish(){
   if(disposed||ending)return
   ending=true;gate.reset('ending');stop()
   await recognizer.finish()
   if(!disposed){if(!seen)note('?');handlers.current.done()}
  }
  end.current=()=>void finish()
  async function run(){
   const initial=cached(profile)
   const offer=profile.calibrate&&(recalibrate||!initial)
   const model=initModel()
   model.catch(()=>{})
   if(!offer){
    tr=Tracker.take(initial??profile.tracker)
    tr.start().catch(()=>{})
   }
   stream=await source
   if(disposed){stream.getTracks().forEach(t=>t.stop());return}
   if(document.hidden||!document.hasFocus()){leave();return}
   waitForCamera(false)
   started=performance.now()
   const camera=stream.getVideoTracks()[0]
   camera.onended=()=>fail(Error('Camera ended'))
   v.srcObject=stream
   cameraSettings=await reconcile(camera,profile)
   if(disposed)return
   await Promise.all([v.play(),model,tr?.start()])
   if(disposed)return
   let width=0,height=0
   const resize=()=>{
    if(!v.videoWidth||!v.videoHeight||(v.videoWidth===width&&v.videoHeight===height))return
    width=v.videoWidth;height=v.videoHeight
    overlay.height=Math.round(overlay.width*height/width)
    recognizer.reset()
    last=missing=0;started=performance.now();gate.reset()
   }
   const options={signal:controller.signal}
   const align=()=>{
    resize()
    const box=target.current
    if(!box||!width||!height)return
    const area=geometry(width,height,v.clientWidth,v.clientHeight,getComputedStyle(v).objectFit,true)
    const [x,y]=area.point(.5,.51)
    const side=Math.min(area.width*.52,area.height*.39)
    Object.assign(box.style,{left:x+'px',top:y+'px',width:side+'px',height:side*1.24+'px'})
   }
   align();v.addEventListener('resize',align,options)
   const observer=new ResizeObserver(align)
   observer.observe(v);controller.signal.addEventListener('abort',()=>observer.disconnect(),{once:true})
   let selected=initial??profile.tracker
   const begin=()=>{
    running?.abort();running=undefined
    const revision=++generation
    checking=false;showRound(null)
    started=performance.now();gate.reset()
    const current=tr??=Tracker.take(selected)
    setHandsOnly(selected.hands);cpu(selected.cpu)
    current.start().then(()=>{if(!disposed&&revision===generation)listen(current)}).catch(e=>{if(!disposed&&revision===generation)fail(e)})
   }
   const prompt=()=>{
    checking=true
    showRound({index:-1,seconds:0,rows:[]})
   }
   calibrateAction.current=async startTest=>{
    if(!checking||disposed)return
    if(!startTest){begin();return}
    if(running)return
    const id=++generation
    running=new AbortController()
    const rows=await calibrate(v,running.signal,(index,seconds,rows)=>{
     if(!disposed&&id===generation)showRound({index,seconds,rows})
    })
    if(disposed||id!==generation)return
    running=undefined
    const best=winner(rows)
    const choice=candidates.find(c=>c.id===best?.id)
    if(choice)selected=choice
    const saved=choice&&remember(profile,choice.id)
    prior='Calibration (hits, FPS, median, jitter, first)\n'+rows.map(line).join('\n')
    showRound({index:candidates.length,seconds:0,rows,best:choice?.id,saved})
   }
   if(profile.mobile){
    const rotate=async()=>{
     if(disposed||ending||testingNow)return
     const next=device()
     if(profile.portrait===next.portrait)return
     profile=next
     const id=++generation
     running?.abort();running=undefined;release();tr?.close();tr=undefined
     detectorReady=false;enable(false);recognizer.reset()
     started=performance.now();last=missing=0
     gate.reset();guide('none')
     cameraSettings=await reconcile(camera,next)
     if(disposed||id!==generation)return
     if(checking)prompt();else begin()
    }
    matchMedia('(orientation: portrait)').addEventListener('change',rotate,options)
   }
   if(offer)prompt();else begin()
  }
  function listen(current:Tracker){
   if(stream&&diagnostics)live.current={stream,tracker:current}
   detectorReady=true;enable(true)
   const id=++generation
   release=streamFrames(v,current,(row,time)=>{
    if(disposed||ending||id!==generation)return
    if(row?.length!==126||!row.every(Number.isFinite)){fail(Error('Invalid landmarks'));return}
    const now=performance.now()
    if(last&&now-last>2200){recognizer.reset();gate.reset()}
    last=now;frames++
    let l=false,r=false
    for(let i=0;i<63&&(!l||!r);i++){l||=!!row[i];r||=!!row[i+63]}
    const currentState=gate.frame(now,Number(l)+Number(r))
    if(currentState.ready&&metrics&&!metrics.startupMs)metrics.startupMs=now-start
    if(l)left++
    if(r)right++
    if(l||r)usable++
    if(currentState.present){if(missing)guide('none');missing=0}else missing||=now
    if(currentState.phase!=='lost'){
     skeleton(overlay,row)
     if(diagnostics)drawBoxes(overlay,row)
    }
    if(currentState.ready&&accepted.current<limit)recognizer.push(current.handsOnly?portraitInput(row,v.videoWidth,v.videoHeight):row,time,currentState.present)
   },s=>{
    inputFps=s.camera;processedFps=s.tracking
    if(metrics){metrics.frames.push(s);if(metrics.frames.length>120)metrics.frames.shift()}
   },fail)
  }
  probe.current=()=>{
   if(!diagnostics||disposed||ending||checking||!tr||!detectorReady)return
   testingNow=true;checking=true;generation++;test(true);enable(false);gate.reset()
   const live=snapshot(),idle=release()
   recognizer.cancel();clearTimeout(timer);note('')
   stream?.getTracks().forEach(s=>s.stop());v.srcObject=null
   skeleton(overlay,new Float32Array(126))
   update('Running local checks…\n'+live)
   void check(tr,idle,controller.signal).then(result=>{
    if(disposed)return
    save(result+'\n\n'+live)
    cleanup();handlers.current.cancel()
   }).catch(fail)
  }
  switchTracker.current=(direct=false)=>{
   if(disposed||ending||checking||!detectorReady||tr?.handsOnly&&!direct)return
   if(diagnostics)prior='\nPrevious tracker\n'+snapshot()
   enable(false);detectorReady=false;cpu(direct);calls=usable=0
   generation++;release();tr?.close();recognizer.reset()
   clearTimeout(timer);note('')
   skeleton(overlay,new Float32Array(126))
   last=missing=frames=left=right=inputFps=processedFps=0
   decision='—';started=performance.now()
   guide('none');gate.reset();setHandsOnly(true)
   const next=tr=new Tracker(config(direct?'cpu':'hands'),direct)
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
 const ready=view.ready,working=state==='loading'||state==='ending'
 const message=round?t('Camera calibration','کیمرے کی جانچ'):testing?t('Checking tracker and classifier…','شناخت کی جانچ جاری ہے…'):state==='ending'?t('Finishing…','مکمل ہو رہا ہے…'):
 full?t('Paused at 20 signs. Remove a sign or finish.','۲۰ اشاروں پر توقف۔ ایک اشارہ ہٹائیں یا مکمل کریں۔'):
 waiting?t('Waiting for camera permission…','کیمرے کی اجازت کا انتظار ہے…'):
 hint==='stall'?t('Tracking delayed. Keep this tab open.','شناخت میں تاخیر ہے۔ ٹیب کھلا رکھیں۔'):
 working?t('Loading model…','ہاتھوں کی شناخت کی تیاری…'):
 feedback==='?'?t('Couldn’t recognize that sign. Try again.','اشارہ پہچانا نہیں گیا۔ دوبارہ کوشش کریں۔'):
 sign?t(sign.name,sign.ur):tracking?t('Hands in view','ہاتھ نظر آ رہے ہیں'):count?t('Ready for the next sign','اگلے اشارے کے لیے تیار'):t('Show your hand','اپنا ہاتھ دکھائیں')
 return <div className="capture">
  <div className="camera">
   <div className="feed"><video ref={video} muted playsInline autoPlay/><canvas ref={canvas} width="640" height="480"/></div>
   {startProfile.guide&&<div aria-hidden="true" ref={target} className="palmGuide" hidden={tracking||testing}/>}
   <div className="feedback" data-phase={state} role="status">{working?<LoaderCircle className="spin"/>:sign?<Check/>:tracking?<Activity/>:<Hand/>}{message}</div>
   {!waiting&&!testing&&state!=='ending'&&<CameraSwitch on toggle={()=>cancel()}/>}
  </div>
  {startProfile.guide&&!testing&&<div className="trackingTip">{t('Move your hand slightly back if it fills the screen.','اگر ہاتھ پوری سکرین پر نظر آئے تو اسے تھوڑا پیچھے کریں۔')}</div>}
  {round&&<div className="calibration">
   <p role="status">{round.index===candidates.length?
    round.best?t('Selected ','انتخاب ')+round.best+(round.saved?'':t(' · This session only',' · صرف اس سیشن میں')):
    t('No setup reached 95% detection, 15 FPS and a first hand within one second. Improve lighting or step back and retry.','شناخت کا ہدف پورا نہیں ہوا۔ روشنی بہتر کریں یا پیچھے ہٹ کر دوبارہ کوشش کریں۔'):
    round.index<0?t('Hold your open palm at arm’s length and keep it there for 4 seconds. Repeat for each of eight short checks. Rest between checks.','کھلی ہتھیلی بازو کے فاصلے پر چار سیکنڈ رکھیں۔ آٹھ مختصر جانچ کے لیے دہرائیں۔'):
    (round.index+1)+' / '+candidates.length+' · '+(round.seconds?t('Hold your palm still','ہتھیلی ساکن رکھیں')+' · '+round.seconds+'s':t('Preparing tracker…','شناخت کی تیاری…'))}</p>
   <div className="trackingTip">
    {(round.index<0||round.index===candidates.length)&&<button onClick={()=>calibrateAction.current(true)}>{round.index<0?t('Start calibration','جانچ شروع کریں'):t('Retry calibration','دوبارہ جانچیں')}</button>}
    <button data-skip onClick={()=>calibrateAction.current(false)}>{round.best?t('Start signing','اشارے شروع کریں'):t('Continue without calibration','جانچ کے بغیر جاری رکھیں')}</button>
   </div>
   {round.rows.length>0&&<pre className="diagnostics" dir="ltr" lang="en">Tracker · hits · FPS · median · jitter · first{'\n'}{round.rows.map(line).join('\n')}</pre>}
  </div>}
  {ready&&hint==='frame'&&!tracking&&<div className="trackingTip">
   <span>{handsOnly?t('Hold your hand at arm’s length, fully inside the frame.','پورا ہاتھ کیمرے کے سامنے رکھیں۔'):t('Step back so your hands and shoulders are visible.','تھوڑا پیچھے ہٹیں تاکہ ہاتھ اور کندھے نظر آئیں۔')}</span>
   {!handsOnly&&<button onClick={()=>switchTracker.current()}>{t('Try hand-only tracking','صرف ہاتھوں کی شناخت آزمائیں')}</button>}
  </div>}
  {diagnostics&&!round&&<>
   {canTest&&<div className="diagnosticActions" lang="en" dir="ltr">
    <button onClick={()=>probe.current()}>Stop camera and run self-test</button>
    {handsOnly&&!direct&&<button onClick={()=>switchTracker.current(true)}>Try CPU tracking</button>}
   </div>}
   {canTest&&ready&&live.current&&<LocalClip {...live.current}/>}
   <Report text={summary}/>
  </>}
  <div className="controls">
   <span>{ready&&<b dir="ltr">{count} / {limit} · </b>}{full?t('Recognition paused','شناخت رکی ہوئی ہے'):ready?t('Lower your hands between signs.','ہر اشارے کے بعد ہاتھ نیچے کریں۔'):working?t('Keep this tab open.','یہ ٹیب کھلا رکھیں۔'):''}</span>
   {ready?<button className="primary" onClick={()=>end.current()}><Square size={16} fill="currentColor"/>{t('Finish signing','مکمل کریں')}</button>:
   <button onClick={()=>cancel()}>{working?t('Cancel','منسوخ کریں'):t('Back','واپس')}</button>}
  </div>
 </div>
}
