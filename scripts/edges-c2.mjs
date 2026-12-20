// Inspect backing colour, overflow and scrolling without contacting a service.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',args:['--disable-webgl']})
const errors=[]
try{
 const p=await b.newPage({reducedMotion:'reduce'})
 p.setDefaultTimeout(8000)
 await p.route('**/api/**',route=>route.fulfill({json:{enabled:false}}))
 await p.addInitScript(()=>{
  if(location.href==='about:blank')return
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:()=>{throw Error('Unexpected camera request')}})
  window.requests=0
 })
 p.on('pageerror',e=>errors.push(e.name))
 await p.goto((process.env.GESTURE_PREVIEW||'http://127.0.0.1:4180/'))
 let checked=0,scrollable=0
 for(const appearance of ['light','dark','contrast'])for(const ui of ['en','ur'])for(const large of [false,true]){
  await p.evaluate(settings=>localStorage.setItem('gesture:preferences',JSON.stringify(settings)),{appearance,ui,large})
  await p.reload()
  await p.locator('html[lang='+ui+'][data-theme='+appearance+'] .welcome').waitFor()
  await p.evaluate(()=>document.fonts.ready)
  for(const [width,height] of [[1360,850],[1280,720],[390,844],[320,740]]){
   await p.setViewportSize({width,height})
   const m=await p.evaluate(async()=>{
    scrollTo(0,0)
    const root=document.documentElement
    const layers=[root,document.body,document.querySelector('#root')]
    const bg=layers.map(el=>getComputedStyle(el).backgroundColor)
    const b=document.querySelector('.intro button')
    const box=b.getBoundingClientRect()
    const overflow=root.scrollWidth-innerWidth
    const height=root.scrollHeight-innerHeight
    scrollTo(0,root.scrollHeight)
    await new Promise(done=>requestAnimationFrame(done))
    const bottom=document.querySelector('footer').getBoundingClientRect().bottom
    const reached=scrollY
    scrollTo(0,0)
    return {bg,overflow,height,reached,bottom,root:layers[2].getBoundingClientRect().height,
     motion:document.getAnimations().length,button:box.width>=44&&box.height>=44&&box.left>=-1&&box.right<=innerWidth+1,
     overscroll:getComputedStyle(root).overscrollBehaviorY}
   })
   if(m.height>0)scrollable++
   if(!m.bg.every(c=>c===m.bg[0]&&/^rgb\(/.test(c))||m.overflow>0||m.motion||!m.button||m.root<height||m.bottom>height+1||m.overscroll!=='none'||Math.abs(m.reached-m.height)>1)errors.push({width,appearance,ui,large,m})
   checked++
  }
 }
 console.log('Reduced/contrast matrix',checked,'scrollable',scrollable,'errors',errors.length)
 if(errors.length)console.log(JSON.stringify(errors.slice(0,3)))
 await p.emulateMedia({reducedMotion:'no-preference'})
 await p.goto('about:blank')
 await p.setViewportSize({width:1360,height:850})
 await p.addInitScript(()=>localStorage.removeItem('gesture:preferences'))
 await p.goto((process.env.GESTURE_PREVIEW||'http://127.0.0.1:4180/'))
 await p.locator('html[lang=en][data-theme=light] .welcome').waitFor()
 await p.evaluate(()=>document.fonts.ready)
 const y=await p.locator('.intro .primary').evaluate(el=>el.getBoundingClientRect().y)
 await p.mouse.move(920,315);await p.mouse.move(1050,514,{steps:8})
 const post=await p.locator('.intro .primary').evaluate(el=>[el.getBoundingClientRect().y,scrollY,document.documentElement.scrollHeight-innerHeight])
 assert(Math.abs(post[0]-y)<1&&post[1]===0&&post[2]===0,JSON.stringify(post))
 await p.locator('.intro .primary').focus()
 await p.keyboard.press('Enter')
 await p.locator('.skipScene').waitFor()
 await p.locator('.skipScene').focus()
 assert(await p.locator('.skipScene').evaluate(el=>el.matches(':focus-visible')&&getComputedStyle(el).outlineStyle!=='none'))
 await p.keyboard.press('Enter')
 await p.locator('.consent[open]').waitFor()
 await p.keyboard.press('Escape')
 await p.locator('.welcome').waitFor()
 assert.equal(errors.length,0)
 console.log('Pointer stability, keyboard focus, Enter, Skip and Escape passed')
}finally{await b.close()}
