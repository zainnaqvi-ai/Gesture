import {candidates} from './profile.mjs'

export function measure(){
 const timings=[]
 let hits=0,delta=0,pairs=0,last=null,first=null
 return {
  frame(row,latency,elapsed){
   timings.push(latency)
   if(!row.some(Boolean)){last=null;return}
   hits++;first??=elapsed
   if(last){
    for(const offset of [0,63]){
     if(!(row[offset]||row[offset+1])||!(last[offset]||last[offset+1]))continue
     for(let k=offset;k<offset+63;k+=3){
      delta+=Math.hypot(row[k]-last[k],row[k+1]-last[k+1])
      pairs++
     }
    }
   }
   last=row
  },
  result(id,duration){
   const n=timings.length
   timings.sort((a,b)=>a-b)
   return {id,n,hits,rate:n?hits/n:0,fps:1000*n/duration,
    ms:n?(timings[(n-1)>>1]+timings[n>>1])/2:0,
    jitter:pairs?100*delta/pairs:null,first}
  }
 }
}

export function winner(results){
 return results.filter(r=>!r.error&&r.rate>=.95&&r.fps>=15&&r.first!==null&&r.first<=1000)
  .sort((a,b)=>b.rate-a.rate||a.ms-b.ms||a.jitter-b.jitter)[0]
}

export function cached(profile){
 try{
  const id=localStorage.getItem(profile.key)
  return candidates.find(c=>c.id===id)
 }catch{return undefined}
}
export function remember(profile,id){
 if(!candidates.some(c=>c.id===id))return false
 try{localStorage.setItem(profile.key,id);return true}catch{return false}
}
