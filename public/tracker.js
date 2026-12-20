// Same Holistic configuration as the validation station, on a dedicated thread.
const handsOnly=self.location.search==='?hands';
const root=handsOnly?'/runtime/hands-v1/':'/runtime/vision-v1/';
const locateFile=name=>new URL(root+name,self.location.href).href;
importScripts('/runtime/features.js');
var createMediapipeSolutionsPackedAssets={locateFile};
let weights, cache='';
if(handsOnly){
 importScripts(locateFile('hands.js'));
}else{
 // Holistic normally fetches these only after its package has finished loading.
 self.gesturePreload=new Map()
 for(const file of ['holistic.binarypb','pose_landmark_full.tflite']){
  const url=locateFile(file)
  const response=fetch(url)
  response.catch(()=>{})
  self.gesturePreload.set(url,response)
 }
 weights=loadWeights(locateFile('holistic_solution_packed_assets.data'),'743ef881d77fb8fb8e831bd49e72e97c2ad5560803c76617157ccfcfebc5ca9d',bytes=>{cache='Holistic verified cache '+bytes+'B'});
 weights.catch(()=>{});
 createMediapipeSolutionsPackedAssets.gesturePackage=weights;
 importScripts(locateFile('holistic.js'));
}
let mp, result, inspect, boxes;
self.onmessage=async ({data})=>{
 const {image,id,time,measure}=data;
 inspect=data.inspect;boxes=undefined;
 let timeout;
 try {
  const t=performance.now();
  if(!mp){
   mp=handsOnly?new Hands({locateFile}):new Holistic({locateFile});
   mp.setOptions(handsOnly?{selfieMode:false,modelComplexity:1,maxNumHands:2,minDetectionConfidence:.4,minTrackingConfidence:.4}:{selfieMode:false,modelComplexity:1,smoothLandmarks:true,minDetectionConfidence:.4,minTrackingConfidence:.4,enableSegmentation:false,refineFaceLandmarks:false});
   mp.onResults(r=>{if(inspect)boxes=observeHands(r,handsOnly);result=pack(handsOnly?handSlots(r):r);r.image?.close?.()});
   await Promise.all([mp.initialize(),weights])
   self.gesturePreload?.clear()
   weights=null
   delete createMediapipeSolutionsPackedAssets.gesturePackage
  }
  if(!image){postMessage({id,ready:true});return}
  result=null;
  const light=measure?sampleLight(image):undefined;
  timeout=setTimeout(()=>postMessage({id,error:'Worker did not return a frame'}),id===2?85000:5500);
  await mp.send({image},time);
  if(!result)throw Error('Tracker returned no frame');
  postMessage({id,row:result,boxes,light,files:measure?[resources(),cache].filter(Boolean).join('\n'):undefined,ms:performance.now()-t},[result.buffer]);
 }catch(e){postMessage({id,error:String(e)})}finally{clearTimeout(timeout);image?.close()}
}
