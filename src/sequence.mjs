// Times are media timestamps in ms. No frame or sign prompts are persisted.
export function sequence(emit){
 let rows=[],start=0,last=0,anchor,still=0,held,revision=0,previewAt=0,seen=0,ended=0,group=0
 const visible=r=>r.some(Boolean)
 // Ignore small landmark jitter. Use the wrist and fingertips so articulation counts.
 function moved(a,b){
  for(const offset of [0,63]){
   if(visible(a.subarray(offset,offset+63))!==visible(b.subarray(offset,offset+63)))return true
   for(const point of [0,4,8,12,16,20]){
    const i=offset+point*3
    if(Math.hypot(a[i]-b[i],a[i+1]-b[i+1])>.045)return true
   }
  }
  return false
 }
 function finish(lock=false){
  const clip=rows
  if(lock)held=anchor
  rows=[];anchor=undefined;previewAt=0
  const count=seen
  seen=0
  if(count>=3)emit(clip,true,revision,group)
  revision++
 }
 function push(r,t,inView=visible(r)){
  const present=inView&&visible(r)
  if(rows.length&&t-last>=460&&(!inView||present))finish()
  if(!present){
   if(t-ended>450)held=undefined
   if(rows.length&&rows.length<200)rows.push(r)
   return
  }
  if(held&&t-ended<460&&!moved(held,r)){ended=t;return}
  held=undefined
  if(!rows.length){start=t;if(t-ended>=460)group++}
  if(!anchor||moved(anchor,r)){anchor=r;still=t}
  last=ended=t
  rows.push(r);seen++
  if(t-start>=6500||rows.length>=200){
   // An unseparated span cannot be safely parsed as independent words.
   rows=[];seen=3;finish(true);return
  }
  if(seen>=12&&t-start>=1600&&t-still>=1300){finish(true);return}
  if(seen>=12&&t-previewAt>=430){previewAt=t;emit(rows.slice(),false,revision,group)}
 }
 return {push,finish:()=>finish(),get revision(){return revision},get count(){return rows.length},
  reset(){rows=[];anchor=held=undefined;seen=last=ended=previewAt=0;revision++;group++}}
}
