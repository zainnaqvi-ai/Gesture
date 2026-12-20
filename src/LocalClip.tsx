import {useEffect,useRef,useState} from 'react'
import {usePrefs} from './preferences'
import {version} from './profile.mjs'
import type {Tracker} from './engine'

// Diagnostics only. No automatic recording, persistence, or network transport.
export function LocalClip({stream,tracker}:{stream:MediaStream;tracker:Tracker}){
 const {t}=usePrefs()
 const [state,set]=useState<'idle'|'recording'|'done'|'error'>('idle')
 const [file,save]=useState({url:'',name:''})
 const cleanup=useRef(()=>{})
 useEffect(()=>()=>cleanup.current(),[stream,tracker])
 function start(){
  cleanup.current()
  let recorder:MediaRecorder|undefined,timer=0,url='',ended=false
  const parts:Blob[]=[]
  cleanup.current=()=>{
   ended=true;clearTimeout(timer)
   if(recorder&&recorder.state!=='inactive')recorder.stop()
   if(url)URL.revokeObjectURL(url)
   parts.length=0
  }
  function failed(){
   if(ended)return
   cleanup.current();set('error')
  }
  try{
   const mode=tracker.mode
   const mimeType=['video/webm;codecs=vp8','video/webm','video/mp4'].find(type=>MediaRecorder.isTypeSupported(type))
   recorder=new MediaRecorder(new MediaStream(stream.getVideoTracks()),mimeType?{mimeType}:undefined)
   recorder.ondataavailable=e=>{if(!ended&&e.data.size)parts.push(e.data)}
   recorder.onerror=failed
   recorder.onstop=()=>{
    if(ended)return
    if(!parts.length||!stream.active||mode!==tracker.mode){failed();return}
    const type=parts[0].type
    url=URL.createObjectURL(new Blob(parts,{type}))
    save({url,name:'gesture-'+version+'-'+tracker.config.id+(tracker.worker?'':'-compat')+(type.includes('mp4')?'.mp4':'.webm')})
    set('done')
   }
   recorder.start()
   set('recording')
   timer=window.setTimeout(()=>{if(recorder?.state==='recording')recorder.stop()},10000)
  }catch{failed()}
 }
 return <div className="diagnosticActions">
  {state==='recording'?<button onClick={()=>{cleanup.current();set('idle')}}>{t('Recording locally · Cancel','مقامی ریکارڈنگ · منسوخ کریں')}</button>:
  <button onClick={start}>{t('Record 10 s test clip','۱۰ سیکنڈ کی آزمائشی ویڈیو بنائیں')}</button>}
  {state==='done'&&<a href={file.url} download={file.name}>{t('Save clip on this device','ویڈیو اسی آلے پر محفوظ کریں')}</a>}
  {state==='error'&&<span role="alert">{t('Recording unavailable or interrupted.','ریکارڈنگ دستیاب نہیں یا رک گئی ہے۔')}</span>}
  <small>{t('Video only. Save before leaving. Keep this clip private.','صرف ویڈیو۔ جانے سے پہلے محفوظ کریں اور اسے نجی رکھیں۔')}</small>
 </div>
}
