// These functions are also included verbatim in the classic tracking worker.
// Only aggregate measurements cross the diagnostic boundary.
export function sampleLight(image){
 try{
  const c=sampleLight.surface??=(typeof OffscreenCanvas==='function'?new OffscreenCanvas(16,16):document.createElement('canvas'))
  const ctx=c.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(image,0,0,16,16)
  const pixels=ctx.getImageData(0,0,16,16).data
  ctx.clearRect(0,0,16,16)
  let low=255,high=0,sum=0
  for(let i=0;i<pixels.length;i+=4){
   const y=(pixels[i]+2*pixels[i+1]+pixels[i+2])/4
   low=Math.min(low,y);high=Math.max(high,y);sum+=y
  }
  return [low,sum/256,high].map(Math.round).join('/')
 }catch{return 'unavailable'}
}

export function observeHands(r,handsOnly){
 const lists=handsOnly?r.multiHandLandmarks??[]:[r.leftHandLandmarks,r.rightHandLandmarks]
 const boxes=[]
 for(const [i,points] of lists.entries()){
  if(!points?.length)continue
  const label=r.multiHandedness?.[i],score=label?.score
  const side=handsOnly?(label?.label==='Right'?'R':label?.label==='Left'?'L':'?'):i?'R':'L'
  const confidence=Number.isFinite(score)?' '+Math.round(score*100)+'%':''
  const span=k=>{
   const coords=points.map(p=>p[k])
   return Math.round(100*(Math.max(...coords)-Math.min(...coords)))
  }
  boxes.push(side+confidence+' '+span('x')+'×'+span('y')+'%')
 }
 return boxes
}

export function resources(){
 const files=new Map()
 for(const e of performance.getEntriesByType('resource')){
  const name=new URL(e.name).pathname.split('/').pop()
  if(!/^(?:vision_wasm_internal\.wasm|hand_landmarker\.task|forty(?:-[\w-]+)?\.onnx|(?:ort-wasm-simd-threaded|(?:hands|holistic)_solution_(?:simd_)?wasm_bin)\.wasm|(?:hands|holistic)_solution_packed_assets\.data|(?:hand|pose)_landmark_full\.tflite)$/.test(name))continue
  const key=name.endsWith('.onnx')?'classifier':name.replace('_solution_',' ').replace('packed_assets.data','weights').replace('wasm_bin.wasm','wasm')
  files.set(key,key+' '+(e.responseStatus||'?')+' '+(e.decodedBodySize||'?')+'B '+Math.round(e.duration)+'ms')
 }
 return [...files.values()].join('\n')
}
