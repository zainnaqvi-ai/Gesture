// Same-origin assets only. The CPU comparison uses the identical input
// bitmap and never runs against a warm-up or a diagnostic fixture.
importScripts('/runtime/features.js','/runtime/tasks-v1/vision_bundle.js')
const root='/runtime/tasks-v1/'
let detector,make,delegate,backup,loading,failed=false,reason=''
let misses=0,nextProbe=0,probeCount=0
function detect(model,image,time){
 const result=model.detectForVideo(image,time)
 const raw={multiHandLandmarks:result.landmarks,multiHandedness:result.handedness.map(([side])=>({label:side?.categoryName,score:side?.score}))}
 return {raw,row:pack(handSlots(raw))}
}
function warmCPU(){
 if(backup||loading||failed)return
 loading=make('CPU').then(cpu=>{backup=cpu},()=>{failed=true;reason='CPU check unavailable'})
}
self.onmessage=async({data:{id,image,time,options,inspect,measure,live}})=>{
 try{
  if(!detector){
   const files=await Vision.FilesetResolver.forVisionTasks(root+'wasm')
   delegate=options.delegate
   make=target=>Vision.HandLandmarker.createFromOptions(files,{
    baseOptions:{modelAssetPath:root+'hand_landmarker.task',delegate:target},
    runningMode:'VIDEO',numHands:options.maxNumHands,
    minHandDetectionConfidence:options.minDetectionConfidence,
    minHandPresenceConfidence:options.minDetectionConfidence,
    minTrackingConfidence:options.minTrackingConfidence
   })
   detector=await make(delegate)
   postMessage({id,ready:true});return
  }
  const light=measure?sampleLight(image):undefined
  const start=performance.now()
  let output=detect(detector,image,time)
  if(live&&delegate==='GPU'){
   if(output.row.some(Boolean))misses=0
   else{
    misses++
    warmCPU()
    // An absent hand alone is not evidence that the GPU failed.
    if(misses>=3&&backup&&start>=nextProbe){
     nextProbe=start+300;probeCount++
     const match=detect(backup,image,time)
     if(match.row.some(Boolean)){
      output=match
      detector.close();detector=backup;backup=null;delegate='CPU'
      reason='CPU recovered a hand on the same frame'
     }
    }
   }
  }
  const {row,raw}=output
  postMessage({id,row,ms:performance.now()-start,delegate,reason,probeCount,
   boxes:inspect?observeHands(raw,true):undefined,light,files:measure?resources():undefined},[row.buffer])
 }catch{postMessage({id,error:id===1?'Tracker initialization failed':'Frame processing failed'})}
 finally{image?.close()}
}
