import {useEffect,useRef,useState} from 'react'
import {recordings,audioFile,fragments} from './lexicon.mjs'
import {waitForVoice} from './voices.mjs'
import type {Prefs} from './preferences'
export type Language='en'|'ur'
export type Phrase={en:string;ur:string;parts:string[][];sentences:string[][];ids:string[];personal:boolean;source:string}
type Phase='idle'|'loading'|'playing'|'ended'|'failed'
export function useSpeech({voices,rate}:Prefs){
 const [cloud,enable]=useState(false),[phase,state]=useState<Phase>('idle'),[notice,setNotice]=useState('')
 const request=useRef<AbortController|null>(null),url=useRef('')
 const replay=useRef<{message:Phrase;audio:Blob}|null>(null)
 const cooldown=useRef({until:0,problem:''})
 const audio=useRef<HTMLAudioElement|null>(null)
 const watchdog=useRef(0)
 const synth=window.speechSynthesis
 const speaking=phase==='loading'||phase==='playing'
 function release(){
  clearTimeout(watchdog.current)
  if(audio.current){
   const a=audio.current
   a.onended=a.onerror=a.onplaying=null;a.pause();audio.current=null
  }
  if(url.current)URL.revokeObjectURL(url.current)
  url.current=''
 }
 function stop(){
  request.current?.abort();request.current=null
  release();synth?.cancel();state('idle');setNotice('')
 }
 function forget(){replay.current=null;stop()}
 useEffect(()=>{
  const ctrl=new AbortController()
  fetch('/api/speech',{signal:ctrl.signal}).then(r=>r.json()).then(v=>enable(v.enabled===true)).catch(()=>{})
  synth?.getVoices()
  window.addEventListener('pagehide',forget,{signal:ctrl.signal})
  return ()=>{ctrl.abort();forget()}
 },[])
 function play(m:Phrase,lang:Language,approved:boolean){
  if(!approved)return
  if(request.current){stop();return}
  const ctrl=request.current=new AbortController()
  const current=()=>request.current===ctrl&&!ctrl.signal.aborted
  state('loading');setNotice('')
  function arm(f:()=>void,ms=12000){
   clearTimeout(watchdog.current)
   watchdog.current=window.setTimeout(()=>{if(current())f()},ms)
  }
  function finish(ok:boolean){
   if(!current())return
   request.current=null;ctrl.abort();release()
   if(!ok){synth?.cancel();setNotice('unavailable')}
   state(ok?'ended':'failed')
  }
  const fail=()=>finish(false)
  function started(){
   if(!current())return
   state('playing');arm(fail,120000)
  }
  function bundled(){
   if(!current())return
   release()
   const index=lang==='en'?0:1
   const ids=m.sentences.flatMap(pair=>fragments(pair[index],index)).map(text=>{
    const exact=recordings[index].indexOf(text)
    return exact>=0?exact:recordings[index].findIndex(s=>s.replace(/[.!۔,،]$/,'')===text.replace(/[.!۔,،]$/,''))
   })
   if(!ids.length||ids.includes(-1)){fail();return}
   const clip=audio.current=new Audio()
   let pos=0
   const next=()=>{
    if(!current())return
    if(pos===ids.length){finish(true);return}
    arm(fail)
    clip.src='/runtime/voice/'+audioFile(lang,ids[pos++])
    clip.playbackRate=rate;clip.play().catch(fail)
   }
   clip.onplaying=started;clip.onended=next;clip.onerror=fail;next()
  }
  async function local(){
   if(!current())return
   release()
   try{
    const {voice,matched}=await waitForVoice(synth,lang,voices.en,ctrl.signal)
    if(!current())return
    if(lang==='en'&&!matched)setNotice('substitute')
    if(lang==='ur'&&!cloud&&!/^ur[-_]pk\b/i.test(voice?.lang||''))setNotice('local')
    if(!voice||!window.SpeechSynthesisUtterance){bundled();return}
    const utterance=new SpeechSynthesisUtterance(m[lang])
    let active=true,heard=false
    const fallback=()=>{
     if(!current()||!active)return
     active=false;synth.cancel()
     if(heard)fail()
     else bundled()
    }
    utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=rate
    utterance.onstart=()=>{if(active){heard=true;started()}}
    utterance.onend=()=>{if(active)finish(heard)}
    utterance.onerror=fallback
    arm(fallback,6000);synth.speak(utterance)
   }catch{bundled()}
  }
  if(lang==='en'||!cloud){void local();return}
  let recovered=false
  function fallback(problem='fallback'){
   if(!current()||recovered)return
   recovered=true;replay.current=null;setNotice(problem);void local()
  }
  async function fetchClip(){
   if(replay.current?.message===m)return replay.current.audio
   if(cooldown.current.until>Date.now())throw cooldown.current.problem
   const send=new AbortController()
   ctrl.signal.addEventListener('abort',()=>send.abort(),{once:true})
   const timer=setTimeout(()=>send.abort(),16000)
   try{
    const r=await fetch('/api/speech',{method:'POST',headers:{'Content-Type':'application/json'},signal:send.signal,
     body:JSON.stringify({voice:'sarah',language:'ur',approved:true,ids:m.ids,personal:m.personal,sentences:m.sentences})})
    if(!r.ok||!r.headers.get('content-type')?.startsWith('audio/mpeg')){
     const problem=(await r.json().catch(()=>null))?.problem||(r.status===429?'rate':'fallback')
     const delay=Number(r.headers.get('retry-after'))||(['plan','quota'].includes(problem)?900:problem==='length'?0:60)
     if(current())cooldown.current={until:Date.now()+delay*1000,problem}
     throw problem
    }
    const blob=await r.blob()
    if(current())replay.current={message:m,audio:blob}
    return blob
   }finally{clearTimeout(timer)}
  }
  fetchClip().then(blob=>{
   if(!current())return
   const clip=audio.current=new Audio()
   clip.src=url.current=URL.createObjectURL(blob);clip.playbackRate=rate
   clip.onplaying=started;clip.onended=()=>finish(true);clip.onerror=()=>fallback()
   arm(()=>fallback())
   return clip.play()
  }).catch(e=>fallback(typeof e==='string'?e:'fallback'))
 }
 return {speaking,notice,stop,forget,play,cloud,phase,audible:phase==='playing'}
}
