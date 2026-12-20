// Poster and controls are independent of this optional worker.
export function attachHand(tile:HTMLElement){
 const root=document.documentElement
 const art=tile.querySelector<HTMLElement>('.handArt')!
 let worker:Worker|undefined,canvas:HTMLCanvasElement|undefined
 let x=0,y=0,timer=0,frame=0,previous=0,slow=0,blocked=false
 const moving=()=>root.dataset.quality!=='reduced'&&document.visibilityState==='visible'
 function point(e:PointerEvent){
  if(!moving()||e.pointerType==='touch')return
  const r=tile.getBoundingClientRect()
  x=Math.max(-1,Math.min(1,(e.clientX-r.left)*2/r.width-1))
  y=Math.max(-1,Math.min(1,(e.clientY-r.top)*2/r.height-1))
  tile.style.setProperty('--lookX',String(x))
  tile.style.setProperty('--lookY',String(y))
 }
 function reset(){x=0;y=0;tile.style.removeProperty('--lookX');tile.style.removeProperty('--lookY')}
 function stop(transfer=false){
  clearTimeout(timer);cancelAnimationFrame(frame)
  worker?.terminate();worker=undefined
  const landing=transfer&&document.querySelector<HTMLElement>('.journey .signPane .handArt')
  if(canvas&&landing&&art.hasAttribute('data-lit')){
   // Carry only the last completed frame into the split. No active GL context.
   landing.prepend(canvas);landing.dataset.lit=''
  }else canvas?.remove()
  delete art.dataset.lit
  canvas=undefined
 }
 function fallback(){blocked=true;stop()}
 function next(){
  clearTimeout(timer)
  if(!worker||!moving())return
  worker.postMessage({playing:true,x,y})
 }
 function sync(){
  if(!moving()||root.dataset.quality!=='high'){
   if(!moving())reset()
   if(document.hidden&&worker){clearTimeout(timer);previous=0;worker.postMessage({playing:false,x:0,y:0})}
   else stop()
   return
  }
  if(worker){next();return}
  if(blocked||!window.OffscreenCanvas||!window.Worker||navigator.hardwareConcurrency<4)return
  try{
   const screen=document.createElement('canvas')
   const ctx=screen.getContext('bitmaprenderer')
   if(!ctx)return
   const size=Math.min(880,Math.round(tile.clientWidth*Math.min(1.65,devicePixelRatio+.4)))
   screen.width=size;screen.height=Math.round(size*1160/1080)
   const job=worker=new Worker(new URL('./hand.worker.ts',import.meta.url),{type:'module'})
   canvas=screen
   job.onerror=e=>{e.preventDefault();fallback()}
   job.onmessage=({data:image}:MessageEvent<ImageBitmap|null>)=>{
    if(!image){fallback();return}
    if(job!==worker||!moving()){image.close();return}
    const now=performance.now()
    slow=previous&&now-previous>96?slow+1:0;previous=now
    if(slow>=5){image.close();fallback();return}
    ctx.transferFromImageBitmap(image)
    if(!screen.isConnected){
     art.prepend(screen)
     frame=requestAnimationFrame(()=>{if(worker===job)art.dataset.lit=''})
    }
    clearTimeout(timer)
    timer=window.setTimeout(next,Math.abs(x)+Math.abs(y)>.05?18:32)
   }
   job.postMessage({size})
  }catch{fallback()}
 }
 const observer=new MutationObserver(sync)
 observer.observe(root,{attributes:true,attributeFilter:['data-quality']})
 tile.addEventListener('pointermove',point)
 tile.addEventListener('pointerleave',reset)
 document.addEventListener('visibilitychange',sync)
 frame=requestAnimationFrame(sync)
 return ()=>{
  observer.disconnect();stop(true)
  document.removeEventListener('visibilitychange',sync)
  tile.removeEventListener('pointermove',point)
  tile.removeEventListener('pointerleave',reset)
 }
}
