import {Tracker,streamFrames} from './engine'
import {measure} from './calibration.mjs'
import {candidates} from './profile.mjs'

export type Result=ReturnType<ReturnType<typeof measure>['result']>&{error?:string}
export function line(r:Result){
 return r.id+' · '+(r.error||[
  r.hits+'/'+r.n+' ('+(100*r.rate).toFixed(1)+'%)',r.fps.toFixed(1)+' FPS',
  r.ms.toFixed(1)+' ms',r.jitter==null?'—':r.jitter.toFixed(2)+'%',
  r.first==null?'—':Math.round(r.first)+' ms'
 ].join(' · '))
}

// No calibration frames reach the sign splitter. Dispose each graph before
// switching delegates, and reopen the winning graph with clean temporal state.
export async function calibrate(video:HTMLVideoElement,signal:AbortSignal,
 progress:(index:number,seconds:number,rows:Result[])=>void){
 const rows:Result[]=[]
 for(const [i,config] of candidates.entries()){
  if(signal.aborted)break
  progress(i,0,rows.slice())
  const tracker=Tracker.take(config),samples=measure()
  let stop:()=>void=()=>{},timer=0,interval=0
  const close=()=>{stop();tracker.close()}
  signal.addEventListener('abort',close,{once:true})
  try{
   await tracker.start()
   if(signal.aborted)break
   // Never score a recovered CPU graph as a successful worker GPU run.
   const matches=()=>!!tracker.worker||config.cpu
   if(!matches())throw Error('Worker unavailable')
   const start=performance.now()
   progress(i,4,rows.slice())
   await new Promise<void>((resolve,reject)=>{
    const end=()=>{signal.removeEventListener('abort',end);resolve()}
    signal.addEventListener('abort',end,{once:true})
    timer=window.setTimeout(end,4000)
    interval=window.setInterval(()=>progress(i,Math.max(1,4-Math.floor((performance.now()-start)/1000)),rows.slice()),1000)
    stop=streamFrames(video,tracker,(row,time,ms)=>{
     const elapsed=performance.now()-start
     if(elapsed>=4000)return
     if(!matches()||row.length!==126||!row.every(Number.isFinite)){reject(Error('Tracker failed'));return}
     samples.frame(row,ms,elapsed)
    },()=>{},reject)
   })
   rows.push(samples.result(config.id,4000))
  }catch{
   rows.push({...samples.result(config.id,4000),error:'Tracker unavailable'})
  }finally{
   clearTimeout(timer);clearInterval(interval)
   signal.removeEventListener('abort',close)
   close()
  }
 }
 return rows
}
