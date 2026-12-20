import meshPoster from './hand-poster.webp?inline'
import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
const links=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]]
export function skeleton(c:HTMLCanvasElement,row:Float32Array,mirror=false){
 const ctx=c.getContext('2d')!,w=c.width,h=c.height
 ctx.clearRect(0,0,w,h)
 for(let m=0;m<2;m++){
  const offset=m*63
  if(!row.subarray(offset,offset+63).some(Boolean))continue
  const xy=(i:number):[number,number]=>[(mirror?1-row[offset+3*i]:row[offset+3*i])*w,row[offset+3*i+1]*h]
  ctx.strokeStyle=m?'#67f2d5':'#a3c5ff';ctx.lineWidth=w/260;ctx.shadowColor='#061935';ctx.shadowBlur=0
  for(const link of links){ctx.beginPath();for(const i of link)ctx.lineTo(...xy(i));ctx.stroke()}
  ctx.fillStyle='white'
  for(let i=0;i<21;i++){ctx.beginPath();ctx.arc(...xy(i),w/190,0,Math.PI*2);ctx.fill();ctx.stroke()}
 }
}
export function Mark(){return <svg viewBox="0 0 40 42" width="36" height="38" fill="none" aria-hidden="true">
 <g stroke="currentColor" strokeWidth="5" strokeLinecap="round" transform="rotate(22 20 21)">
 <path d="M6 24v-4m7 8V10m7 14V5m7 14V8m7 13v-6M13 34q13 7 20-7"/></g>
</svg>}
import {Pause,Play,RotateCcw} from 'lucide-react'
import {usePrefs} from './preferences'
import {enhanced} from './visual-mode'
import {monitor,useQuality} from './quality'
import './spatial.css'

export function Quality({welcome}:{welcome:boolean}){
 useQuality(welcome)
 return null
}
export function rememberSurface(){
 if(!enhanced)return
 const r=document.querySelector('.welcome .assembly')?.getBoundingClientRect()
 const style=document.documentElement.style
 style.setProperty('--originX',r?r.left+r.width/2-innerWidth/2+'px':'0px')
 style.setProperty('--originY',r?r.top+r.height/2-innerHeight/2+'px':'0px')
 const width=innerWidth<=800?Math.min(innerWidth*.57,innerHeight*.62):Math.min(innerWidth*.43,innerHeight*.60)
 style.setProperty('--startScale',String(r?r.width/width:1))
}

function Planes(){
 return <div className="assembly">
  <div className="plane frame">
   <svg viewBox="0 0 500 470" fill="none" stroke="currentColor">
    <circle cx="250" cy="230" r="178" strokeDasharray="1 5" strokeWidth="2"/>
    <ellipse cx="250" cy="230" rx="218" ry="104" transform="rotate(-38 250 230)" opacity=".6"/>
    <path d="M22 56V22H56M444 22H478V56M22 414V448H56M444 448H478V414" strokeWidth="2"/>
    <path d="M20 235h34M446 235h34M250 22v25M250 423v25M225 235h50M250 210v50"/>
    {Array.from({length:25},(_,i)=><path key={i} d={'M'+(82+14*i)+' 22v'+(i%4?4:10)}/>)}
   </svg>
  </div>
  <div className="plane palm"><img src={meshPoster} alt="" fetchPriority="high"/></div>
  <div className="plane points"><HandTrace/>
   <svg className="guides" viewBox="0 0 500 470" fill="none" stroke="currentColor">
    <path d="M135 157H84L54 127H31M380 108l33-33h54M312 281h64l70 70h24M182 362l-44 44H53"/>
    {[[31,127],[467,75],[470,351],[53,406]].map(([x,y])=><circle key={x} cx={x} cy={y} r="3" fill="currentColor"/>)}
   </svg>
  </div>
  <div className="plane workspace">
   <svg viewBox="0 0 500 470" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <g className="sheet">
     <path d="M30 41h440M32 359h436"/>
     <path d="M46 81h200M46 99h136" strokeWidth="5"/>
     <rect x="45" y="151" width="410" height="158" rx="12"/>
     <path d="M70 185v-10h12M418 175h12v10M70 275v10h12M418 285h12v-10"/>
     {Array.from({length:49},(_,i)=><path key={i} d={'M'+(82+i*7)+' 230v'+(i%2?1:-1)*(9+Math.sin(i*.65)**2*(1-Math.abs(i-24)/25)*54)} strokeWidth="3"/>)}
     <path d="M47 402h134M47 419h82" strokeWidth="5"/>
    </g>
    <g transform="translate(380 397)">
     <rect x="-16" y="-16" width="106" height="48" rx="12" fill="var(--surface)" strokeWidth="1"/>
     {[4,8,16,10,20,12,6,14,8,4].map((h,i)=><path key={i} d={'M'+(i*8)+' '+(8-h/2)+'v'+h} strokeWidth="3"/>)}
    </g>
   </svg>
  </div>
 </div>
}

function HandTrace(){
 return <svg viewBox="0 0 1080 1160" fill="none" stroke="currentColor" strokeWidth="2.4">
   <path pathLength="1" opacity=".65" d="M393 822L423 540 482 331 539 175M423 540L534 541 625 327 713 175M534 541L625 587 736 405 822 274M625 587L675 646 808 489 875 437M393 822L675 646M393 822L375 609 317 492 293 381"/>
   {[[393,822],[423,540],[482,331],[539,175],[534,541],[625,327],[713,175],[625,587],[736,405],[822,274],[675,646],[808,489],[875,437],[375,609],[317,492],[293,381]].map(([x,y])=><g key={x} style={{animationDelay:(.24+(822-y)*.00085)+'s'}}><circle cx={x} cy={y} r="7" fill="currentColor"/><circle cx={x} cy={y} r="15" opacity=".55"/></g>)}
  </svg>
}
export function HandOff({arrived}:{arrived:()=>void}){
 const {reduced,prefs}=usePrefs()
 const quiet=reduced||(enhanced&&prefs.appearance==='contrast')
 useEffect(()=>{
  if(quiet){arrived();return}
  const timer=window.setTimeout(arrived,1850)
  const cancel=monitor(1680)
  return ()=>{clearTimeout(timer);cancel?.()}
 },[quiet,arrived])
 if(quiet)return null
 if(enhanced)return createPortal(<div className="handoff theatre" aria-hidden="true" onAnimationEnd={e=>{if(e.target===e.currentTarget)arrived()}}>
  <div className="stage"><Planes/></div>
 </div>,document.body)
 return createPortal(<div className="handoff" aria-hidden="true" onAnimationEnd={e=>{if(e.target===e.currentTarget)arrived()}}>
  <div className="horizon"><i/><i/><i/></div>
  <div className="plates"><div className="mesh"/><img src={meshPoster} alt=""/><HandTrace/></div>
 </div>,document.body)
}
export function Sculpture(){
 const {reduced}=usePrefs()
 if(enhanced)return <div className="sculpture exhibit" aria-hidden="true"><Planes/></div>
 return <div className="sculpture" aria-hidden="true" onPointerMove={e=>{
  if(reduced||e.pointerType!=='mouse')return
  const el=e.currentTarget,r=el.getBoundingClientRect()
  el.style.setProperty('--turn',((e.clientX-r.left)/r.width-.5)*16+'deg')
  el.style.setProperty('--tilt',((e.clientY-r.top)/r.height-.5)*-12+'deg')
 }} onPointerLeave={e=>{e.currentTarget.style.removeProperty('--turn');e.currentTarget.style.removeProperty('--tilt')}}>
  <svg viewBox="0 0 600 620" className="orbits" fill="none" stroke="currentColor">
   <circle cx="306" cy="297" r="238" strokeDasharray="1 6" strokeWidth="1.3"/>
   <ellipse cx="319" cy="295" rx="278" ry="163" transform="rotate(-36 319 295)" strokeWidth=".8"/>
   {[[115,155],[488,449],[569,178]].map(([x,y])=><g key={x}><circle cx={x} cy={y} r="9"/><circle cx={x} cy={y} r="3" fill="currentColor"/></g>)}
   <path d="M68 297h-14m7 -7v14M306 52V38m-7 7h14M544 297h14m-7 -7v14"/>
  </svg>
  <div className="relief"><img src={meshPoster} alt="" fetchPriority="high"/>
   <HandTrace/>
  </div>
 </div>
}
// The examples retain their position in the original camera frame. Translate
// both hands together once per clip so the whole movement stays intact.
function centerLesson(frames:Float32Array[]){
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
 for(const row of frames)for(const offset of [0,63]){
  if(!row.subarray(offset,offset+63).some(Boolean))continue
  for(let i=offset;i<offset+63;i+=3){
   left=Math.min(left,row[i]);right=Math.max(right,row[i])
   top=Math.min(top,row[i+1]);bottom=Math.max(bottom,row[i+1])
  }
 }
 const dx=(1-left-right)/2,dy=(1-top-bottom)/2
 for(const row of frames)for(const offset of [0,63]){
  if(!row.subarray(offset,offset+63).some(Boolean))continue
  for(let i=offset;i<offset+63;i+=3){row[i]+=dx;row[i+1]+=dy}
 }
}
let example:Promise<Float32Array>|undefined
export function GuideClip({index}:{index:number}){
 const {reduced,t}=usePrefs()
 const c=useRef<HTMLCanvasElement>(null),pos=useRef(reduced?30:0)
 const [paused,pause]=useState(reduced),[replay,restart]=useState(0),[failed,error]=useState(false)
 useEffect(()=>{if(reduced)pause(true)},[reduced])
 useEffect(()=>{
  let valid=true,timer=0
  example??=fetch('/runtime/examples.bin').then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()}).then(b=>new Float32Array(b))
  example.then(data=>{
   if(!valid)return
   const clip=data.slice(index*60*126,(index+1)*60*126)
   const frames=Array.from({length:60},(_,i)=>clip.subarray(i*126,(i+1)*126))
   const visible=frames.map(row=>row.length===126&&row.every(Number.isFinite)&&row.some((_,i)=>
    i%3===0&&row[i]>0&&row[i]<1&&row[i+1]>0&&row[i+1]<1))
   if(!visible.some(Boolean)){error(true);return}
   centerLesson(frames)
   // Start at a visible pose, including when paused for reduced motion.
   // Keep the last drawing through absent frames to preserve timing.
   while(!visible[pos.current])pos.current=(pos.current+1)%60
   const paint=()=>{
    if(visible[pos.current])skeleton(c.current!,frames[pos.current],true)
    if(!paused)pos.current=(pos.current+1)%60
   }
   paint();if(!paused)timer=window.setInterval(paint,50)
  }).catch(()=>{example=undefined;if(valid)error(true)})
  return ()=>{valid=false;clearInterval(timer)}
 },[index,paused,replay])
 return <div className="clip">
  <canvas ref={c} width="640" height="480" aria-label={t('Mirrored motion from a training example','تربیتی مثال کی عکس نما حرکت')}/>
  {failed?<p>{t('Example unavailable','مثال دستیاب نہیں')}</p>:<div>
   <button onClick={()=>pause(!paused)}>{paused?<Play/>:<Pause/>}{paused?t('Play','چلائیں'):t('Pause','روکیں')}</button>
   <button onClick={()=>{pos.current=0;restart(x=>x+1);pause(false)}}><RotateCcw/>{t('Replay','دوبارہ چلائیں')}</button></div>}
 </div>
}
