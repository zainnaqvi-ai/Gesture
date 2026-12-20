import {useLayoutEffect,useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {spatial,cinema} from './visual-mode'
import {monitor} from './quality'
import {usePrefs} from './preferences'
import meshPoster from './hand-poster.webp?inline'
import './journey.css'
import './spatial-polish.css'
import nodes from './joints.json'

type Phase='welcome'|'transitioning'|'consent'|'waiting'|'resolving'|'camera'
type Run={start:number;skip:boolean;allowed:boolean;ready:boolean;timer:number;query:boolean;beat:boolean}
export function useJourney(quiet:boolean,open:()=>void,grant:()=>void,home:()=>void){
 const [phase,set]=useState<Phase>('welcome')
 const run=useRef<Run|null>(null)
 const actions=useRef({open,grant,home})
 actions.current={open,grant,home}
 const active=phase!=='welcome'&&phase!=='camera'
 useLayoutEffect(()=>{
  if(!spatial)return
  const meta=document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if(!meta)return
  const old=meta.content
  const night=active||document.querySelector('.welcome')
  meta.content=night?'#090617':getComputedStyle(document.body).backgroundColor
  return ()=>{meta.content=old}
 })
 function reset(next:Phase='welcome'){
  if(run.current)clearTimeout(run.current.timer)
  run.current=null
  document.querySelector('.leavingTitle')?.remove()
  set(next)
 }
 function advance(r:Run){
  if(run.current!==r||!r.beat||r.query)return
  clearTimeout(r.timer)
  if(!r.allowed){
   set('consent');actions.current.open();return
  }
  if(r.skip){reset('camera');return}
  if(!r.ready){set('waiting');return}
  r.timer=window.setTimeout(()=>{
   if(run.current!==r)return
   const camera=document.querySelector('.capture .camera')?.getBoundingClientRect()
   const stage=document.querySelector('.dolly') as HTMLElement|null
   if(camera&&stage){
    stage.style.setProperty('--landW',String(camera.width/stage.offsetWidth))
    stage.style.setProperty('--landH',String(camera.height/stage.offsetHeight))
    stage.style.setProperty('--landY',camera.top+camera.height/2-innerHeight/2+'px')
   }
   set('resolving')
   r.timer=window.setTimeout(()=>reset('camera'),900)
  },Math.max(0,r.start+2400-performance.now()))
 }
 function accept(){
  const r=run.current
  if(!r||r.allowed)return
  r.allowed=true
  actions.current.grant()
  advance(r)
 }
 function start(){
  if(run.current)return
  const tile=document.querySelector('.portrait')?.getBoundingClientRect()
  const w=innerWidth<=800?Math.min(innerWidth*(spatial?.52:.49),innerHeight*.48):Math.min(innerWidth*.42,innerHeight*.59)
  const style=document.documentElement.style
  style.setProperty('--sx',tile?tile.left+tile.width/2-innerWidth/2+'px':'0px')
  style.setProperty('--sy',tile?tile.top+tile.height/2-innerHeight/2+'px':'0px')
  style.setProperty('--sz',String(tile?tile.width/w:1))
  const title=document.querySelector('.welcome .intro h1')
  if(title&&!quiet){
   const rect=title.getBoundingClientRect()
   const ghost=title.cloneNode(true) as HTMLElement
   const font=getComputedStyle(title)
   Object.assign(ghost.style,{position:'fixed',top:rect.top+'px',left:rect.left+'px',width:rect.width+'px',
    margin:'0',fontSize:font.fontSize,lineHeight:font.lineHeight,fontWeight:font.fontWeight,letterSpacing:font.letterSpacing})
   ghost.setAttribute('aria-hidden','true')
   ghost.className='leavingTitle'
   document.body.append(ghost)
   const a=ghost.animate([{opacity:1},{opacity:0,transform:'perspective(850px) translateZ(-120px) translateY(-10px)'}],{duration:420,easing:'cubic-bezier(.24,.75,.22,1)'})
   a.finished.then(()=>ghost.remove(),()=>ghost.remove())
  }
  if(!history.state?.gestureStart)history.pushState({gestureStart:true},'',location.href)
  const r:Run={start:performance.now(),skip:quiet,allowed:false,ready:false,timer:0,query:true,beat:quiet}
  run.current=r;set('transitioning')
  if(!quiet)r.timer=window.setTimeout(()=>{r.beat=true;advance(r)},1500)
  function decide(granted:boolean){
   if(run.current!==r||!r.query)return
   r.query=false
   if(granted)accept()
   else advance(r)
  }
  try{
   if(navigator.permissions?.query)navigator.permissions.query({name:'camera' as PermissionName}).then(s=>decide(s.state==='granted'),()=>decide(false))
   else decide(false)
  }catch{decide(false)}
 }
 function skip(){
  const r=run.current
  if(!r)return
  r.skip=true;r.beat=true
  if(!r.allowed&&phase==='consent')return
  if(!r.allowed)document.querySelectorAll('.journey *').forEach(el=>el.getAnimations().forEach(a=>a.finish()))
  advance(r)
 }
 useEffect(()=>{
  if(!cinema)return
  const back=()=>actions.current.home()
  window.addEventListener('popstate',back)
  return ()=>{window.removeEventListener('popstate',back);if(run.current)clearTimeout(run.current.timer);run.current=null}
 },[])
 useEffect(()=>{
  if(!active)return
  const r=run.current
  if(!r)return
  const cancel=monitor(3300)
  const check=()=>{
   const video=document.querySelector<HTMLVideoElement>('.capture video')
   const preview=spatial&&video&&!video.paused&&video.readyState>=2
   if(r.allowed&&!r.ready&&(preview||document.querySelector('.capture .controls .primary'))){
    r.ready=true;advance(r)
   }
  }
  const observer=new MutationObserver(check)
  if(spatial)document.addEventListener('playing',check,true)
  observer.observe(document.getElementById('main')!,{subtree:true,childList:true,attributes:true,attributeFilter:['class']})
  check()
  return ()=>{if(spatial)document.removeEventListener('playing',check,true);observer.disconnect();cancel?.()}
 },[active])
 useEffect(()=>{
  if(!active)return
  const key=(e:KeyboardEvent)=>{
   if(e.target instanceof Element&&e.target.closest('button,dialog,select,input,a'))return
   if(e.key==='Escape'||e.key==='Enter'||e.key===' '){
    e.preventDefault();skip()
   }
  }
  document.addEventListener('keydown',key)
  if(quiet&&phase!=='consent')skip()
  return ()=>document.removeEventListener('keydown',key)
 },[phase,quiet])
 return {phase,active,start,skip,accept,reset}
}

function Graph(){
 return <svg className="graph" viewBox="0 0 1080 1160" fill="none" stroke="currentColor" strokeWidth="3">
  {[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]].map((path,i)=><polyline pathLength={spatial?1:undefined} key={i} points={path.map(n=>nodes[n].slice(0,2).join(',')).join(' ')}/>)}
  {nodes.map(([x,y],i)=><g key={i} style={spatial?{'--rank':i?(i-1)%4+1:0} as React.CSSProperties:undefined}><circle cx={x} cy={y} r={i%4?6:10} fill="currentColor"/>{i%4===0&&<circle cx={x} cy={y} r="20" opacity=".65"/>}</g>)}
 </svg>
}
function Hand(){
 return <div className="handArt">
  <img className="immediate" src={meshPoster} alt=""/>
  <Graph/>
 </div>
}
function Sign(){
 return <div className="pane signPane"><Hand/><i className="corners"/><small>Sign</small></div>
}
export function Portrait(){
 const ref=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  if(!spatial)return
  let release:(()=>void)|undefined,closed=false
  const frame=requestAnimationFrame(()=>{
   if(!closed)import('./spatial-hand').then(({attachHand})=>{
    if(ref.current&&!closed)release=attachHand(ref.current)
   }).catch(()=>{})
  })
  return ()=>{closed=true;cancelAnimationFrame(frame);release?.()}
 },[])
 useEffect(()=>{
  function pause(){ref.current?.toggleAttribute('data-paused',document.hidden)}
  pause();document.addEventListener('visibilitychange',pause)
  return ()=>document.removeEventListener('visibilitychange',pause)
 },[])
 return <div className="portrait sculpture" ref={ref} aria-hidden="true">
  {spatial&&<svg className="orbit" viewBox="0 0 500 500" fill="none" stroke="currentColor">
   <circle cx="250" cy="250" r="218" strokeDasharray="1 6"/>
   <ellipse cx="250" cy="250" rx="263" ry="135" transform="rotate(-39 250 250)" strokeWidth=".7"/>
   <path d="M250 16v30m-15-15h30M250 454v30m-15-15h30M16 250h30m-15-15v30M454 250h30m-15-15v30"/>
   <circle cx="85" cy="109" r="4" fill="currentColor"/><circle cx="415" cy="391" r="4" fill="currentColor"/>
  </svg>}
  <Sign/></div>
}
export function Journey({phase,skip}:{phase:Phase;skip:()=>void}){
 const {t}=usePrefs()
 return createPortal(<div className="journey" data-phase={phase} onClick={e=>{if(e.detail<2)skip()}}>
  <div className="universe" aria-hidden="true">
   <div className="distant"><b/><b/>{Array.from({length:19},(_,i)=><i key={i} style={{left:(12+i*53%79)+'%',top:(10+i*29%78)+'%'}}/>)}</div>
   <div className="dolly"><div className="stack">
    <Sign/>
    <div className="pane landPane"><Graph/><small>Landmarks</small></div>
    <div className="pane meaningPane">
     <div className="chain">{['We','Need','Water'].map(s=><span key={s}>{s}</span>)}</div>
     <small>Meaning</small>
    </div>
    <div className="pane messagePane">
     <div className="sample"><em>Example</em><span lang="en">We need<br/>water.</span><span lang="ur" dir="rtl">ہمیں پانی کی ضرورت ہے۔</span></div>
     <small>Message</small><b className="sound">{[8,16,27,14,22,9].map((h,i)=><i key={i} style={{height:h+'%'}}/>)}</b>
    </div>
   </div></div>
  </div>
  {phase==='waiting'&&<p role="status">{t('Waiting for camera and hand tracking…','کیمرے اور اشاروں کی شناخت کا انتظار ہے…')}</p>}
  {phase!=='consent'&&<button className="skipScene" onClick={skip}>{t('Skip','آگے بڑھیں')}</button>}
 </div>,document.body)
}
