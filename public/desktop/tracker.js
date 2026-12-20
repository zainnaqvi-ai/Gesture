// Same Holistic configuration as the validation station, on a dedicated thread.
const locateFile = name => new URL('/runtime/desktop-v101/'+name,self.location.href).href;
var createMediapipeSolutionsPackedAssets={locateFile};
importScripts('/runtime/desktop-v101/holistic.js','/runtime/desktop-v101/features.js');
let mp, result;
self.onmessage=async ({data})=>{
 const {image,id,time}=data;
 try {
  const t=performance.now();
  if(!mp){
   mp=new Holistic({locateFile});
   mp.setOptions({selfieMode:false,modelComplexity:1,smoothLandmarks:true,minDetectionConfidence:.4,minTrackingConfidence:.4,enableSegmentation:false,refineFaceLandmarks:false});
   mp.onResults(r=>{result=pack(r);r.image?.close?.()});
   await mp.initialize()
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
