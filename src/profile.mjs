// A profile contains policy, never a camera identifier or a landmark.
export const version='1.0.7'
export function config(kind='holistic',size=640,confidence=.4){
 const hands=kind!=='holistic',cpu=kind==='cpu'||kind==='tasksCPU',tasks=kind==='tasks'||kind==='tasksCPU'
 return {id:[kind,size,confidence].join('-'),kind,size,hands,cpu,tasks,options:{
  ...(tasks?{delegate:cpu?'CPU':'GPU'}:{}),
  selfieMode:false,modelComplexity:1,minDetectionConfidence:confidence,minTrackingConfidence:confidence,
  ...(hands?{maxNumHands:2,useCpuInference:cpu}:{smoothLandmarks:true,enableSegmentation:false,refineFaceLandmarks:false})
 }}
}
export const standard=config()
export const mobileDefault=config('tasks',640,.3)
export const mobileCPU=config('tasksCPU',640,.3)
export const candidates=['holistic','hands','cpu'].flatMap(kind=>[
 config(kind),config(kind,480),...(kind==='holistic'?[]:[config(kind,480,.3)])
])
export function selectProfile(coarse,width,height,portrait,rollback=false){
 const mobile=coarse&&Math.min(width,height)<=900
 const [w,h]=mobile?(portrait?[720,960]:[960,720]):[640,480]
 const axis=ideal=>mobile?{ideal,max:1280}:{ideal}
 return {mobile,portrait:mobile&&portrait,calibrate:mobile&&!rollback,
  key:'gesture.tracker.'+version+'.'+(mobile?'mobile':'desktop'),
  video:{facingMode:{ideal:'user'},width:axis(w),height:axis(h),aspectRatio:{ideal:w/h},frameRate:{ideal:30}},
  tracker:mobile&&!rollback?mobileDefault:standard,mode:'video',delegates:['gpu','cpu']}
}
export function device(){
 return selectProfile(matchMedia('(pointer: coarse)').matches,screen.width||innerWidth,screen.height||innerHeight,
  matchMedia('(orientation: portrait)').matches,new URLSearchParams(location.search).get('tracker')==='v106')
}
export function actual(track){
 const {width,height,frameRate,facingMode}=track.getSettings?.()??{}
 return [width||'?',height||'?',frameRate?Math.round(frameRate):'?',facingMode==='user'?'front':facingMode==='environment'?'rear':'?'].join(' / ')
}
export async function reconcile(track,profile){
 const before=actual(track)
 const {width:w,height:h,frameRate:fps,facingMode}=track.getSettings?.()??{}
 const target=profile.video
 if(!track.applyConstraints||!w||!h)return before
 if(w===target.width.ideal&&h===target.height.ideal&&(!fps||Math.round(fps)===30)&&(!facingMode||facingMode==='user'))return before
 try{
  await track.applyConstraints(target)
  return before+' → '+actual(track)
 }catch{return before+' (preferred constraints unavailable)'}
}

// Intrinsic video dimensions already reflect browser rotation. CSS mirrors
// video and canvas together. Model input remains in raw camera orientation.
export function geometry(w,h,boxWidth,boxHeight,fit='contain',mirror=true){
 const scale=(fit==='cover'?Math.max:Math.min)(boxWidth/w,boxHeight/h)
 const width=w*scale,height=h*scale,x=(boxWidth-width)/2,y=(boxHeight-height)/2
 return {width,height,x,y,point:(u,v)=>[x+(mirror?1-u:u)*width,y+v*height]}
}
export function inputSize(width,height,limit){
 const scale=Math.min(1,limit/Math.max(width,height))
 return [Math.round(width*scale),Math.round(height*scale)]
}
