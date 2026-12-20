import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
mkdirSync('.validation/learn',{recursive:true})
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({reducedMotion:'reduce'})
 await p.route('**/api/**',r=>r.fulfill({json:{enabled:false}}))
 const root=process.env.GESTURE_PREVIEW||'http://127.0.0.1:4180/'
 await p.addInitScript(()=>{
  const schedule=window.setInterval
  window.setInterval=(fn,ms,...args)=>{
   if(ms===50)window.lessonTick=fn
   return schedule(fn,ms,...args)
  }
 })
 await p.goto(root)
 let n=0
 for(const ui of ['en','ur']){
  if(ui==='ur')await p.getByRole('button',{name:'Switch interface to Urdu'}).click()
  await p.locator('html[lang="'+ui+'"][dir="'+(ui==='ur'?'rtl':'ltr')+'"]').waitFor()
  assert.equal(await p.evaluate(()=>document.documentElement.lang),ui)
  if(await p.locator('button.mobile').isVisible())await p.locator('button.mobile').click()
  await p.locator('nav button').nth(1).click()
  await p.locator('.clip canvas').waitFor()
  await p.evaluate(()=>document.fonts.ready)
  const entries=p.locator('.entries button')
  assert.equal(await entries.count(),40)
  for(let i=0;i<40;i++){
   await entries.nth(i).click()
   const name=await entries.nth(i).locator('[lang=en]').innerText()
   assert.equal(await p.locator('.lessonHead h2').innerText(),name)
   await p.waitForFunction(()=>{
    const c=document.querySelector('.clip canvas')
    return c?.getContext('2d').getImageData(0,0,c.width,c.height).data.some(Boolean)
   },null,{timeout:3000}).catch(()=>assert.fail('Empty lesson '+ui+' '+name))
   await p.locator('.clip button').last().click()
   const bounds=await p.locator('.clip canvas').evaluate(c=>{
    // Advance exactly one playback cycle. Read the joint coordinates drawn
    // by the real player, including both hands and all motion extrema.
    const ctx=c.getContext('2d'),arc=ctx.arc,points=[]
    ctx.arc=function(x,y,...rest){points.push([x,y]);arc.call(this,x,y,...rest)}
    const poses=new Set()
    try{
     for(let j=0;j<60;j++){
      const before=points.length
      window.lessonTick()
      if(points.length>before)poses.add(JSON.stringify(points.slice(before)))
     }
    }finally{ctx.arc=arc}
    const error=(axis,size)=>{
     const a=points.map(pt=>pt[axis])
     return Math.abs((Math.min(...a)+Math.max(...a)-size)/2)
    }
    return {poses:poses.size,x:error(0,c.width),y:error(1,c.height)}
   })
   assert(bounds.poses>1&&bounds.x<.01&&bounds.y<.01,JSON.stringify({ui,name,bounds}))
   await p.locator('.clip button').first().click()
  }
  console.log(ui,'40/40 centered, nonblank and animated')
  for(const [width,height] of [[320,740],[360,780],[375,812],[390,844],[412,915],[430,932],[768,1024],[820,1180],[1366,900],[740,360],[844,390]]){
   await p.setViewportSize({width,height})
   const check=async()=>{
    const info=await p.evaluate(()=>{
     const rect=s=>document.querySelector(s).getBoundingClientRect()
     const failures=['.search input','.entries','.lessonHead','.lessonHead h2','.lessonHead span','.clip canvas','.clip button:first-child','.clip button:last-child','.lessonFoot a'].filter(s=>rect(s).left<-.1||rect(s).right>innerWidth+.1||!rect(s).width)
     const c=rect('.clip canvas'),a=rect('.clip')
     return {overflow:document.documentElement.scrollWidth-innerWidth,failures,center:Math.abs(c.left+c.width/2-a.left-a.width/2),ratio:c.width/c.height}
    })
    assert(info.overflow<=0&&!info.failures.length&&info.center<1&&Math.abs(info.ratio-4/3)<.01,JSON.stringify({ui,width,info}))
   }
   const search=p.getByRole('searchbox')
   await search.fill('')
   assert.equal(await p.locator('.entries button').count(),40)
   await p.locator('.entries button').nth(1).click()
   await check()
   assert.equal(await p.locator('.lessonHead h2').innerText(),'Assalam-o-Alaikum')
   await search.fill(ui==='ur'?'مدد':'help')
   await check()
   assert.match(await p.locator('.lessonFoot a').getAttribute('href'),/5071-help$/)
   const first=p.locator('.clip button').first()
   await first.click()
   const start=await p.locator('.clip canvas').evaluate(c=>c.toDataURL())
   await p.waitForFunction(s=>document.querySelector('.clip canvas').toDataURL()!==s,start)
   await first.click()
   const paused=await p.locator('.clip canvas').evaluate(c=>c.toDataURL())
   await p.waitForTimeout(120)
   assert.equal(await p.locator('.clip canvas').evaluate(c=>c.toDataURL())===paused,true)
   await p.locator('.clip button').last().click()
   await search.fill('')
   await p.locator('.entries button').first().click()
   await check()
   if([320,390,1366].includes(width)){
    await p.evaluate(()=>window.scrollTo(0,0))
    await p.screenshot({path:'.validation/learn/'+ui+width+'.png',fullPage:true})
   }
   n++
  }
 }
 console.log(n,'unfiltered, selected and filtered layouts, search, playback and links passed')
}finally{await b.close()}
