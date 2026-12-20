import {useEffect} from 'react'
import {spatial,enhanced,readSession,saveSession} from './visual-mode'
import {usePrefs} from './preferences'

const key=spatial?'gesture:quality-c2':'gesture:quality'
let level=readSession(key)
const root=document.documentElement
const capable=()=>innerWidth>=480&&CSS.supports('transform-style','preserve-3d')&&
 CSS.supports('perspective','900px')&&(navigator.hardwareConcurrency||4)>=4
function select(reduced:boolean){
 root.dataset.quality=reduced?'reduced':capable()&&level==='high'?'high':'medium'
}
if(enhanced)select(matchMedia('(prefers-reduced-motion:reduce)').matches)

export function useQuality(welcome:boolean){
 const {reduced,prefs}=usePrefs()
 useEffect(()=>{
  if(!enhanced)return
  const quiet=reduced||prefs.appearance==='contrast'
  const resize=()=>select(quiet)
  resize()
  window.addEventListener('resize',resize)
  let id=0
  if(welcome&&!level&&!quiet&&capable()){
   const gaps:number[]=[]
   let first=0,prev=0
   const tick=(time:number)=>{
    if(document.hidden)return
    if(prev)gaps.push(time-prev)
    first||=time;prev=time
    if(time-first<500){id=requestAnimationFrame(tick);return}
    gaps.sort((a,b)=>a-b)
    level=gaps.length>=24&&gaps[Math.floor(gaps.length/2)]<18&&gaps[Math.floor(gaps.length*.9)]<25&&gaps.at(-1)!<55?'high':'medium'
    saveSession(key,level);resize()
   }
   id=requestAnimationFrame(tick)
  }
  return ()=>{cancelAnimationFrame(id);window.removeEventListener('resize',resize)}
 },[welcome,reduced,prefs.appearance])
}

// One-way change for a struggling session. Only sample active animation.
export function monitor(ms:number){
 if(!enhanced||root.dataset.quality!=='high')return
 let prev=0,id=0
 const windowStart=performance.now(),samples:number[]=[]
 const tick=(time:number)=>{
  if(document.hidden||time-windowStart>ms)return
  if(prev)samples.push(time-prev)
  prev=time
  if(samples.length>=12){
   const recent=samples.slice(-12)
   if(recent.filter(t=>t>22.3).length>=6||recent.filter(t=>t>40).length>=3){
    level='medium';saveSession(key,level)
    if(root.dataset.quality==='high')select(false)
    return
   }
  }
  id=requestAnimationFrame(tick)
 }
 id=requestAnimationFrame(tick)
 return ()=>cancelAnimationFrame(id)
}
