import {useLayoutEffect,useRef} from 'react'
import {monitor} from './quality'
import {cinema,enhanced,spatial} from './visual-mode'

const moving=()=>enhanced&&document.documentElement.dataset.quality!=='reduced'
const ease='cubic-bezier(.22,.74,.18,1)'

// Retain no sign content beyond the temporary, visible animation.
export function useContinuity(message:unknown,visible:boolean){
 const strip=useRef<HTMLDivElement>(null)
 const bounds=useRef<DOMRect[]>([])
 const last=useRef<unknown>(undefined)
 function remember(){
  if(moving())bounds.current=Array.from(strip.current?.children||[],el=>el.getBoundingClientRect())
 }
 useLayoutEffect(()=>{
  const fresh=message&&message!==last.current
  last.current=message
  const boxes=bounds.current
  if(!fresh||!visible||!moving()||!boxes.length)return
  bounds.current=[]
  const el=document.querySelector<HTMLElement>('.review>.result')
  if(!el)return
  const h=el.querySelector('h1')!
  const rect=h.getBoundingClientRect()
  const rtl=h.dir==='rtl',count=Math.min(boxes.length,8)
  const layer=document.createElement('div')
  layer.className='converge'
  layer.setAttribute('aria-hidden','true')
  document.body.append(layer)
  const animations:Animation[]=[]
  const animate=(target:Element,frames:Keyframe[],duration:number,delay=0)=>{
   animations.push(target.animate(frames,{duration,delay,easing:ease,fill:'backwards'}))
  }
  // Project wrapped rows onto the breathing space above the message.
  // The complete message, notices and all buttons remain unobstructed.
  const duration=cinema?1380:800
  const focus=rect.top-Math.min(7,parseFloat(getComputedStyle(el).rowGap)/2)
  const spread=Math.min(74,(innerWidth-64)/count)
  if(cinema){
   const stack=document.createElement('div')
   stack.className='meaningLift'
   const width=Math.min(innerWidth-44,Math.max(208,rect.width+44)),height=rect.height+30
   stack.style.top=(spatial?rect.top-15:focus)+'px'
   if(spatial){
    stack.style.setProperty('--width',width+'px')
    stack.style.setProperty('--height',height+'px')
   }
   stack.append(document.createElement('span'),document.createElement('span'))
   const pad=document.createElement('div')
   pad.className='messageLight'
   pad.setAttribute('aria-hidden','true')
   Object.assign(pad.style,{top:rect.top+'px',left:rect.left+'px',width:rect.width+'px',height:rect.height+'px'})
   if(spatial)Object.assign(pad.style,{left:(innerWidth-width)/2+'px',top:rect.top-15+'px',width:width+'px',height:height+'px'})
   layer.append(pad)
   animate(pad,[
    {transform:'perspective(880px) rotateY('+(rtl?'-':'')+'23deg) scale(.82)',opacity:0},
    {transform:'perspective(880px) rotateY('+(rtl?'-':'')+'12deg) scale(.95)',opacity:.72,offset:.48},
    {transform:'perspective(880px) rotateY(0) scale(1)',opacity:0}
   ],duration)
   layer.append(stack)
   animate(stack,spatial?[
    {opacity:0,transform:'perspective(900px) rotateY(46deg) translateZ(-160px) scale(.46)'},
    {opacity:.88,transform:'perspective(900px) rotateY(22deg) translateZ(-80px) scale(.87)',offset:.38},
    {opacity:0,transform:'perspective(900px) rotateY(0deg) scale(1)'}
   ]:[
    {opacity:0,transform:'perspective(720px) translateY(-6px) rotateY(34deg) scaleX(.35)'},
    {opacity:1,transform:'perspective(720px) rotateY(22deg) scaleX(.72)',offset:.44},
    {opacity:.9,transform:'perspective(720px) rotateY(0deg) scaleX(1)',offset:.78},
    {opacity:0,transform:'scaleX(.05)'}
   ],duration)
  }
  for(let i=0;i<count;i++){
   const index=Math.floor(i*boxes.length/count),r=boxes[index]
   const token=document.createElement('i')
   const group=Math.floor((i+1)*boxes.length/count)-index
   for(let n=0;n<group;n++)token.append(document.createElement('b'))
   layer.append(token)
   const x=rect.left+rect.width/2+(rtl?-1:1)*(i-(count-1)/2)*spread,y=focus
   const dest=rect.left+rect.width/2+(rtl?-1:1)*(i-(count-1)/2)*11
   animate(token,spatial?[
    {transform:'translate3d('+(r.left+r.width/2)+'px,'+(r.top+r.height/2)+'px,0) scale(.92)',opacity:.82},
    {transform:'translate3d('+dest+'px,'+(rect.top+rect.height/2)+'px,0) scale(.28) rotateY(46deg)',opacity:0}
   ]:[
    {transform:'translate3d('+x+'px,'+y+'px,0) scale('+Math.min(.82,r.width/132,spread/80)+',.22)',opacity:.85},
    {transform:'translate3d('+dest+'px,'+focus+'px,0) scale(.15,.20)',opacity:.65,offset:.72},
    {transform:'translate3d('+dest+'px,'+(focus+2)+'px,0) scale(.04)',opacity:0}
   ],cinema?725:470,i*35)
  }
  if(cinema)animate(h,[
   {opacity:.85,transform:'perspective(860px) rotateX(-8deg) translateY(9px)',transformOrigin:rtl?'right center':'left center'},
   {opacity:1,transform:'none'}
  ],duration)
  else animate(h,[{opacity:.64,transform:'perspective(950px) translateY(12px) rotateX(-9deg)'},{opacity:1,transform:'none'}],680)
  for(const control of el.querySelectorAll('.languageControls,.tools')){
   animate(control,[{opacity:.75,transform:'translateY(13px)'},{opacity:1,transform:'none'}],control.matches('.tools')?800:710)
  }
  const cancel=monitor(duration)
  const clear=()=>{layer.remove();cancel?.();animations.forEach(a=>a.cancel())}
  const timer=window.setTimeout(clear,duration+30)
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change',clear)
  return ()=>{clearTimeout(timer);motion.removeEventListener('change',clear);clear()}
 },[message,visible])
 return {strip,remember}
}
