// Holistic outputs anatomical left then right. The preview mirror is CSS only.
// Reflect a whole segment together so motion and wrist position stay consistent.
export function reflectHands(rows){
 return rows.map(row=>{
  const out=new Float32Array(126)
  for(const h of [0,63]){
   const hand=row.subarray(h,h+63)
   if(!hand.some(Boolean))continue
   const dest=63-h
   out.set(hand,dest)
   for(let i=dest;i<dest+63;i+=3)out[i]=1-out[i]
  }
  return out
 })
}

export function normalizeHand(active){
 let leftOnly=0,rightOnly=0
 for(const row of active){
  const left=row.subarray(0,63).some(Boolean),right=row.subarray(63).some(Boolean)
  if(left&&!right)leftOnly++
  if(right&&!left)rightOnly++
 }
 // Skip ambiguous hand changes. Never pick the higher score of two orientations.
 return leftOnly>=.65*active.length&&rightOnly<=.10*active.length?reflectHands(active):active
}
