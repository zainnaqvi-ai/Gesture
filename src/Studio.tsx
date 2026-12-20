import {device} from './profile.mjs'
import {useCallback,useEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,ChevronDown,PencilLine,BookOpen,Check,Expand,Languages as Globe,LoaderCircle,LockKeyhole,Menu,MessageCircle,RotateCcw,Sparkles,Square,Video,VideoOff,Volume2,X} from 'lucide-react'
import {useContinuity} from './continuity'
import {enhanced,cinema,spatial} from './visual-mode'
import {Journey,Portrait,useJourney} from './Journey'
import {limit} from './grammar.mjs'
import {findSign,needsClarification} from './lexicon.mjs'
import {recognized,verifyResponse} from './readings.mjs'
import {HandOff,Mark,Sculpture,Quality,rememberSurface} from './Visuals'
import {useSpeech,type Phrase} from './speech'
import {Preferences,usePreferences} from './preferences'
import {Settings,Learn,About} from './Pages'
import {diagnostics} from './engine'
import {Report} from './Diagnostics'
import {restored,Capture,CameraSwitch,discardCamera,initModel,prepareCamera,cameraConstraints} from './camera'

type Page='home'|'sign'|'learn'|'settings'|'about'
type Source=Promise<MediaStream>
type Answer=Phrase&{action:'compose'|'clarify';prepareSpeech:boolean;problem?:string
 scope?:{unresolved:string[];proposed:string[]}
 review?:{merged:boolean;assistance:boolean;list:boolean;personal:boolean}}
export default function Studio(){
 const preferences=usePreferences(),{prefs:p,change,t}=preferences
 const [page,route]=useState<Page>('home'),[menu,open]=useState(false)
 const [entry,transition]=useState<'idle'|'moving'|'prompt'>('idle')
 const entering=entry==='moving'
 const [report,saveReport]=useState('')
 const [cameraError,setCameraError]=useState<'denied'|'error'|'focus'|'model'>()
 const [blocked,setBlocked]=useState(false)
 useEffect(()=>{
  if(page!=='sign'||!navigator.permissions?.query)return
  let ended=false,permission:PermissionStatus|undefined
  const sync=()=>{
   const denied=permission?.state==='denied'
   setBlocked(denied)
   if(!denied)setCameraError(old=>old==='denied'?undefined:old)
  }
  navigator.permissions.query({name:'camera' as PermissionName}).then(value=>{
   if(ended)return
   permission=value
   sync()
   value.addEventListener('change',sync)
  }).catch(()=>{}) // Some browsers only support getUserMedia.
  return ()=>{ended=true;permission?.removeEventListener('change',sync)}
 },[page])
 const [source,capture]=useState<Source>(),[review,setReview]=useState(false)
 const [ids,edit]=useState<string[]>([]),[pending,wait]=useState(false),[answer,show]=useState<Answer>()
 const voice=useSpeech(p),dialog=useRef<HTMLDialogElement>(null)
 const consent=useRef<HTMLDialogElement>(null)
 const request=useRef<AbortController|null>(null)
 const [expanded,expand]=useState(false)
 const [approved,approve]=useState(false)
 const [options,offer]=useState<Answer[]>([])
 const [choosing,choose]=useState(false)
 const [exited,setExited]=useState(false)
 const visited=useRef(false)
 const quiet=preferences.reduced||p.appearance==='contrast'
 const scene=useJourney(quiet,()=>{
  const d=consent.current
  if(!d||d.open)return
  d.show()
  d.querySelector('h2')?.focus()
 },()=>allowCamera(true),()=>navigate('home'))
 const [denied,deny]=useState(false)
 const links:[Page,string][]=[['sign',t('Signing','اشارے')],['learn',t('Learn PSL','اشارے سیکھیں')],['settings',t('Settings','ترتیبات')],['about',t('About','تعارف')]]
 function clearMessage(){offer([]);choose(false);expand(false);approve(false);request.current?.abort();request.current=null;voice.forget();show(undefined);wait(false)}
 function reset(){setExited(false);clearMessage();edit([]);capture(undefined);setReview(false)}
 function navigate(next:Page){
  voice.stop();open(false);expand(false)
  if(next===page){if(scene.active)scene.skip();return}
  if(cinema){
   if(scene.active)consent.current?.close()
   scene.reset()
   if(next!=='home')deny(false)
  }
  if(source){capture(undefined);setReview(false);setExited(true)}
  if(pending)clearMessage()
  if(next!=='sign'){setCameraError(undefined)}
  if(next==='sign'&&(page==='home'||!review)){
   if(restored){
    if(!spatial)warm()
   }else if(page==='home'&&!(navigator as Navigator&{connection?:{saveData:boolean}}).connection?.saveData){
    warm()
    prepareCamera()
   }
   if(cinema&&page==='home'){
    setReview(false);setExited(false)
    scene.start()
   }else if(!cinema&&!visited.current){
    rememberSurface()
    visited.current=true
    transition('moving')
   }else if(!cinema&&page==='home'&&!review)transition('prompt')
  }
  route(next)
  window.scrollTo(0,0)
 }
 const arrived=useCallback(()=>transition('prompt'),[])
 useEffect(()=>{
  if(entry!=='prompt')return
  transition('idle')
  if(!review)askCamera()
 },[entry,review])
 function askCamera(){
  voice.stop()
  consent.current?.showModal()
  consent.current?.querySelector('h2')?.focus()
 }
 function allowCamera(fromScene=false){
  if(!fromScene&&!consent.current?.open)return
  consent.current?.close()
  setExited(false)
  setCameraError(undefined)
  clearMessage()
  const camera=navigator.mediaDevices?.getUserMedia?.({video:cameraConstraints(),audio:false})??Promise.reject(Error('Camera unavailable'))
  camera.catch(()=>{})
  if(restored&&spatial)warm()
  capture(camera)
 }
 useEffect(()=>{
  if(restored)return
  const hidden=()=>{if(document.hidden)discardCamera()}
  document.addEventListener('visibilitychange',hidden)
  window.addEventListener('pagehide',discardCamera)
  window.addEventListener('blur',discardCamera)
  return ()=>{
   document.removeEventListener('visibilitychange',hidden)
   window.removeEventListener('pagehide',discardCamera)
   window.removeEventListener('blur',discardCamera)
   if(page==='sign')discardCamera()
  }
 },[page])
 const warm=()=>{if(!(navigator as Navigator&{connection?:{saveData:boolean}}).connection?.saveData)initModel().catch(()=>{})}
 function remove(i:number){clearMessage();edit(list=>list.filter((_,k)=>k!==i))}
 const finish=()=>{capture(undefined);setReview(true)}
 function pick(option:Answer){
  voice.forget();approve(false);choose(false);show(option)
 }
 async function compose(){
  if(pending||request.current)return
  continuity.remember()
  clearMessage();wait(true)
  const ctrl=request.current=new AbortController()
  const clarify=needsClarification(ids)
  const timeout=window.setTimeout(()=>ctrl.abort('timeout'),13000)
  let issue='network'
  try{
   const r=await fetch('/api/compose',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids}),signal:ctrl.signal})
   // A proxy or local request limiter is not evidence of a provider rate limit.
   if(!r.ok){
    issue=r.status===429?'busy':[408,504].includes(r.status)?'timeout':'route'
    throw Error()
   }
   issue='malformed'
   const result=await r.json()
   if(!verifyResponse(result,ids,clarify,import.meta.env.DEV))throw Error()
   if(request.current!==ctrl||ctrl.signal.aborted)return
   const {alternatives,...primary}=result
   const choices:Answer[]=[primary,...alternatives].map(item=>({...item,ids:item.spokenIds??ids,personal:clarify,
    action:primary.action,prepareSpeech:primary.prepareSpeech}))
   offer(choices)
   choose(clarify&&choices.length>1)
   show(choices[0])
  }catch{
   if(request.current!==ctrl||ctrl.signal.aborted&&ctrl.signal.reason!=='timeout')return
   show({...recognized(ids,clarify),ids,personal:clarify,problem:ctrl.signal.aborted?'timeout':issue,
    action:clarify?'clarify':'compose',prepareSpeech:false})
  }finally{clearTimeout(timeout);if(request.current===ctrl){request.current=null;wait(false)}}
 }
 const msg=!choosing&&answer?.prepareSpeech&&!answer.problem?answer:undefined
 const continuity=useContinuity(msg,page==='sign'&&review&&!expanded)
 const ur=p.ui==='ur'
 const unblock=t('Allow camera access in your browser and try again.','براؤزر میں کیمرے کی اجازت دے کر دوبارہ کوشش کریں۔')
 const welcome=page==='home'
 const speechName=p.speech==='ur'?t('Urdu','اردو'):t('English','انگریزی')
 useEffect(()=>{voice.stop()},[p.speech,p.text])
 useEffect(()=>{
  const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')open(false)}
  document.addEventListener('keydown',esc)
  return ()=>document.removeEventListener('keydown',esc)
 },[])
 const messageRef=useRef<HTMLHeadingElement>(null)
 useEffect(()=>{
  if(msg&&page==='sign'&&review){
   window.scrollTo(0,0)
   messageRef.current?.focus({preventScroll:true})
  }
 },[msg,page,review])
 function language(key:'text'|'speech'){
  const audio=key==='speech'
  const label=audio?t('Speech language','آواز کی زبان'):t('Message language','پیغام کی زبان')
  return <label>
   <span>{audio?t('Audio','آواز'):t('Text','متن')}</span>
   <strong lang={p[key]}>{p[key]==='ur'?'اردو':'English'}</strong><ChevronDown aria-hidden="true"/>
   <select aria-label={label} value={p[key]} onChange={e=>change({[key]:e.target.value})}>
    <option lang="en" value="en">English</option><option lang="ur" value="ur">اردو</option>
   </select>
  </label>
 }
 function output(full=false){
  if(!msg)return null
  const length=msg[p.text].length
  return <div className="result" data-size={length>110?'long':length>54?'medium':'short'}>
   <h1 ref={full?undefined:messageRef} tabIndex={0} lang={p.text} dir={p.text==='ur'?'rtl':'ltr'} key={p.text} aria-live="polite">{msg[p.text]}</h1>
   <div className="languageControls">{language('text')}{language('speech')}</div>
   {p.speech==='ur'&&voice.cloud&&<p className="attribution">{t('Play sends approved Urdu to the speech service.','پلے دبانے پر اردو عبارت آواز کی سروس کو بھیجی جاتی ہے۔')}</p>}
   <div className="tools">
    {!approved?<button className="primary" onClick={()=>approve(true)}><Check/>{t('Approve message','پیغام منظور کریں')}</button>:
    <button className="primary" onClick={()=>{voice.play(msg,p.speech,approved)}}>
     {voice.audible?<span aria-hidden="true" className="pulse">{[1,2,3,4,5].map(i=><i key={i}/>)}</span>:voice.speaking?<Square fill="currentColor"/>:voice.phase==='ended'?<RotateCcw/>:<Volume2/>}
     {voice.speaking?t('Stop','روکیں'):(voice.phase==='ended'?t('Replay','دوبارہ سنیں'):t('Play','سنیں'))+' · '+speechName}
    </button>}
    {!full&&<div className="secondaryTools">
     <button onClick={()=>{expand(true);dialog.current?.showModal()}}><Expand/>{t('Full screen','پوری سکرین')}</button>
     {options.length>1&&<button onClick={()=>{voice.forget();approve(false);choose(true)}}>{t('Other wordings','دوسرے انداز')}</button>}
     <button onClick={clearMessage}><PencilLine/>{t('Edit signs','اشارے درست کریں')}</button>
    </div>}
   </div>
   <p role="status">{voice.phase==='loading'?t('Preparing audio…','آواز تیار ہو رہی ہے…'):voice.notice==='unavailable'?t('Speech unavailable. Your message is still here.','آواز دستیاب نہیں۔ آپ کا پیغام یہاں موجود ہے۔'):voice.notice==='substitute'?t('Using another English voice.','دوسری انگریزی آواز استعمال ہو رہی ہے۔'):voice.notice?notice(voice.notice,true):voice.audible?t('Playing','آواز جاری ہے'):voice.phase==='ended'?t('Playback complete','آواز مکمل ہو گئی'):''}</p>
  </div>
 }
 function notice(problem?:string,speech=false){
  if(speech&&problem==='local')return t('Using a local Urdu voice.','مقامی اردو آواز استعمال ہو رہی ہے۔')
  const composition:Record<string,string>={
   configuration:t('AI composition is not configured.','اے آئی کی ترتیبات مکمل نہیں ہیں۔'),
   credentials:t('The AI service denied access.','اے آئی سروس نے رسائی نہیں دی۔'),
   plan:t('The AI service plan is unavailable.','اے آئی سروس کا پلان دستیاب نہیں ہے۔'),
   busy:t('Composition is busy. Try again shortly.','سروس مصروف ہے۔ کچھ دیر بعد دوبارہ کوشش کریں۔'),
   route:t('The composition service could not handle the request.','سروس درخواست پر کارروائی نہیں کر سکی۔'),
   network:t('Could not connect to the composition service.','عبارت کی سروس سے رابطہ نہیں ہو سکا۔'),
   offline:t('The AI provider is unavailable.','اے آئی سروس دستیاب نہیں ہے۔')
  }
  const reason=!speech&&problem&&Object.hasOwn(composition,problem)?composition[problem]:problem==='truncated'?t('AI composition stopped before completion.','اے آئی کی عبارت مکمل نہیں ہوئی۔'):problem==='quota'?t('Usage allowance exhausted.','استعمال کی حد ختم ہو گئی ہے۔'):problem==='rate'?t('Too many requests. Try again shortly.','کچھ دیر بعد دوبارہ کوشش کریں۔'):problem==='length'?t('Message too long for cloud speech.','آن لائن آواز کے لیے پیغام بہت طویل ہے۔'):problem==='grounding'?t('Wording could not be verified.','عبارت کی تصدیق نہیں ہو سکی۔'):problem==='timeout'?t('AI composition timed out.','عبارت بنانے کا وقت ختم ہو گیا۔'):problem==='malformed'?t('AI returned an unreadable response.','اے آئی کا جواب پڑھا نہیں جا سکا۔'):speech?t('Cloud voice unavailable.','آن لائن آواز دستیاب نہیں۔'):t('AI composition is unavailable right now.','اے آئی فی الحال عبارت نہیں بنا سکتی۔')
  return reason+' '+(speech?t('Using local Urdu.','مقامی اردو آواز استعمال ہو رہی ہے۔'):t('Showing recognized signs only.','صرف شناخت شدہ اشارے دکھائے جا رہے ہیں۔'))
 }
 const origin=answer?.problem?notice(answer.problem):''
 const retry=<button onClick={()=>compose()} disabled={pending}>{t('Retry composition','پیغام دوبارہ بنائیں')}</button>
 const flags=answer?.review
 const loose=answer?.scope?.unresolved.map(ref=>{
  const sign=findSign(ids[Number(ref.slice(1))-1])!
  return t(sign.name,sign.ur)
 }).join(ur?'، ':', ')
 const clarification=flags&&[
  flags.merged&&t('Use just one greeting?','کیا ایک ہی سلام رکھیں؟'),
  flags.assistance&&t('Are you asking for help for yourself?','کیا آپ اپنے لیے مدد مانگ رہے ہیں؟'),
  loose&&answer&&answer.ids.length<ids.length&&t('Leave these signs out?','کیا یہ اشارے چھوڑ دیں؟')+' '+loose,
  flags.list&&answer?.ids.length===ids.length&&t('The items are listed separately. Is that right?','چیزیں الگ درج ہیں۔ کیا یہ درست ہے؟')
 ].filter(Boolean).join(' ')
 const availability=<p className="signAvailability">
  {t('Sorry, sign recognition is currently available only on laptops and desktops. You can still ','معذرت، فی الحال اشاروں کی شناخت صرف لیپ ٹاپ اور ڈیسک ٹاپ پر دستیاب ہے۔ آپ موبائل پر بھی ')}
  <button type="button" role="link" onClick={()=>navigate('learn')}>{t('explore PSL','پاکستانی اشاروں کی زبان سیکھ')}</button>
  {t(' on mobile.',' سکتے ہیں۔')}
 </p>
 const strip=ids.length>0&&<div ref={continuity.strip} className="strip" aria-label={t('Recognized signs','شناخت شدہ اشارے')}>
  {ids.map((id,i)=>{const s=findSign(id)!,name=t(s.name,s.ur)
   return <button key={i} aria-label={t('Remove ','حذف کریں ')+name} onClick={()=>remove(i)}>{name}<X size={15}/></button>})}
 </div>
 return <Preferences.Provider value={preferences}>
  <Quality welcome={welcome}/>
  {scene.active&&<Journey phase={scene.phase} skip={scene.skip}/>}
  {entering&&<HandOff arrived={arrived}/>}
  <a className="skip" href="#main" inert={entering}>{t('Skip to content','مواد پر جائیں')}</a>
  <header inert={entering}>
   <button className="brand" onClick={()=>navigate('home')} aria-label={t('Gesture home','جیسچر کا مرکزی صفحہ')}><Mark/>Gesture</button>
   <nav id="nav" className={menu?'open':''}>{links.map(([id,label])=><button key={id} aria-current={page===id?'page':undefined} onClick={()=>navigate(id)}>{label}</button>)}</nav>
   <div className="utilities"><button onClick={()=>{open(false);change({ui:ur?'en':'ur'})}} aria-label={t('Switch interface to Urdu','انگریزی میں دیکھیں')}><Globe/><span lang={ur?'en':'ur'}>{ur?'English':'اردو'}</span></button>
   <button className="mobile" aria-expanded={menu} aria-controls="nav" aria-label={t('Menu','مینو')} onClick={()=>open(!menu)}>{menu?<X/>:<Menu/>}</button></div>
  </header>
  <main id="main" tabIndex={-1} key={page} inert={entering}>
   {exited&&(!cinema||!welcome)&&page!=='sign'&&<small className="cameraNotice" role="status">{t('Camera off · You left Signing','کیمرہ بند ہے · آپ نے سیکشن بدل دیا')}</small>}
   {page==='learn'?<Learn/>:page==='settings'?<Settings cloud={voice.cloud} calibrate={diagnostics&&!restored&&device().calibrate?()=>{
    setReview(false);navigate('sign');transition('prompt')
   }:undefined}/>:page==='about'?<About/>:<>
    {!welcome&&<dialog className="consent" data-stage={scene.active?'cinema':undefined} ref={consent} onClose={()=>{if(!source)discardCamera()}}
     onKeyDown={e=>{if(scene.active&&e.key==='Escape'){e.preventDefault();navigate('home')}}} aria-labelledby="camera-title" aria-describedby="camera-details">
     <div className="consentMark"><Video aria-hidden="true"/></div>
     <h2 id="camera-title" tabIndex={-1}>{t('Use your camera?','کیمرہ استعمال کریں؟')}</h2>
     <p id="camera-details">{blocked?unblock:t('Gesture uses your camera to recognize signs during this session. Video stays on this device. Your microphone stays off.','جیسچر اس سیشن میں اشارے پہچاننے کے لیے کیمرہ استعمال کرے گا۔ ویڈیو اسی آلے پر رہے گی اور مائیکروفون بند رہے گا۔')}</p>
     <button className="primary" onClick={()=>scene.active?scene.accept():allowCamera()}><Video/>{blocked?t('Retry camera','کیمرہ دوبارہ آزمائیں'):t('Allow camera access','کیمرے کی اجازت دیں')}</button>
     <div className="consentOptions">
      <button onClick={()=>scene.active?navigate('home'):consent.current?.close()}>{t('Cancel','منسوخ کریں')}</button>
     </div>
    </dialog>}
    {welcome?<section className={enhanced&&!cinema&&visited.current?'welcome returning':'welcome'}>
     <div className="intro">
      <div className="eyebrow"><i/>{t('Pakistan Sign Language','پاکستانی اشاروں کی زبان')}</div>
      <h1>{t('Your hands.','میرے اشارے،')}<br/><em>{t('Your voice.','میری آواز')}</em></h1>
      <p>{t('Sign a short message. Read it or play it aloud in English or Urdu.','مختصر پیغام اشاروں میں دیں۔ اسے انگریزی یا اردو میں پڑھیں یا سنیں۔')}</p>
      {denied&&<p role="alert">{unblock}</p>}
      <div className="actions">
       <button className="primary" onPointerEnter={spatial?undefined:warm} onFocus={spatial?undefined:warm} onClick={()=>navigate('sign')}><Video/>{denied?t('Retry','دوبارہ کوشش کریں'):t('Start Signing','اشارے شروع کریں')}<ArrowRight className="arrow"/></button>
      </div>
      <small><LockKeyhole size={15}/>{t('Your video stays on this device.','آپ کی ویڈیو اسی آلے پر رہتی ہے۔')}</small>
     </div>
     {cinema?<Portrait/>:<Sculpture/>}
    </section>:source||!review?<section className="signing" inert={scene.active} aria-label={links[0][1]}>
     {source?<Capture notice={availability} save={saveReport} source={source} append={id=>edit(a=>[...a,id])} count={ids.length} done={finish} cancel={problem=>{
      capture(undefined);setReview(false);setCameraError(problem)
      if(cinema&&problem==='denied'){deny(true);navigate('home')}
      else if(scene.active)scene.reset('camera')
     }}/>:<>
      <div className="camera idleCamera">
       <CameraSwitch on={false} toggle={askCamera}/>
       <div className="idleContent">
        <VideoOff aria-hidden="true"/>
        <h1>{t('Camera is off','کیمرہ بند ہے')}</h1>
        {(cameraError||blocked)&&<p role="alert">{blocked||cameraError==='denied'?unblock:cameraError==='focus'?t('Camera paused while you were away.','کیمرہ رک گیا ہے۔'):t('Signing was interrupted.','اشاروں کی شناخت رک گئی ہے۔')}</p>}
        {exited&&<p role="status">{t('Camera stopped when you left Signing.','سیکشن بدلنے پر کیمرہ بند ہو گیا۔')}</p>}
        <button className="primary" onClick={askCamera}><Video/>{cameraError||blocked?t('Retry','دوبارہ کوشش کریں'):t('Turn on camera','کیمرہ چلائیں')}</button>
       </div>
      </div>
      {availability}
      {diagnostics&&report&&<Report text={report}/>}
      <div className="controls">

       {ids.length>0&&<button className="primary" onClick={finish}><Check/>{t('Review signs','اشارے دیکھیں')}</button>}
      </div>
     </>}
     {strip}
    </section>:<section className={msg?'review hasMessage':'review'}>
     <div className="topline">
      <button onClick={reset}><ArrowLeft className="arrow"/>{t('Start over','دوبارہ شروع کریں')}</button>
      {ids.length<limit&&<button onClick={askCamera}><Video/>{ids.length?t('Sign more','مزید اشارے'):t('Try again','دوبارہ کوشش کریں')}</button>}
     </div>
     {msg?<>{output()}
      <dialog ref={dialog} onClose={()=>{expand(false);voice.stop()}} aria-label={t('Message','پیغام')}>
       <button className="dismiss" aria-label={t('Close','بند کریں')} onClick={()=>dialog.current?.close()}><X/></button>{expanded&&output(true)}
      </dialog>
     </>:ids.length?<>
      <h1>{answer?.problem?t('Review your signs','اشارے دیکھیں'):choosing?t('Which meaning fits?','آپ کا کیا مطلب ہے؟'):answer?t('Is this what you mean?','کیا آپ کا یہی مطلب ہے؟'):t('Review your signs','اشارے دیکھیں')}</h1>
      {strip}
      {answer?.problem?<><p role="status">{origin}</p><div className="actions">{retry}<button onClick={clearMessage}><PencilLine/>{t('Edit signs','اشارے درست کریں')}</button></div></>:choosing?<><div className="actions">
       {options.map((option,i)=><button key={i} lang={p.text} dir="auto" onClick={()=>pick(option)}>
        {option.review?.merged&&<small lang={p.ui}>{t('Repeated greeting combined','دہرایا ہوا سلام ایک بار')} · </small>}{option[p.text]}
       </button>)}
       <button onClick={clearMessage}><PencilLine/>{t('Edit signs','اشارے درست کریں')}</button>
      </div></>:answer?<><p className="reading" lang={p.text} dir="auto">{answer[p.text]}</p>
       {clarification&&<small role="status">{clarification}</small>}
       <div className="actions"><button className="primary" onClick={()=>{continuity.remember();show({...answer,action:'compose',prepareSpeech:true})}}><Check/>{t('Yes, use this','جی ہاں، یہی مطلب ہے')}</button>{options.length>1&&<button onClick={()=>choose(true)}>{t('Other wordings','دوسرے انداز')}</button>}<button onClick={clearMessage}><PencilLine/>{t('Edit signs','اشارے درست کریں')}</button></div>
      </>:<><p>{t('Select a sign to remove it. Compose when the order is right.','حذف کرنے کے لیے اشارہ منتخب کریں۔ ترتیب درست ہو تو پیغام بنائیں۔')}</p>
       <button className="primary" disabled={pending} onClick={()=>compose()}>{pending?<LoaderCircle className="spin"/>:<Sparkles/>}{pending?t('Composing…','تیار ہو رہا ہے…'):t('Compose message','پیغام بنائیں')}</button></>}
     </>:<><MessageCircle/><h1>{t('No signs recognized','اشارہ پہچانا نہیں گیا')}</h1>
     <p>{t('Keep both hands in view. Pause briefly between signs.','دونوں ہاتھ سامنے رکھیں۔ اشاروں کے درمیان وقفہ دیں۔')}</p>
     <button onClick={()=>navigate('learn')}><BookOpen/>{links[1][1]}</button></>}
    </section>}
    {welcome&&<footer>
    <span lang={ur?'en':'ur'} dir={ur?'ltr':'rtl'}>{t('میرے اشارے، میری آواز','Your hands. Your voice.')}</span></footer>}
   </>}
  </main>
 </Preferences.Provider>
}
