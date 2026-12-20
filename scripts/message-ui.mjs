// Dev-only event injection. No model changes or provider traffic.
import {chromium} from 'playwright-core'
import {compose} from '../netlify/functions/compose.mjs'
import {needsClarification,retrieve} from '../src/lexicon.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir='.validation/message-ui'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
const issues=[]
try{
 const p=await browser.newPage({reducedMotion:'reduce'})
 p.setDefaultTimeout(6000)
 p.on('pageerror',e=>issues.push(e.name))
 let problem='offline',expected,posts=0,compositions=0,attempts=0
 const choices=process.argv.includes('--choices')
 await p.route('**/api/compose',async r=>{
  const {ids}=r.request().postDataJSON()
  compositions++
  if(choices||!process.argv.includes('--failures')||problem==='resolved'){
   const send=async(_,init)=>{
    attempts++
    assert.deepEqual(JSON.parse(JSON.parse(init.body).messages[1].content).sequence,ids)
    if(ids.includes('excuseme')){
     const candidates=[{en:'Excuse me, could I have some water?',ur:'معاف کیجیے، کیا مجھے کچھ پانی مل سکتا ہے؟'}]
     return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({candidates})}}]})
    }
    if(ids.includes('hungry')){
     const candidates=(ids.includes('hello')?[0,1]:[0]).map(i=>({
      en:(ids.includes('hello')?i?'Hi, ':'Hi! Hi, ':'')+"I'm hungry and need assistance.",
      ur:(ids.includes('hello')?i?'ہیلو، ':'ہیلو! ہیلو، ':'')+'مجھے بھوک لگی ہے اور مدد چاہیے۔'}))
     return Response.json({choices:[{message:{content:JSON.stringify({candidates})}}]})
    }
    const forms=retrieve(ids,true).map(c=>c.forms[0])
    const candidates=ids.includes('bicycle')?[
     {en:'I need water.',ur:'مجھے پانی چاہیے۔'},{en:'I need a bicycle.',ur:'مجھے سائیکل چاہیے۔'}
    ]:[{en:forms.map(f=>f[0]).join(' '),ur:forms.map(f=>f[1]).join(' ')}]
    return Response.json({choices:[{message:{content:JSON.stringify({candidates})}}]})
   }
   const result=await compose(ids,false,'plain','mock',send,true,needsClarification(ids))
   expected=result
   return r.fulfill({json:result})
  }
  expected=await compose(ids,false,'plain',null,undefined,true)
  if(problem==='proxy')return r.fulfill({status:429,body:'private'})
  return r.fulfill({json:{...expected,problem}})
 })
 await p.route('**/api/speech',async r=>{
  if(r.request().method()==='GET')return r.fulfill({json:{enabled:true}})
  posts++
  return r.fulfill({status:503,json:{problem:'quota'}})
 })
 await p.route(/\/src\/(desktop\/)?engine\.ts(\?.*)?$/,r=>r.fulfill({contentType:'application/javascript',body:`
  export const initModel=async()=>{},diagnostics=false,modelStatus={},classify=async()=>{}
  export class Tracker {static prepare(){} static discard(){} static take(){return new Tracker()} async start(){} close(){}}
  export function streamFrames(v,t,emit){const start=performance.now()
   const timers=[0,80,160,240].map(ms=>setTimeout(()=>emit(new Float32Array(126),start+ms),ms))
   return ()=>timers.forEach(clearTimeout)}
  export function session(report){
   window.simulate=ids=>ids.forEach(label=>report({label},true,1))
   return {push(){},reset(){},finish:async()=>{},cancel(){}}
  }`}))
 await p.addInitScript(()=>{
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   const c=document.createElement('canvas')
   const stream=c.captureStream(10)
   const timer=setInterval(()=>{
    if(!stream.active){clearInterval(timer);return}
    c.getContext('2d').fillRect(0,0,200,100)
   },100)
   return stream
  }})
 })
 const main=p.locator('.review>.result'),modal=p.locator('dialog[open] .result')
 const shot=async id=>{await p.mouse.move(1,1);await p.screenshot({path:dir+'/'+id+'.png'})}
 const load=async(ids,ui='en',appearance='light')=>{
  await p.goto((process.env.GESTURE_DEV||'http://127.0.0.1:5180/')+(process.env.GESTURE_MODE?'?visual='+process.env.GESTURE_MODE:''))
  await p.evaluate(settings=>localStorage.setItem('gesture:preferences',JSON.stringify(settings)),{ui,appearance})
  await p.reload()
  await p.locator('.intro .primary').click()
  await p.locator('.consent .primary').click()
  await p.waitForFunction(()=>window.simulate&&!document.querySelector('.journey'))
  await p.evaluate(ids=>window.simulate(ids),ids)
  await p.locator('.controls .primary').click()
  await p.locator('.review>.primary').click()
  if(choices||process.argv.includes('--failures'))return
  await main.waitFor()
  assert.equal(await main.locator('h1').innerText(),expected.en)
 }
 async function verify(target,name,lang){
  await target.locator('select').first().selectOption(lang)
  await p.evaluate(()=>document.fonts.ready)
  const heading=target.locator('h1')
  assert.equal(await heading.textContent(),expected[lang])
  assert.equal(await heading.getAttribute('dir'),lang==='ur'?'rtl':'ltr')
  const problems=await target.evaluate(el=>{
   const out=[],h=el.querySelector('h1')
   if(document.documentElement.scrollWidth>innerWidth+1||el.scrollWidth>el.clientWidth+1||h.scrollWidth>h.clientWidth+1)out.push('overflow')
   const all=[...el.querySelectorAll('select,button,h1,p:not(:empty)')]
   if(!el.closest('dialog'))all.push(...document.querySelectorAll('.topline button'))
   else all.push(document.querySelector('dialog[open] .dismiss'))
   const boxes=all.map(x=>x.getBoundingClientRect())
   boxes.forEach((a,i)=>{
    if(a.bottom>innerHeight+1||a.top<0||a.left<0||a.right>innerWidth+1)out.push(all[i].tagName+' outside')
    if(all[i].matches('button,select')&&(a.width<44||a.height<44))out.push('small '+all[i].className+' '+a.width+'x'+a.height)
    if(boxes.slice(i+1).some(b=>a.left<b.right-.5&&a.right>b.left+.5&&a.top<b.bottom-.5&&a.bottom>b.top+.5))out.push('overlap '+all[i].tagName)
   })
   h.scrollTop=h.scrollHeight
   if(h.scrollTop+h.clientHeight<h.scrollHeight-1)out.push('unreachable end')
   h.scrollTop=0
   return out
  })
  if(problems.length)issues.push([name,lang,...problems])
 }
 if(choices){
  const button=name=>p.getByRole('button',{name,exact:true})
  const click=name=>button(name).click()
  await p.setViewportSize({width:390,height:844})
  await load(['water','need','bicycle','help'])
  await p.getByText('Which meaning fits?').waitFor()
  assert.equal(await button('Yes, use this').count(),0)
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
  await click('I need a bicycle.')
  await click('Other wordings')
  await click('I need water.')
  await click('Yes, use this')
  assert.equal(await main.locator('h1').innerText(),'I need water.')
  assert.equal(await button('Play · English').count(),0)
  await click('Approve message')
  await click('Other wordings')
  await click('I need a bicycle.')
  await click('Yes, use this')
  await button('Approve message').waitFor()
  assert.equal(compositions,1)
  await click('Edit signs')
  assert.equal(await p.locator('.strip button').count(),4)
  // Deliberately ignore abort in the old transport and resolve it after a newer answer.
  await p.evaluate(()=>{
   const real=window.fetch
   window.fetch=async(url,init)=>{
    if(url!=='/api/compose')return real(url,init)
    window.fetch=real
    const response=await real(url,{...init,signal:undefined})
    return new Promise(resolve=>{window.releaseOld=()=>resolve(response)})
   }
  })
  await click('Compose message')
  await p.waitForFunction(()=>window.releaseOld)
  await click('Remove Bicycle')
  await click('Remove Help')
  await click('Compose message')
  await click('Yes, use this')
  await main.waitFor()
  await p.evaluate(()=>window.releaseOld())
  await p.waitForTimeout(200)
  assert.equal(await main.locator('h1').innerText(),'I need water.')
  assert.equal(await button('Other wordings').count(),0)
  await load(['hello','assalam-o-alaikum','water','need'])
  await click('Edit signs')
  assert.equal(await p.locator('.strip button').count(),4)
  assert.equal(compositions,4)
  const previous=attempts
  await load(['hello','hello','help','hungry'])
  await p.getByText('Repeated greeting combined',{exact:false}).click()
  await p.getByText(/Use just one greeting/).waitFor()
  await click('Other wordings')
  await click("Hi! Hi, I'm hungry and need assistance.")
  await p.getByText(/Are you asking for help/).waitFor()
  await click('Yes, use this')
  await button('Approve message').waitFor()
  assert.equal(await main.locator('h1').innerText(),"Hi! Hi, I'm hungry and need assistance.")
  assert.equal(await button('Play · English').count(),0)
  await click('Edit signs')
  assert.equal(await p.locator('.strip button').count(),4)
  assert.equal(compositions,5)
  assert.equal(attempts-previous,1)
  await load(['water','bicycle','water','help','hungry'])
  await p.getByText(/Water, Bicycle, Water/).waitFor()
  assert.equal(await p.locator('.strip button').count(),5)
  const beforeApproval=attempts
  await click('Yes, use this')
  assert.equal(await main.locator('h1').innerText(),"I'm hungry and need assistance.")
  await click('Edit signs')
  assert.equal(await p.locator('.strip button').count(),5)
  assert.equal(attempts,beforeApproval)
  await load(['water','excuseme'])
  await button('Yes, use this').waitFor()
  assert.equal(await main.count(),0)
  await click('Yes, use this')
  await button('Approve message').waitFor()
  assert.equal(await main.locator('h1').innerText(),'Excuse me, could I have some water?')
  assert.equal(await button('Play · English').count(),0)
  await click('Edit signs')
  assert.deepEqual(await p.locator('.strip button').allTextContents(),['Water','Excuse me'])
  assert.equal(attempts,beforeApproval+1)
  assert.equal(posts,0)
  assert.deepEqual(issues,[])
  console.log('Distinct choices, one request, approval reset, Edit signs and late reply passed')
 }else if(process.argv.includes('--failures')){
  await p.addInitScript(()=>{
   const synth=new EventTarget()
   synth.getVoices=()=>[{name:window.testName||'Mark',lang:'en-US',localService:true}]
   synth.cancel=()=>{}
   synth.speak=u=>{
    window.actualVoice=u.voice.name
    u.onstart()
    setTimeout(()=>u.onend(),35)
   }
   Object.defineProperty(window,'speechSynthesis',{value:synth})
   Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(t){this.text=t}}})
  })
  await p.route('**/runtime/voice/**',r=>r.abort())
  for(const ui of ['en','ur']){
   const ur=ui==='ur'
   for(const [issue,english,urdu] of [
    ['offline','AI provider is unavailable','سروس دستیاب نہیں'],
    ['proxy','Composition is busy','سروس مصروف'],
    ['credentials','denied access','رسائی نہیں'],
    ['configuration','not configured','ترتیبات مکمل نہیں'],
    ['network','Could not connect','رابطہ نہیں ہو سکا'],
    ['timeout','timed out','وقت ختم'],
    ['malformed','unreadable','پڑھا نہیں'],
    ['rate','Too many requests','کچھ دیر بعد'],
    ['quota','Usage allowance exhausted','استعمال کی حد ختم'],
    ['grounding','could not be verified','تصدیق نہیں ہو سکی']
   ]){
    problem=issue
    await p.setViewportSize({width:390,height:844})
    await load(['water'],ui,issue==='rate'?'dark':issue==='quota'?'contrast':'light')
    const feedback=p.locator('.review>p[role=status]')
    const notice=await feedback.innerText()
    assert(notice.includes(ur?urdu:english))
    assert(notice.includes(ur?'شناخت شدہ اشارے':'recognized signs only'))
    assert(!/Groq|private|HTTP|API/.test(notice))
    assert.equal(await main.count(),0)
    assert.equal(await p.locator('.strip button').count(),1)
    problem='resolved'
    await p.getByRole('button',{name:ur?'پیغام دوبارہ بنائیں':'Retry composition'}).click()
    await main.waitFor()
    await main.locator('.primary').click()
    const speech=main.locator('p[role=status]:not(.source)')
    const play=async()=>{
     await main.locator('.primary').click()
     await p.waitForFunction(()=>document.querySelector('.review>.result .primary').textContent.match(/Replay|دوبارہ سنیں/))
    }
    await play()
    assert.equal(await p.evaluate(()=>window.actualVoice),'Mark')
    assert.equal(await speech.innerText(),ur?'آواز مکمل ہو گئی':'Playback complete')
    await p.evaluate(()=>window.testName='Generic')
    await play()
    assert((await speech.innerText()).includes(ur?'دوسری انگریزی':'another English'))
    await main.locator('select').last().selectOption('ur')
    const before=posts
    await main.locator('.primary').click()
    await p.waitForFunction(()=>document.querySelector('.review>.result p[role=status]:not(.source)').textContent.match(/Speech unavailable|آواز دستیاب نہیں/))
    assert.equal(posts,before+1)
    assert.equal(await main.locator('h1').innerText(),expected.en)
    assert((await main.locator('.primary').innerText()).includes(ur?'سنیں':'Play'))
    await verify(main,ui+'-'+issue,'ur')
    if(issue==='quota'||issue==='rate')await shot(ui+'-'+issue)
    await main.locator('.secondaryTools button').last().click()
    assert.equal(await p.locator('.strip button').count(),1)
   }
  }
  assert.deepEqual(issues,[])
  problem='grounding'
  await load(['doctor','help','hungry'])
  const retry=p.getByRole('button',{name:'Retry composition'})
  await retry.waitFor()
  assert.equal(await p.locator('.strip button').count(),3)
  assert.equal(await main.count(),0)
  const beforeRetry=compositions
  await retry.click()
  await retry.waitFor()
  assert.equal(compositions,beforeRetry+1)
  await p.getByRole('button',{name:'Edit signs'}).click()
  assert.equal(await p.locator('.strip button').count(),3)
  console.log('Bilingual AI failures, original signs, manual retry, voice fallback, approval and edit passed')
 }else{
 for(const [kind,ids] of [['short',['water']],['medium',Array(4).fill('have_a_good_day')],['maximum',Array(20).fill('ihaveacomplaint')],['maxUrdu',Array(20).fill('have_a_good_day')]]){
  await load(ids)
  assert.equal(await main.locator('.secondaryTools button').count(),2)
  await main.locator('h1').focus()
  await p.keyboard.press('Tab')
  assert(await main.locator('select').first().evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')))
  await p.keyboard.press('Tab')
  assert(await main.locator('select').last().evaluate(el=>el===document.activeElement))
  await main.locator('.primary').click()
  for(const [width,height] of [[1366,768],[390,844],[320,740]]){
   await p.setViewportSize({width,height})
   for(const lang of ['en','ur']){
    const name=kind+width+lang
    await main.locator('select').last().selectOption('ur')
    await verify(main,name,lang)
    assert.equal(await main.locator('select').last().inputValue(),'ur')
    assert.equal(await main.locator('h1').count(),1)
    assert.equal(await p.locator('.spoken,.trail').count(),0)
    if(width!==320)await shot(name)
    await main.locator('.secondaryTools button').first().click()
    await verify(modal,name+' full',lang)
    if(width===390&&kind.startsWith('max'))await shot(name+'full')
    await p.keyboard.press('Escape')
    await modal.waitFor({state:'detached'})
   }
  }
 }
 assert.equal(posts,0)
 assert.deepEqual(issues,[])
 console.log('48 regular/full message checks passed, including 20 signs, keyboard and independent languages')
 }
}finally{await browser.close()}
