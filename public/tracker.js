// Same Holistic configuration as the validation station, on a dedicated thread.
const locateFile = name => new URL('/runtime/vision-v1/'+name,self.location.href).href;
importScripts('/runtime/features.js');
// Holistic normally fetches these only after its package has finished loading.
self.gesturePreload=new Map()
for(const file of ['holistic.binarypb','pose_landmark_full.tflite']){
 const url=locateFile(file)
 const response=fetch(url)
 response.catch(()=>{})
 self.gesturePreload.set(url,response)
}
let weights=loadWeights(locateFile('holistic_solution_packed_assets.data'),'743ef881d77fb8fb8e831bd49e72e97c2ad5560803c76617157ccfcfebc5ca9d');
weights.catch(()=>{});
var createMediapipeSolutionsPackedAssets={locateFile,gesturePackage:weights};
importScripts(locateFile('holistic.js'));
let mp, result;
self.onmessage=async ({data})=>{
 const {image,id,time}=data;
 try {
  const t=performance.now();
  if(!mp){
   mp=new Holistic({locateFile});
   mp.setOptions({selfieMode:false,modelComplexity:1,smoothLandmarks:true,minDetectionConfidence:.4,minTrackingConfidence:.4,enableSegmentation:false,refineFaceLandmarks:false});
   mp.onResults(r=>{result=pack(r);r.image?.close?.()});
   await Promise.all([mp.initialize(),weights])
   self.gesturePreload.clear()
   weights=null
   delete createMediapipeSolutionsPackedAssets.gesturePackage
  }
  if(!image){postMessage({id,ready:true});return}
  result=null;
  const timeout=setTimeout(()=>postMessage({id,error:'Worker did not return a frame'}),id===2?85000:5500);
  await mp.send({image},time);
  clearTimeout(timeout);
  if(!result)throw Error('Tracker returned no frame');
  postMessage({id,row:result,ms:performance.now()-t},[result.buffer]);
 }catch(e){postMessage({id,error:String(e)})}finally{image?.close()}
}
