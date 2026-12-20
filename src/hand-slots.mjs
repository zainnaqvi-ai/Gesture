// The video pixels are unmirrored. Hands assumes mirrored input when
// naming hands, so swap the labels, never the landmark coordinates.
export function handSlots(result){
 const slots={}
 for(const [i,points] of (result.multiHandLandmarks??[]).entries()){
  const side=result.multiHandedness?.[i]?.label
  if(!['Right','Left'].includes(side)||points.length!==21)return {}
  const key=side==='Right'?'leftHandLandmarks':'rightHandLandmarks'
  // Two detections in one slot are ambiguous. Don't synthesize a second hand.
  if(slots[key]||points.some(p=>![p.x,p.y,p.z].every(Number.isFinite)))return {}
  slots[key]=points
 }
 return slots
}

// Place portrait hand-only coordinates on a virtual 4:3 camera frame.
// x and z are measured in units of image width. Keep y, raw overlay
// positions, landmark order and the zero sentinel for absent hands intact.
export function portraitInput(row,width,height){
 if(!width||!height||width>=height)return row
 const factor=width/height/(4/3),out=row.slice()
 for(const offset of [0,63]){
  if(!row.subarray(offset,offset+63).some(Boolean))continue
  for(let i=offset;i<offset+63;i+=3){
   out[i]=.5+factor*(row[i]-.5)
   out[i+2]*=factor
  }
 }
 return out
}
